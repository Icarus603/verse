#!/usr/bin/env bun
// verse：在終端機裡，讓讀過十三萬首唐宋詩的小模型接著你的字寫下去
import React from 'react';
import { render } from 'ink';
import { parseArgs } from 'node:util';
import { version } from '../package.json';
import { App, poemLines, type Poem } from './app';
import { toHans } from './hans';
import { Poet } from './poet';
import { canvas, closeScreen, openScreen } from './screen';
import { PALETTES, detect, loadConfig } from './theme';
import { enableMouse } from './mouse';
import { compose, prepare } from './write';

const HELP = `verse ${version}  讀過十三萬首唐宋絕句與律詩的小模型，接著你的字寫下去

  verse              打開
  verse 晚霞          直接寫一首就離開
  verse 晚霞 -n 3     寫三首

  -t, --temp <0–2>   溫度，預設 0.8
  -n, --count <n>    寫幾首
      --hans         用簡體
  -h, --help
  -v, --version`;

const color = (hex: string, s: string) => (process.env.NO_COLOR ? s : `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(';')}m${s}\x1b[0m`);

let args; try { args = parseArgs({ allowPositionals: true, options: { temp: { type: 'string', short: 't' }, count: { type: 'string', short: 'n' }, hans: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } }); }
catch (e) { console.error((e as Error).message + '\n\n' + HELP); process.exit(2); }
const { values: o, positionals } = args, tty = !!process.stdout.isTTY, config = loadConfig();

if (o.help) console.log(HELP);
else if (o.version) console.log(version);
else if (positionals.length || o.count || !tty || !process.stdin.isTTY) {
  const T = Number(o.temp ?? 0.8), n = Number(o.count ?? 1);
  if (!(T >= 0 && T <= 2) || !Number.isInteger(n) || n < 1) { console.error('溫度在 0 到 2 之間，首數是 1 以上的整數'); process.exit(2); }
  const P = new Poet(), { head, unknown } = prepare(P, positionals.join('')), hans = o.hans ?? config.hans, conv = (s: string) => (hans ? toHans(s) : s);
  const hex = PALETTES[config.theme !== 'auto' ? config.theme : tty ? await detect() : 'light'].accent, red = (s: string) => (tty ? color(hex, s) : s);
  if (unknown) console.error(`「${unknown}」太少見，它不認得，跳過了`);
  for (let i = 0; i < n; i++) {
    if (i) process.stdout.write('\n');
    process.stdout.write(conv(head).replace(/。(?=.)/gu, '。\n')); let nl = head.endsWith('。');
    for (const { char } of compose(P, head, T)) { process.stdout.write((nl ? '\n' : '') + red(conv(char))); nl = char === '。'; if (tty) await Bun.sleep(50); }
    process.stdout.write('\n');
  }
} else {
  const P = new Poet(), seen = await detect(), poems: Poem[] = [];
  openScreen(); enableMouse();
  // debug：Ink 每次都交出一整個畫面，由 screen.ts 來畫
  await render(<App P={P} seen={seen} config={config} poems={poems} />, { stdout: canvas, exitOnCtrlC: false, debug: true, patchConsole: false }).waitUntilExit();
  closeScreen();
  // 全螢幕收起來以後，把寫過的詩留在終端機裡
  const c = loadConfig(), pal = PALETTES[c.theme === 'auto' ? seen : c.theme];
  for (const p of poems) { let at = 0; console.log(poemLines(p.head + p.body, (process.stdout.columns || 80) - 6).map((row) => { const k = Math.max(0, Math.min(row.length, p.head.length - at)), t = c.hans ? toHans(row) : row; at += row.length; return t.slice(0, k) + color(pal.accent, t.slice(k)); }).join('\n') + '\n'); }
}
process.exit(0);
