// 把 Ink 排好的畫面畫到終端機：每一行直接指定畫在第幾行，只重畫有變的行；視窗改了大小就整個重來
import { EventEmitter } from 'node:events';
import stringWidth from 'string-width';

const real = process.stdout, ears = new Set<() => void>();
const size = () => ({ columns: real.columns || 80, rows: real.rows || 24 });
let drawn: string[] | null = null, cursor = { x: 0, y: 0 }, last = '', open = false;

/** 交給 Ink 的輸出：Ink 每次寫進來一整個畫面 */
export const canvas = Object.assign(new EventEmitter(), size(), {
  isTTY: true,
  write(s: string, ...rest: unknown[]) {
    // 開關貼上模式這一類只有控制碼的，照原樣送出去
    if (/^(\x1b\[[?>=<]?[\d;]*[A-Za-z])+$/.test(s)) real.write(s); else if (open) paint(s.split('\n'));
    // Ink 離開以前會等寫完的回報
    const done = rest.findLast((x) => typeof x === 'function') as (() => void) | undefined; if (done) queueMicrotask(done);
    return true;
  },
}) as unknown as NodeJS.WriteStream;

/** 新內容直接蓋在舊內容上，蓋完才擦掉行尾多出來的，中間沒有空白的一刻，所以不閃 */
function paint(lines: string[]) {
  const { rows, columns } = size(); lines = lines.slice(0, rows); let out = '';
  for (let i = 0; i < Math.max(lines.length, drawn ? drawn.length : rows); i++) if (!drawn || lines[i] !== drawn[i]) out += `\x1b[${i + 1};1H\x1b[0m${lines[i] ?? ''}\x1b[0m${stringWidth(lines[i] ?? '') < columns ? '\x1b[K' : ''}`; // 剛好畫滿一行就不擦，不然會擦掉最後一格
  drawn = lines; const at = `\x1b[${cursor.y + 1};${cursor.x + 1}H`;
  if (out) real.write(`\x1b[?2026h\x1b[?25l${out}${at}\x1b[?25h\x1b[?2026l`); else if (at !== last) real.write(at);
  last = at;
}

export const setCursor = (x: number, y: number) => { cursor = { x, y }; };
export const onResize = (f: () => void) => { ears.add(f); return () => void ears.delete(f); };
export const screenSize = size;

const resized = () => { const n = size(); if (n.columns === canvas.columns && n.rows === canvas.rows) return; Object.assign(canvas, n); drawn = null; for (const f of ears) f(); };
/** 換到另一個畫面，並關掉自動折行 */
export function openScreen() {
  open = true; real.write('\x1b[?1049h\x1b[?7l\x1b[2J'); real.on('resize', resized);
  // Windows 改了視窗大小不會送訊號，自己定時去問；大小有變，它會發出 resize
  if (process.platform === 'win32') setInterval(() => (real as unknown as { _refreshSize?: () => void })._refreshSize?.(), 100).unref();
  process.on('exit', closeScreen); for (const s of ['SIGTERM', 'SIGHUP'] as const) process.on(s, () => process.exit(0));
}
export function closeScreen() { if (!open) return; open = false; real.off('resize', resized); real.write('\x1b[?7h\x1b[?1049l\x1b[?25h'); }
