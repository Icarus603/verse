"""把 poet.pt 變成 verse 用的 ../model/poet.bin

每一列參數除以這一列最大的數，記成 -127 到 127 的整數，再記一個放大回去的倍數，
179 萬個參數只佔 1.8 MB。檔案開頭是字表和每個矩陣的大小。
"""
import argparse
import json
import struct

import numpy as np
import torch

arg = argparse.ArgumentParser()
arg.add_argument("--model", default="poet.pt")
arg.add_argument("--out", default="../model/poet.bin")
a = arg.parse_args()

weights = torch.load(a.model, map_location="cpu")
weights = weights.get("sd", weights)
vocab = torch.load("poems.pt")["V"]
names = {"e.weight": "e", "n.g": "n"}
for l in range(4):
    names |= {f"b.{l}.n1.g": f"{l}.n1", f"b.{l}.n2.g": f"{l}.n2"}
    names |= {f"b.{l}.{k}.weight": f"{l}.{k}" for k in ("qkv", "o", "up", "dn")}

table, body = [], b""
for key, name in names.items():
    w = np.atleast_2d(weights[key].float().numpy())
    scale = np.abs(w).max(1, keepdims=True) / 127 + 1e-12
    table.append((name, *w.shape))
    body += scale.astype("<f4").tobytes() + np.round(w / scale).astype("int8").tobytes()

head = json.dumps(dict(vocab="".join(vocab), t=table), ensure_ascii=False).encode()
head += b" " * (-len(head) % 4)
with open(a.out, "wb") as f:
    f.write(struct.pack("<I", len(head)) + head + body)
print(f"{a.out}  {(4 + len(head) + len(body)) / 1e6:.2f} MB")
