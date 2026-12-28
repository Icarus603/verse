"""把 chinese-poetry 的唐詩宋詩整理成訓練資料 poems.pt

只留四句或八句、每句五個字或七個字的絕句與律詩，異體字併成一個，去掉重複的，
再留下最常見的 3,500 個字和標點，用到別的字的詩不要。
"""
import collections
import glob
import json
import re

import torch

VOCAB = 3500   # 字表大小，另外有一個 0 號記號，表示開頭與結尾
LENGTH = 65    # 一首最長多少，放不滿的地方填 -1

# 異體字：前一個改成後一個
VARIANTS = """
    黄黃 却卻 裏裡 烟煙 凉涼 带帶 顔顏 隠隱 卧臥 羣群 疎疏 遥遙 强強 携攜 衆眾 脚腳 迹跡 荆荊 摇搖 况況
    牀床 峯峰 来來 鶑鶯 頼賴 别別 衮袞 瑶瑤 髪髮 粧妝 徧遍 鈎鉤 浄淨 横橫 鬰鬱 慙慚 鬭鬥 鷄雞 着著 鉢缽
    竈灶 蘂蕊 閲閱 鳬鳧 笋筍 劒劍 猨猿 虚虛 宫宮 髙高 葱蔥 馿驢 鬬鬥 决決 静靜 厨廚 潜潛 麽麼 閙鬧 罇樽
    隣鄰 韵韻 妬妒 将將 壠壟 灧灩 椀碗 餠餅 寛寬 虬虯 産產 争爭 癯臞 怱匆 堦階 咏詠 褭裊 踈疏 泪淚 藴蘊
    鳯鳳 脱脫 畧略 温溫 緑綠 随隨 厦廈 覩睹 袴褲 户戶 墻牆 邉邊 檝楫 耻恥 鏁鎖 醖醞 犂犁 髴彿 啓啟 穉稚
    峩峨 脉脈 潄漱 僞偽 廻迴 磵澗 欵款 坂阪
""".split()
TABLE = str.maketrans({a: b for a, b in VARIANTS})


def clean(text):
    """是絕句或律詩就排成「上句，下句。」，不是就傳回 None"""
    lines = [x for x in re.split(r"[，。！？；]", text) if x]
    if len(lines) not in (4, 8) or len(lines[0]) not in (5, 7) or len({len(x) for x in lines}) != 1:
        return None
    if not re.fullmatch(r"[㐀-鿿，。！？；]+", text):
        return None
    return "".join(f"{lines[i]}，{lines[i + 1]}。" for i in range(0, len(lines), 2))


poems = set()
for path in glob.glob("chinese-poetry/全唐诗/poet.*.json"):
    with open(path) as f:
        for item in json.load(f):
            if poem := clean("".join(item["paragraphs"])):
                poems.add(poem.translate(TABLE))
poems = sorted(poems)

vocab = [c for c, _ in collections.Counter("".join(poems)).most_common(VOCAB)]
index = {c: i + 1 for i, c in enumerate(vocab)}
poems = [p for p in poems if all(c in index for c in p)]

X = torch.full((len(poems), LENGTH), -1, dtype=torch.int16)
for i, poem in enumerate(poems):
    ids = ([0] + [index[c] for c in poem] + [0])[:LENGTH]
    X[i, : len(ids)] = torch.tensor(ids)
X = X[torch.randperm(len(X), generator=torch.Generator().manual_seed(0))]

torch.save(dict(X=X, V=vocab), "poems.pt")
print(f"{len(poems):,} 首，{sum(map(len, poems)):,} 個字和標點")
