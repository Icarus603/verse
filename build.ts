// 打包成單一執行檔，模型也在裡面：bun build.ts [bun-darwin-arm64 …]。不帶參數就打包給這臺電腦
const targets = process.argv.slice(2);
for (const target of targets.length ? targets : [undefined]) {
  const outfile = target ? `dist/verse-${target.replace('bun-', '')}` : 'dist/verse';
  const r = await Bun.build({
    entrypoints: ['src/cli.tsx'], minify: true,
    compile: { outfile, autoloadDotenv: false, autoloadBunfig: false, ...(target ? { target: target as Bun.Build.CompileTarget } : {}) },
    // Ink 只有在開發模式才用得到的除錯工具，換成空的
    plugins: [{ name: 'no-devtools', setup(b) { b.onResolve({ filter: /^react-devtools-core$/ }, () => ({ path: 'devtools', namespace: 'empty' })); b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'export default {}', loader: 'js' })); } }],
  });
  if (!r.success) { console.error(r.logs); process.exit(1); }
  console.log(outfile);
}
export {};
