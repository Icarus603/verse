declare module '*.bin' { const path: string; export default path; }
declare module 'opencc-js/cn2t' { export function Converter(o: { from: string; to: string }): (s: string) => string; }
declare module 'opencc-js/t2cn' { export function Converter(o: { from: string; to: string }): (s: string) => string; }
