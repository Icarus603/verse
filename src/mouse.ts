// 滑鼠：Ink 不理會滑鼠，所以在它讀輸入以前，先把滑鼠的訊號挑出來
export type Mouse = { kind: 'up' | 'down' | 'click'; x: number; y: number };
const { stdin, stdout } = process, ears = new Set<(m: Mouse) => void>(), KIND: Record<string, Mouse['kind']> = { '64': 'up', '65': 'down', '0': 'click' };
export const onMouse = (f: (m: Mouse) => void) => { ears.add(f); return () => void ears.delete(f); };

export function enableMouse() {
  const read = stdin.read.bind(stdin);
  stdin.read = ((n?: number) => {
    const c = read(n); if (c === null) return c;
    return c.toString().replace(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g, (_: string, b: string, x: string, y: string, t: string) => { const kind = KIND[b]; if (kind && t === 'M') for (const f of ears) f({ kind, x: +x - 1, y: +y - 1 }); return ''; });
  }) as typeof stdin.read;
  stdout.write('\x1b[?1000h\x1b[?1006h');
  process.on('exit', () => stdout.write('\x1b[?1006l\x1b[?1000l'));
}
