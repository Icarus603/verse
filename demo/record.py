# 錄一段示範：python3 demo/record.py light|dark 輸出.cast，再用 agg 轉成 GIF
import fcntl, json, os, pty, select, struct, sys, tempfile, termios, time

theme, out = sys.argv[1], sys.argv[2]
R, C, BG = 22, 72, {'light': 'fcfc/fafa/f6f6', 'dark': '1d1d/1b1b/1919'}[theme]
pid, fd = pty.fork()
if pid == 0:
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack('HHHH', R, C, 0, 0))
    os.environ.update(TERM='xterm-256color', COLORTERM='truecolor', HOME=tempfile.mkdtemp())
    os.execv('dist/verse', ['verse'])
t0, ev = time.time(), []

def wait(sec):
    end = time.time() + sec
    while time.time() < end:
        if select.select([fd], [], [], .02)[0]:
            b = os.read(fd, 65536)
            if b'\x1b]11;?' in b: os.write(fd, f'\x1b]11;rgb:{BG}\x07'.encode())
            ev.append((time.time() - t0, b))

def typing(s, gap=.32):
    for c in s: os.write(fd, c.encode()); wait(gap)

wait(1.4)
typing('晚霞'); wait(.5); typing('\r'); wait(4.6)
typing('/', .7); typing('sh', .2); wait(.4); typing('\r'); wait(.8)
typing('春風'); wait(.4); typing('\r'); wait(4.8)
os.kill(pid, 9)
buf, rows = b'', []
for t, b in ev:  # 中文字可能被切在兩段之間
    buf += b
    try: s, buf = buf.decode(), b''
    except UnicodeDecodeError as e: s, buf = buf[:e.start].decode(), buf[e.start:]
    rows.append([round(t, 3), 'o', s])
with open(out, 'w') as f:
    f.write(json.dumps({'version': 2, 'width': C, 'height': R}) + '\n')
    for r in rows: f.write(json.dumps(r, ensure_ascii=False) + '\n')
