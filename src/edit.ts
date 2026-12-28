// 輸入框裡的文字：游標一次走一個字（不是一個位元組），刪掉的一段可以用 Ctrl+Y 貼回來
const seg = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }), words = new Intl.Segmenter('zh-Hant', { granularity: 'word' });

export class Line {
  s = ''; p = 0; private cut = '';
  set(s: string, p = s.length) { this.s = s; this.p = p; }
  insert(t: string) { const c = t.replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f-\x9f]/g, ''); this.set(this.s.slice(0, this.p) + c + this.s.slice(this.p), this.p + c.length); }
  private prev() { let a = 0; for (const g of seg.segment(this.s.slice(0, this.p))) a = g.index; return a; }
  private next() { for (const g of seg.segment(this.s.slice(this.p))) return this.p + g.segment.length; return this.p; }
  private prevWord() { let a = 0; for (const w of words.segment(this.s.slice(0, this.p))) if (w.segment.trim()) a = w.index; return a; }
  private nextWord() { let e = this.p; for (const w of words.segment(this.s.slice(this.p))) { e = this.p + w.index + w.segment.length; if (w.segment.trim()) break; } return e; }
  private drop(a: number, b: number, keep = false) { if (keep && b > a) this.cut = this.s.slice(a, b); this.set(this.s.slice(0, a) + this.s.slice(b), a); }
  left() { this.p = this.prev(); }
  right() { this.p = this.next(); }
  wordLeft() { this.p = this.prevWord(); }
  wordRight() { this.p = this.nextWord(); }
  home() { this.p = 0; }
  end() { this.p = this.s.length; }
  back() { this.drop(this.prev(), this.p); }
  del() { this.drop(this.p, this.next()); }
  backWord() { this.drop(this.prevWord(), this.p, true); }
  killLeft() { this.drop(0, this.p, true); }
  killRight() { this.drop(this.p, this.s.length, true); }
  yank() { this.insert(this.cut); }
}
