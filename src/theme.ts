// 配色：淺底與深底各一套。打開時問終端機的底色，自動挑；/theme 可以指定，記在 ~/.config/verse/config.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type Mode = 'auto' | 'light' | 'dark';
/** 淺底是酒紅配金，深底是深淺不同的天青。accent：它寫的字、點、花；second：名字與介紹；line：輸入框上下的線 */
export type Palette = { accent: string; glow: string; second: string; line: string; button: string; muted: string };
export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: { accent: '#7a1c33', glow: '#cf8a9b', second: '#96703f', line: '#c4a46c', button: '#f1e6d0', muted: '#7d776d' },
  dark: { accent: '#74c3e8', glow: '#d3f0ff', second: '#a5cadb', line: '#47697a', button: '#20343f', muted: '#8a8f92' },
};

const DIR = join(homedir(), '.config', 'verse'), FILE = join(DIR, 'config.json');
export type Config = { theme: Mode; hans: boolean };
export function loadConfig(): Config {
  try { const c = JSON.parse(readFileSync(FILE, 'utf8')); return { theme: c.theme === 'light' || c.theme === 'dark' ? c.theme : 'auto', hans: c.hans === true }; } catch { return { theme: 'auto', hans: false }; }
}
export function saveConfig(c: Config) { try { if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true }); writeFileSync(FILE, JSON.stringify(c, null, 2) + '\n'); } catch {} }

/** 問終端機的底色（OSC 11），亮的算淺底。問不到就看 COLORFGBG，再不行當作深底 */
export function detect(): Promise<'light' | 'dark'> {
  const fallback = (): 'light' | 'dark' => { const bg = Number((process.env.COLORFGBG ?? '').split(';').pop()); return Number.isFinite(bg) && (bg === 7 || bg === 15) ? 'light' : 'dark'; };
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) return Promise.resolve(fallback());
  return new Promise((res) => {
    let buf = '';
    // 用 readable 讀，和 Ink 接手以後的讀法一樣；改用 data 事件，Bun 會在交接時斷掉
    const on = () => {
      let c; while ((c = stdin.read()) !== null) buf += c.toString();
      const m = buf.match(/\]11;rgba?:([0-9a-f]+)\/([0-9a-f]+)\/([0-9a-f]+)/i);
      if (m) { const [r, g, b] = m.slice(1, 4).map((h) => parseInt(h, 16) / (16 ** h.length - 1)); done(0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? 'light' : 'dark'); }
    };
    const done = (v: 'light' | 'dark') => { clearTimeout(timer); stdin.removeListener('readable', on); res(v); };
    const timer = setTimeout(() => done(fallback()), 200);
    stdin.setRawMode(true); stdin.addListener('readable', on); stdout.write('\x1b]11;?\x07');
  });
}
