import React, { useEffect, useReducer, useRef, useState } from 'react';
import { Box, Text, useApp, useCursor, useInput, usePaste } from 'ink';
import stringWidth from 'string-width';
import { Line } from './edit';
import { toHans } from './hans';
import { onMouse, type Mouse } from './mouse';
import { Poet } from './poet';
import { Spinner } from './spinner';
import { PALETTES, saveConfig, type Config, type Mode, type Palette } from './theme';
import { compose, prepare } from './write';

export type Poem = { kind: 'poem'; head: string; body: string; cut?: boolean };
type Item = Poem | { kind: 'note'; echo?: string; text: string; warn?: boolean };
/** 畫面上的一行，由幾段不同顏色的字組成 */
type Row = { t: string; c?: string }[];

const COMMANDS: { name: string; arg?: string; about: string }[] = [
  { name: '/again', about: '用上一個開頭再寫一首' },
  { name: '/temp', arg: '0–2', about: '溫度，愈高愈大膽，愈低愈穩當' },
  { name: '/show', about: '每寫一個字，列出它想到的幾個字' },
  { name: '/copy', about: '複製最後一首' },
  { name: '/hans', about: '切換簡體與繁體' },
  { name: '/theme', arg: 'light | dark | auto', about: '淺底、深底，或跟著終端機' },
  { name: '/clear', about: '清掉畫面' },
  { name: '/help', about: '指令與快捷鍵' },
  { name: '/exit', about: '離開' },
  { name: '/quit', about: '離開' },
];
const KEYS: [string, string][] = [['Enter', '寫一首；空著按，由它起頭'], ['Esc', '停筆；連按兩次清空'], ['↑ ↓', '翻出打過的開頭'], ['滾輪、PgUp / PgDn', '看前面寫過的，End 回到最下面'], ['Shift 加拖曳', '選字複製'], ['Ctrl+A / E', '移到最前、最後'], ['Ctrl+W / U / K', '刪一個詞、刪到最前、刪到最後'], ['Ctrl+Y', '貼回剛才刪掉的'], ['Ctrl+C', '停筆；連按兩次離開']];

const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - stringWidth(s)));
/** 照寬度斷行，每一行畫出來就是一行，才算得準畫面用掉了幾行 */
function wrap(s: string, w: number) {
  const out: string[] = [];
  for (const line of s.split('\n')) { let cur = ''; for (const c of line) { if (stringWidth(cur + c) > w) { out.push(cur); cur = ''; } cur += c; } out.push(cur); }
  return out;
}
export const poemLines = (s: string, w: number) => { const out = wrap(s.replace(/。(?=.)/gu, '。\n'), w); return out.length ? out : ['']; };

/** 一首詩：前面一個點，你打的字是終端機本來的顏色，它接的字是另一種顏色，中間不換行 */
function poemRows({ head, body, cut }: Omit<Poem, 'kind'>, cols: number, pal: Palette, hans: boolean, live = false): Row[] {
  let at = 0; const rows = poemLines(head + body, cols - 6);
  return rows.map((row, r) => {
    const k = Math.max(0, Math.min(row.length, head.length - at)), s = hans ? toHans(row) : row, last = r === rows.length - 1; at += row.length;
    return [{ t: r ? '  ' : '● ', c: pal.accent }, { t: s.slice(0, k) }, { t: s.slice(k) + (live && last ? '▍' : ''), c: pal.accent }, ...(cut && last ? [{ t: ' ⋯⋯', c: pal.muted }] : [])];
  });
}
function itemRows(it: Item, cols: number, pal: Palette, hans: boolean): Row[] {
  if (it.kind === 'poem') return poemRows(it, cols, pal, hans);
  const body = wrap(it.text, cols - 7).map((t, i): Row => [{ t: (it.echo ? (i ? '     ' : '  ⎿  ') : '  ') + t, c: it.warn ? pal.accent : pal.muted }]);
  return it.echo ? [[{ t: '❯ ' + it.echo, c: pal.muted }], ...body] : body;
}

export function App({ P, seen, config, poems }: { P: Poet; seen: 'light' | 'dark'; config: Config; poems: Poem[] }) {
  const { exit } = useApp(), stdout = process.stdout, { setCursorPosition } = useCursor();
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const [size, setSize] = useState({ cols: stdout.columns || 80, rows: stdout.rows || 24 }), { cols, rows } = size;
  const [items, setItems] = useState<Item[]>([]), [top, setTop] = useState<number | null>(null); // top：從第幾行看起，null 是一直跟著最新的
  const [live, setLive] = useState<{ head: string; body: string; top: [string, number][] } | null>(null);
  const [cfg, setCfg] = useState(config), [T, setT] = useState(0.8), [show, setShow] = useState(false), [sel, setSel] = useState(0), [hint, setHint] = useState(''), [notice, setNotice] = useState(''); // notice：輸入框上面靠右的一句話，下一首開始就換掉

  const line = useRef(new Line()).current, hist = useRef<string[]>([]), hi = useRef(-1), draft = useRef(''), job = useRef<{ stop: boolean } | null>(null), next = useRef<string | null>(null), last = useRef(''), press = useRef({ key: '', at: 0 });
  const pal = PALETTES[cfg.theme === 'auto' ? seen : cfg.theme], hans = cfg.hans;
  const now = useRef({ T, items }); now.current = { T, items };

  const add = (x: Item) => { if (x.kind === 'poem') poems.push(x); setItems((a) => [...a, x]); };
  useEffect(() => { const on = () => setSize({ cols: stdout.columns || 80, rows: stdout.rows || 24 }); stdout.on('resize', on); return () => void stdout.off('resize', on); }, []);

  const quit = () => { if (job.current) job.current.stop = true; exit(); };
  const flash = (s: string) => { setHint(s); setTimeout(() => setHint((h) => (h === s ? '' : h)), 1500); };
  /** 同一個鍵在一秒半裡連按兩次 */
  const twice = (key: string, s: string) => { const t = Date.now(), ok = press.current.key === key && t - press.current.at < 1500; press.current = { key: ok ? '' : key, at: t }; if (!ok) flash(s); return ok; };

  async function write(raw: string) {
    if (job.current) { next.current = raw; redraw(); return; }
    const me = (job.current = { stop: false }), { head, unknown } = prepare(P, raw); last.current = raw; setTop(null);
    const odd = [...new Set(unknown)], short = odd.slice(0, 6).join('') + (odd.length > 6 ? '⋯' : '');
    setNotice(!unknown ? '' : head ? `「${short}」太少見，跳過了` : `「${short}」太少見，由它起頭`);
    let body = ''; setLive({ head, body, top: [] });
    await new Promise((r) => setTimeout(r, 120));
    for (const { char, top } of compose(P, head, now.current.T)) {
      if (me.stop) break;
      body += char; setLive({ head, body, top });
      await new Promise((r) => setTimeout(r, '，。'.includes(char) ? 170 : 65));
    }
    job.current = null; setLive(null); if (head + body) add({ kind: 'poem', head, body, cut: me.stop });
    const q = next.current; next.current = null; if (q !== null) write(q);
  }

  function command(input: string) {
    const [name, arg = ''] = input.trim().split(/\s+/), say = (text: string, warn = false) => add({ kind: 'note', echo: input.trim(), text, warn });
    const update = (c: Config) => { setCfg(c); saveConfig(c); };
    switch (name) {
      case '/again': return void write(last.current);
      case '/temp': {
        const v = Number(arg);
        if (!arg) return say(`現在是 ${T.toFixed(2)}。0 是每次都挑機會最大的字，0.7 到 0.8 最像樣，過了 1.3 就開始胡說`);
        if (!Number.isFinite(v) || v < 0 || v > 2) return say('溫度在 0 到 2 之間，例如 /temp 0.6', true);
        setT(v); return say(`溫度改成 ${v.toFixed(2)}`);
      }
      case '/show': setShow(!show); return say(show ? '不再列出它想到的字' : '寫的時候，詩的下面會列出它想到的幾個字');
      case '/copy': {
        const p = now.current.items.findLast((x) => x.kind === 'poem'); if (!p || p.kind !== 'poem') return say('還沒有寫過', true);
        const s = poemLines(p.head + p.body, 200).join('\n'); stdout.write(`\x1b]52;c;${Buffer.from(hans ? toHans(s) : s).toString('base64')}\x07`); return say('複製好了');
      }
      case '/hans': return update({ ...cfg, hans: !hans });
      case '/theme':
        if (!['light', 'dark', 'auto'].includes(arg)) return say(`現在是 ${cfg.theme}${cfg.theme === 'auto' ? `，這個終端機是${seen === 'light' ? '淺' : '深'}底` : ''}。可以用 /theme light、dark 或 auto`, !!arg);
        return update({ ...cfg, theme: arg as Mode });
      case '/clear': setTop(null); setNotice(''); return setItems([]);
      case '/help': return say([...COMMANDS.map((c) => pad(c.name + (c.arg ? ` ${c.arg}` : ''), 28) + c.about), '', ...KEYS.map(([k, d]) => pad(k, 28) + d)].join('\n'));
      case '/exit': case '/quit': return quit();
      default: return say(`沒有這個指令，打 / 看全部`, true);
    }
  }

  const menu = line.s.startsWith('/') && !line.s.includes(' ') ? COMMANDS.filter((c) => c.name.startsWith(line.s)) : [], pick = menu[Math.min(sel, menu.length - 1)];
  const ghost = COMMANDS.find((c) => c.arg && line.s === c.name + ' ')?.arg ?? '';
  function submit() {
    const s = line.s, m = s.startsWith('/') && !s.includes(' ') ? COMMANDS.filter((c) => c.name.startsWith(s)) : [], cmd = m.length ? m[Math.min(sel, m.length - 1)].name : s;
    line.set(''); setSel(0); setTop(null); hi.current = -1;
    if (cmd.trim() && hist.current[0] !== cmd.trim()) hist.current.unshift(cmd.trim());
    if (/^(exit|quit)$/i.test(cmd.trim())) quit(); else if (cmd.startsWith('/')) command(cmd); else write(cmd);
  }
  const history = (d: number) => {
    const h = hist.current; if (hi.current < 0) draft.current = line.s;
    hi.current = Math.max(-1, Math.min(h.length - 1, hi.current + d)); line.set(hi.current < 0 ? draft.current : h[hi.current]);
  };

  // 上面的框和下面的輸入框不動，中間放得下幾行就畫幾行
  const TOP = rows >= 16 ? 6 : rows >= 12 ? 4 : 0, inner = Math.max(1, rows - TOP - 6);
  const all: Row[] = [];
  for (const it of items) { if (all.length) all.push([]); all.push(...itemRows(it, cols, pal, hans)); }
  if (live) {
    if (all.length) all.push([]); all.push(...poemRows(live, cols, pal, hans, true));
    if (show && live.top.length) all.push([], [{ t: '  ' }, ...live.top.map(([c, v]) => ({ t: `${hans ? toHans(c) : c} ${v < 0.0005 ? '<0.1' : (v * 100).toFixed(v < 0.1 ? 1 : 0)}%   `, c: c === live.body.at(-1) ? pal.accent : pal.muted }))]);
  }
  const max = Math.max(0, all.length - inner), from0 = Math.min(top ?? max, max), below = max - from0;
  const scroll = (d: number) => setTop((v) => { const n = Math.max(0, Math.min(v ?? max, max) + d); return n >= max ? null : n; });
  // 往上捲的時候，輸入框上面出現一個按鈕，按下去回到最新的一行
  const DOWN = '  ↓ 回到最下面  ', bx = Math.max(0, Math.floor((cols - stringWidth(DOWN)) / 2));
  const mouse = useRef<(m: Mouse) => void>(() => {}); mouse.current = (m) => { if (m.kind !== 'click') scroll(m.kind === 'up' ? -2 : 2); else if (below && m.y === rows - 6 && m.x >= bx && m.x < bx + stringWidth(DOWN)) setTop(null); };
  useEffect(() => onMouse((m) => mouse.current(m)), []);
  const view = all.slice(from0, from0 + inner); while (view.length < inner) view.push([]);
  // 指令選單蓋在內容的最下面幾行，內容本身不移動
  if (menu.length) { const n = Math.min(menu.length, inner), a = Math.max(0, Math.min((menu.indexOf(pick) - n + 1), menu.length - n)); view.splice(inner - n - 1 < 0 ? 0 : inner - n - 1, n + 1, ...(inner > n ? [[] as Row] : []), ...menu.slice(a, a + n).map((c): Row => [{ t: '  ' + pad(c.name + (c.arg ? ` ${c.arg}` : ''), 28) + c.about, c: c === pick ? pal.accent : pal.muted }])); }

  usePaste((s) => { line.insert(s); setSel(0); redraw(); });
  useInput((c, k) => {
    if (k.pageUp) return scroll(1 - inner); if (k.pageDown) return scroll(inner - 1);
    if (k.shift && k.upArrow) return scroll(-1); if (k.shift && k.downArrow) return scroll(1);
    if (k.ctrl && c === 'c') { if (job.current) job.current.stop = true; else if (line.s) line.set(''); else if (twice('c', '再按一次 Ctrl+C 離開')) quit(); }
    else if (k.ctrl && c === 'd') { if (line.s) line.del(); else if (twice('d', '再按一次 Ctrl+D 離開')) quit(); }
    else if (k.escape) { if (job.current) { job.current.stop = true; next.current = null; } else if (menu.length) line.set(''); else if (line.s && twice('esc', '再按一次 Esc 清空')) line.set(''); }
    else if (k.return) submit();
    else if (k.tab) { if (pick) line.set(pick.name + (pick.arg ? ' ' : '')); }
    else if (k.upArrow || (k.ctrl && c === 'p')) { if (menu.length) setSel((v) => (Math.min(v, menu.length - 1) + menu.length - 1) % menu.length); else history(1); }
    else if (k.downArrow || (k.ctrl && c === 'n')) { if (menu.length) setSel((v) => (v + 1) % menu.length); else history(-1); }
    else if (k.leftArrow) { if (k.ctrl || k.meta) line.wordLeft(); else line.left(); }
    else if (k.rightArrow) { if (k.ctrl || k.meta) line.wordRight(); else line.right(); }
    else if (k.home) line.home();
    else if (k.end) { if (line.s) line.end(); else setTop(null); }
    else if (k.backspace) { if (k.meta || k.ctrl) line.backWord(); else line.back(); setSel(0); }
    else if (k.delete) { line.del(); setSel(0); }
    else if (k.ctrl) ({ a: () => line.home(), e: () => line.end(), b: () => line.left(), f: () => line.right(), h: () => line.back(), w: () => line.backWord(), u: () => line.killLeft(), k: () => line.killRight(), y: () => line.yank() } as Record<string, () => void>)[c]?.();
    else if (k.meta) ({ b: () => line.wordLeft(), f: () => line.wordRight() } as Record<string, () => void>)[c]?.();
    else if (c) { const cr = c.search(/[\r\n]/); line.insert(cr < 0 ? c : c.slice(0, cr)); setSel(0); if (cr >= 0) submit(); }
    redraw();
  });

  // 輸入的字比一行長的時候，只畫游標附近的一段
  const room = cols - 4; let from = 0; while (stringWidth(line.s.slice(from, line.p)) > room - 1) from++;
  let shown = ''; for (const c of line.s.slice(from)) { if (stringWidth(shown + c) > room) break; shown += c; }

  setCursorPosition({ x: 2 + stringWidth(line.s.slice(from, line.p)), y: rows - 3 });

  const rule = '─'.repeat(cols);
  return (
    <Box flexDirection="column" width={cols} height={rows}>
      {TOP ? (
        <Box height={TOP} flexShrink={0}>
          <Box alignSelf="flex-start" flexDirection="column" borderStyle="round" borderColor={pal.accent} paddingX={1}>
            <Text wrap="truncate"><Text color={pal.accent}>❀</Text> <Text bold color={pal.second}>verse</Text><Text color={pal.muted}> v0.1.0</Text></Text>
            {TOP === 6 ? <Text wrap="truncate" color={pal.second}>  {(P.params / 1e6).toFixed(2)}M params · 132K Tang–Song poems</Text> : null}
            {TOP === 6 ? <Box alignSelf="flex-end"><Text wrap="truncate" color={pal.muted}>Model © 2026 Zetfung Liu</Text></Box> : null}
          </Box>
        </Box>
      ) : null}
      {view.map((row, i) => <Text key={i} wrap="truncate">{row.length ? row.map((x, k) => <Text key={k} color={x.c}>{x.t}</Text>) : ' '}</Text>)}
      <Text>{below ? <>{' '.repeat(bx)}<Text color={pal.accent} backgroundColor={pal.button}>{DOWN}</Text></> : ' '}</Text>
      <Box height={1} flexShrink={0} justifyContent="space-between" gap={2}>{live ? <Spinner pal={pal} count={live.head.length + live.body.length} /> : <Text> </Text>}<Text wrap="truncate" color={pal.second}>{notice}</Text></Box>
      <Text color={pal.line}>{rule}</Text>
      <Text wrap="truncate"><Text color={live ? pal.muted : pal.accent}>❯</Text> {shown || <Text color={pal.muted}>{live ? '' : '打幾個字當開頭'}</Text>}<Text color={pal.muted}>{ghost}</Text></Text>
      <Text color={pal.line}>{rule}</Text>
      <Box justifyContent="space-between" paddingX={2} height={1} flexShrink={0}>
        <Text color={pal.muted} wrap="truncate">{hint || (live && next.current !== null ? `接下來寫「${next.current || '由它起頭'}」` : menu.length ? '↑ ↓ 選 · Tab 補上 · Enter 執行' : '/ 看指令')}</Text>
        <Text color={pal.muted}>溫度 {T.toFixed(2)}{show ? ' · 列出候選' : ''}{hans ? ' · 简体' : ''}</Text>
      </Box>
    </Box>
  );
}
