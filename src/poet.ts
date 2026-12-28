// 讀過十三萬首唐宋絕句律詩的小 transformer：四層、每層四個頭、向量 160 個數字、1,790,400 個參數
import { readFileSync } from 'node:fs';
import bin from '../model/poet.bin' with { type: 'file' };

export type State = { K: Float32Array[]; V: Float32Array[]; n: number };
const D = 160, NL = 4, NH = 4, HD = 40, FF = 640, MAXT = 80;

export class Poet {
  vocab: string[] = [];
  ix = new Map<string, number>();
  private p: Record<string, Float32Array> = {};
  private cos = new Float32Array(MAXT * 20);
  private sin = new Float32Array(MAXT * 20);

  constructor() {
    const buf = readFileSync(bin), b = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), dv = new DataView(b);
    const n = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    this.vocab = ['', ...h.vocab]; this.vocab.forEach((c, i) => this.ix.set(c, i));
    // 每一列存一個縮放倍數和一排 −127～127 的整數
    let o = 4 + n;
    for (const [k, rows, cols] of h.t as [string, number, number][]) {
      const sc = new Float32Array(b.slice(o, o + rows * 4)); o += rows * 4;
      const q = new Int8Array(b, o, rows * cols); o += rows * cols;
      const f = new Float32Array(rows * cols); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) f[i * cols + j] = q[i * cols + j] * sc[i];
      this.p[k] = f;
    }
    for (let t = 0; t < MAXT; t++) for (let i = 0; i < 20; i++) { const a = t / 10000 ** ((2 * i) / HD); this.cos[t * 20 + i] = Math.cos(a); this.sin[t * 20 + i] = Math.sin(a); }
  }

  get params() { return Object.values(this.p).reduce((a, v) => a + v.length, 0); }
  fresh(): State { return { K: Array.from({ length: NL }, () => new Float32Array(MAXT * D)), V: Array.from({ length: NL }, () => new Float32Array(MAXT * D)), n: 0 }; }

  private mul(w: Float32Array, x: Float32Array, m: number) { const n = x.length, y = new Float32Array(m); for (let i = 0; i < m; i++) { let s = 0; const o = i * n; for (let j = 0; j < n; j++) s += w[o + j] * x[j]; y[i] = s; } return y; }
  private norm(x: Float32Array, g: Float32Array) { let s = 0; for (const v of x) s += v * v; const k = 1 / Math.sqrt(s / x.length + 1e-6); return x.map((v, i) => v * k * g[i]); }

  /** 多讀一個字，回傳下一個字的分數 */
  step(s: State, tok: number) {
    const p = this.p, t = s.n, x = p.e.slice(tok * D, tok * D + D); for (let i = 0; i < D; i++) x[i] *= Math.sqrt(D) * 0.1;
    for (let l = 0; l < NL; l++) {
      const z = this.mul(p[`${l}.qkv`], this.norm(x, p[`${l}.n1`]), 3 * D), q = z.subarray(0, D), k = z.subarray(D, 2 * D), v = z.subarray(2 * D), out = new Float32Array(D);
      for (const a of [q, k]) for (let h = 0; h < NH; h++) for (let i = 0; i < 20; i++) { const A = h * HD + 2 * i, m = a[A], n = a[A + 1], c = this.cos[t * 20 + i], w = this.sin[t * 20 + i]; a[A] = m * c - n * w; a[A + 1] = m * w + n * c; }
      s.K[l].set(k, t * D); s.V[l].set(v, t * D);
      for (let h = 0; h < NH; h++) {
        const a = new Float32Array(t + 1); let mx = -1e9;
        for (let j = 0; j <= t; j++) { let e = 0; for (let i = 0; i < HD; i++) e += q[h * HD + i] * s.K[l][j * D + h * HD + i]; a[j] = e / Math.sqrt(HD); if (a[j] > mx) mx = a[j]; }
        let sm = 0; for (let j = 0; j <= t; j++) sm += a[j] = Math.exp(a[j] - mx);
        for (let j = 0; j <= t; j++) { a[j] /= sm; for (let i = 0; i < HD; i++) out[h * HD + i] += a[j] * s.V[l][j * D + h * HD + i]; }
      }
      const o = this.mul(p[`${l}.o`], out, D); for (let i = 0; i < D; i++) x[i] += o[i];
      const m = this.mul(p[`${l}.up`], this.norm(x, p[`${l}.n2`]), FF); for (let i = 0; i < FF; i++) if (m[i] < 0) m[i] = 0;
      const e = this.mul(p[`${l}.dn`], m, D); for (let i = 0; i < D; i++) x[i] += e[i];
    }
    s.n++;
    return this.mul(p.e, this.norm(x, p.n), this.vocab.length);
  }

  /** 分數變成機會；T 是溫度 */
  soft(z: Float32Array, T = 1) { let m = -1e9; for (const v of z) if (v > m) m = v; const y = z.map((v) => Math.exp((v - m) / Math.max(T, 0.02))); let s = 0; for (const v of y) s += v; return y.map((v) => v / s); }
  get maxLen() { return MAXT - 2; }
}
