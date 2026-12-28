import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import type { Palette } from './theme';

// 一朵花，從花苞開到盛放，再合起來
const BLOOM = ['·', '✢', '✤', '✿', '❀'], FRAMES = [...BLOOM, ...BLOOM.slice(1, -1).reverse()];
const WORDS = ['推敲', '沉吟', '斟酌', '落筆', '尋句'];

/** 寫的時候放在輸入框上面：花在開合，一道亮光從左到右掃過那兩個字 */
export function Spinner({ pal, count }: { pal: Palette; count: number }) {
  const [word] = useState(() => WORDS[Math.floor(Math.random() * WORDS.length)] + '⋯⋯'), [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((v) => v + 1), 120); return () => clearInterval(t); }, []);
  const chars = [...word], light = (n % (chars.length + 6)) - 1;
  return (
    <Text wrap="truncate">
      <Text color={pal.accent}>{FRAMES[n % FRAMES.length]} </Text>
      {chars.map((c, i) => <Text key={i} color={Math.abs(i - light) < 1 ? pal.glow : pal.accent}>{c}</Text>)}
      <Text color={pal.muted}> （{count} 字 · Esc 停筆）</Text>
    </Text>
  );
}
