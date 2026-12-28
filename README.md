<h1 align="center">❀ verse</h1>

<p align="center">
  <b>從頭訓練的小 transformer，179 萬個參數，只讀過唐宋的詩。</b><br>
  在終端機裡打幾個字，它接著寫下去。
</p>

<p align="center">
  <a href="https://github.com/Icarus603/verse/releases/latest"><img src="https://img.shields.io/github/v/release/Icarus603/verse?style=flat-square&label=release&labelColor=2b2724&color=7a1c33" alt="release"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-96703f?style=flat-square" alt="macOS、Linux、Windows">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7d776d?style=flat-square&labelColor=2b2724" alt="MIT"></a>
</p>

<p align="center">
  <img src="demo/demo.webp" width="720" alt="打「明月」，verse 接著寫完一首">
</p>

<table align="center">
  <tr align="center">
    <td width="180"><b>1,790,400</b><br>個參數</td>
    <td width="180"><b>132,268</b><br>首唐宋的詩</td>
    <td width="180"><b>21 分鐘</b><br>一臺 M4 MacBook Pro</td>
    <td width="180"><b>1.8 MB</b><br>不連網路</td>
  </tr>
</table>

## 安裝

macOS 和 Linux：

```sh
curl -fsSL https://raw.githubusercontent.com/Icarus603/verse/main/install.sh | sh
```

Windows，在 PowerShell 裡：

```powershell
irm https://raw.githubusercontent.com/Icarus603/verse/main/install.ps1 | iex
```

裝好以後打 `verse`。

## 怎麼用

打一個字、兩個字，或者半首詩，按 Enter。你打的字留在原處，它接在後面寫下去，用另一種顏色。什麼都不打，直接按 Enter，由它起頭。簡體、繁體都可以。

<details>
<summary>全部的指令</summary>

| 指令 | |
|---|---|
| `/again` | 用上一個開頭再寫一首 |
| `/temp 0.6` | 溫度，0 到 2。愈低愈穩當，愈高愈大膽，0.7 到 0.8 最像樣 |
| `/show` | 每寫一個字，列出它想到的幾個字和各自的機會 |
| `/copy` | 複製最後一首 |
| `/hans` | 切換簡體與繁體 |
| `/theme` | `light`、`dark`，或 `auto` 跟著終端機的底色 |
| `/clear` | 清掉畫面 |
| `/help` | 全部的指令與快捷鍵 |
| `/exit`、`/quit` | 離開，寫過的詩留在終端機裡 |

</details>

寫到一半按 Esc 停筆。前面寫過的，用滾輪或 PgUp、PgDn 看，點「回到最下面」就回來。

也可以不打開介面，直接要一首：

```sh
verse 晚霞
verse 晚霞 -n 3 -t 0.6
verse 晚霞 > poem.txt
```

在 PowerShell 裡把詩存進變數，或者用 `|` 接給別的指令，先讓它用 UTF-8 讀：

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$poem = verse 晚霞
```

## 它是怎麼學的

一開始它什麼都不會，每個字都在 3,500 個字裡亂猜。讀了 6,000 步，每步 256 首，再拿 4,096 首它沒讀過的詩來考，每個字像在 55 個字裡猜。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="demo/train-dark.svg">
    <img src="demo/train-light.svg" width="760" alt="訓練曲線：從 3,500 個字裡亂猜，降到像在 55 個字裡猜">
  </picture>
</p>

沒有人教它押韻，它自己學會了。十六個注意力頭裡，有一個專門回頭看前面的韻腳。下面這首是它寫的，寫最後的「山」以前，這個頭看的是「殘」和「寒」：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="demo/rhyme-dark.svg">
    <img src="demo/rhyme-light.svg" width="760" alt="寫「山」以前，52% 的注意力在「殘」，40% 在「寒」">
  </picture>
</p>

拿掉這個頭，押韻的比例從 85% 掉到 8%。

## 模型

和 GPT 是同一種結構。

| | |
|---|---|
| 一個 token | 一個字或一個標點 |
| 字表 | 3,500 個，加一個表示開頭與結尾的記號 |
| 向量 | 160 維 |
| 層數 | 4，每層 4 個注意力頭、640 個神經元 |
| 位置 | 旋轉位置編碼 |
| 正規化 | RMSNorm，放在每一層前面 |
| 參數 | 1,790,400 |

詩來自 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry)，取其中唐宋的絕句與律詩，一共 5,635,656 個字和標點，用 PyTorch 和 AdamW 訓練。參數存成 −127 到 127 的整數，由 [`src/poet.ts`](src/poet.ts) 直接計算，沒有用到任何機器學習的套件。

## 自己訓練一個

需要 [uv](https://docs.astral.sh/uv/)。

```sh
cd train
git clone --depth 1 https://github.com/chinese-poetry/chinese-poetry
uv run data.py      # 整理出 poems.pt
uv run train.py     # 訓練，存成 poet.pt
uv run export.py    # 換掉 ../model/poet.bin
```

## 開發

需要 [Bun](https://bun.sh)。

```sh
bun install
bun start           # 直接跑
bun run local       # 打包成單一執行檔，裝到 ~/.local/bin
```

| | |
|---|---|
| `src/poet.ts` | 模型 |
| `src/write.ts` | 讀開頭，一個字一個字地抽 |
| `src/app.tsx` | 介面，用 [Ink](https://github.com/vadimdemedes/ink) |
| `train/` | 整理資料、訓練、輸出 |

## 授權

[MIT](LICENSE) © 2026 Zetfung Liu
