"""模型：一個小的 decoder-only transformer

RMSNorm 放在每一層前面，旋轉位置編碼，ReLU，沒有偏置，進出共用同一個嵌入矩陣。
"""
import math

import torch
import torch.nn.functional as F
from torch import nn


def rotary(length, dim):
    freq = 1 / 10000 ** (torch.arange(0, dim, 2).float() / dim)
    angle = torch.outer(torch.arange(length).float(), freq)
    return angle.cos(), angle.sin()


def rotate(x, cos, sin):
    a, b = x[..., ::2], x[..., 1::2]
    return torch.stack((a * cos - b * sin, a * sin + b * cos), -1).flatten(-2)


class RMSNorm(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.g = nn.Parameter(torch.ones(dim))

    def forward(self, x):
        return x * self.g * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + 1e-6)


class Block(nn.Module):
    def __init__(self, dim, heads, mult=4):
        super().__init__()
        self.heads = heads
        self.n1, self.n2 = RMSNorm(dim), RMSNorm(dim)
        self.qkv = nn.Linear(dim, 3 * dim, bias=False)
        self.o = nn.Linear(dim, dim, bias=False)
        self.up = nn.Linear(dim, mult * dim, bias=False)
        self.dn = nn.Linear(mult * dim, dim, bias=False)

    def forward(self, x, cos, sin):
        b, t, d = x.shape
        q, k, v = (z.view(b, t, self.heads, -1).transpose(1, 2) for z in self.qkv(self.n1(x)).chunk(3, -1))
        q, k = rotate(q, cos[:t], sin[:t]), rotate(k, cos[:t], sin[:t])
        a = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x + self.o(a.transpose(1, 2).reshape(b, t, d))
        return x + self.dn(F.relu(self.up(self.n2(x))))


class Poet(nn.Module):
    def __init__(self, vocab, dim=160, layers=4, heads=4, length=64):
        super().__init__()
        self.dim = dim
        self.e = nn.Embedding(vocab, dim)
        self.b = nn.ModuleList(Block(dim, heads) for _ in range(layers))
        self.n = RMSNorm(dim)
        nn.init.normal_(self.e.weight, std=0.02)
        cos, sin = rotary(length, dim // heads)
        self.register_buffer("cos", cos, persistent=False)
        self.register_buffer("sin", sin, persistent=False)

    def forward(self, ids):
        x = self.e(ids) * math.sqrt(self.dim) * 0.1
        for block in self.b:
            x = block(x, self.cos, self.sin)
        return self.n(x) @ self.e.weight.T
