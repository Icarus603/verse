"""訓練：uv run train.py（M4 MacBook Pro 上約 21 分鐘），存成 poet.pt"""
import argparse
import math
import time

import torch
import torch.nn.functional as F

from model import Poet

arg = argparse.ArgumentParser()
arg.add_argument("--dim", type=int, default=160)
arg.add_argument("--layers", type=int, default=4)
arg.add_argument("--heads", type=int, default=4)
arg.add_argument("--steps", type=int, default=6000)
arg.add_argument("--batch", type=int, default=256)
arg.add_argument("--lr", type=float, default=3e-3)
arg.add_argument("--stop", type=int, help="走到第幾步就停，試跑用")
arg.add_argument("--out", default="poet.pt")
a = arg.parse_args()

device = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
data = torch.load("poems.pt")
X = data["X"].long()
held, train = X[:4096].to(device), X[4096:].to(device)  # 前 4,096 首不拿來訓練，留著考它

torch.manual_seed(1)
model = Poet(len(data["V"]) + 1, a.dim, a.layers, a.heads, X.shape[1] - 1).to(device)
opt = torch.optim.AdamW(model.parameters(), lr=a.lr, betas=(0.9, 0.95), weight_decay=0.05)
print(f"{sum(p.numel() for p in model.parameters()):,} 個參數，用 {device}", flush=True)


def loss(batch):
    logits = model(batch[:, :-1].clamp(min=0))
    return F.cross_entropy(logits.flatten(0, 1).float(), batch[:, 1:].flatten(), ignore_index=-1)


def schedule(step):
    """頭 300 步從零升上去，再沿著餘弦降到 5%"""
    return a.lr * min(1, (step + 1) / 300) * (0.05 + 0.95 * 0.5 * (1 + math.cos(math.pi * step / a.steps)))


start = time.time()
last = min(a.steps, a.stop or a.steps)
for step in range(last + 1):
    if step % (a.steps // 12) == 0 or step == last:
        with torch.no_grad():
            v = sum(loss(held[i : i + 512]).item() for i in range(0, len(held), 512)) / 8
        print(f"{step:5}  沒讀過的詩：每個字 {v / math.log(2):.2f} 位元，像在 {math.exp(v):,.0f} 個字裡猜  {time.time() - start:.0f} 秒", flush=True)
        torch.save(model.state_dict(), a.out)
    if step == last:
        break
    for g in opt.param_groups:
        g["lr"] = schedule(step)
    l = loss(train[torch.randint(0, len(train), (a.batch,), device=device)])
    opt.zero_grad()
    l.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
