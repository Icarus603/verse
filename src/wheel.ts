// 滾輪：Ink 不理會滑鼠，所以在它讀輸入以前，先把滑鼠的訊號挑出來
type On = (d: 1 | -1) => void;
const { stdin, stdout } = process, ears = new Set<On>();
export const onWheel = (f: On) => { ears.add(f); return () => void ears.delete(f); };

export function enableWheel() {
  const read = stdin.read.bind(stdin);
  stdin.read = ((n?: number) => {
    const c = read(n); if (c === null) return c;
    return c.toString().replace(/\x1b\[<(\d+);\d+;\d+[Mm]/g, (_: string, b: string) => { if (b === '64' || b === '65') for (const f of ears) f(b === '64' ? -1 : 1); return ''; });
  }) as typeof stdin.read;
  stdout.write('\x1b[?1000h\x1b[?1006h');
  process.on('exit', () => stdout.write('\x1b[?1006l\x1b[?1000l'));
}
