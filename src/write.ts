// 接著開頭寫下去：讀進來的字先換成模型認得的，再一個字一個字地抽
import { toHant } from './hans';
import { Poet } from './poet';

export type Step = { char: string; top: [string, number][] };
const HALF: Record<string, string> = { ',': '，', '.': '。', '!': '！', '?': '？', ';': '；' };

/** 整理開頭：簡體整句換成繁體，半形標點換成全形，挑出模型不認得的字 */
export function prepare(p: Poet, raw: string) {
  const src = [...raw.replace(/\s/g, '')].map((c) => HALF[c] ?? c), conv = [...toHant(src.join(''))], same = conv.length === src.length;
  const got = src.map((c, i) => (same && p.ix.has(conv[i]) ? conv[i] : p.ix.has(c) ? c : ''));
  return { head: got.join(''), unknown: src.filter((_, i) => !got[i]).join('') };
}

/** 每次交出一個字，連同它當時想到的六個字；讀到結尾的記號，或者寫滿一首律詩的八句，就停 */
export function* compose(p: Poet, head: string, T: number): Generator<Step> {
  const s = p.fresh(); let z = p.step(s, 0), marks = [...head].filter((c) => '，。！？；'.includes(c)).length;
  for (const c of [...head].slice(0, p.maxLen)) z = p.step(s, p.ix.get(c)!);
  for (let n = head.length; n < p.maxLen; n++) {
    const q = p.soft(z, T), one = p.soft(z); let j = 0;
    if (n === 0) q[0] = 0;
    if (T < 0.03) j = q.indexOf(Math.max(...q));
    else { let u = Math.random() * q.reduce((a, v) => a + v, 0); for (; j < q.length - 1 && (u -= q[j]) > 0; j++); }
    if (j === 0) return;
    const ids = [...one.keys()].sort((a, b) => one[b] - one[a]).slice(0, 6); if (!ids.includes(j)) ids[5] = j;
    yield { char: p.vocab[j], top: ids.map((i) => [p.vocab[i] || '完', one[i]]) };
    if ('，。！？；'.includes(p.vocab[j]) && ++marks >= 8 && p.vocab[j] !== '，') return;
    z = p.step(s, j);
  }
}
