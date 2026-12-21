// 打微信小游戏包：npm run build:wechat → dist/wechat（用微信开发者工具“导入项目”打开这个目录）。
// 做法照搬已上线的 survios2：
// - Vite 打成 cjs，src/platform.js 换成微信版（src/platforms/wechat-entry.js），Phaser 单独拆成 engine.js；
// - 每个代码块外面包一层 (function (globalThis) { const { window, document, ... } = globalThis; ... })(host)，
//   让游戏和 Phaser 用适配层造的 window/document，而不是开发者工具自己的；
// - 适配层（src/minigame/install-wechat.js）用 esbuild 单独打成 adapter.js，game.js 先加载它再加载游戏。
// 检查：单个 js 小于 2,000,000 字节、主包小于 4 MiB、包里不能有 HTML、不能有 \p{...} 正则（真机旧内核会直接报错）。
import { build } from 'vite';
import { build as bundle } from 'esbuild';
import { readFile, writeFile, readdir, stat, mkdir, rm, copyFile } from 'node:fs/promises';
import { resolve, relative, extname } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'dist/wechat');
const project = JSON.parse(await readFile(resolve(root, 'config/wechat.json'), 'utf8'));
const env = (key, fallback) => (process.env[key] ?? fallback ?? '').trim();
const gameName = project.projectname.trim();
const version = project.version.trim();
const appid = env('WECHAT_APP_ID', project.appid);
const rewarded = env('WECHAT_REWARDED_AD_UNIT_ID', project.rewardedAdUnitId);
const interstitial = env('WECHAT_INTERSTITIAL_AD_UNIT_ID', project.interstitialAdUnitId);
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('config/wechat.json 的 version 要写成 x.y.z');
if (appid && !/^wx[\da-f]{16}$/i.test(appid)) throw new Error('AppID 应为 wx 加 16 位十六进制');
for (const id of [rewarded, interstitial]) {
  if (id && !/^adunit-[\da-z]+$/i.test(id)) throw new Error(`广告位 ID 格式不对：${id}`);
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const result = await build({
  configFile: false,
  root,
  base: './',
  logLevel: 'warn',
  resolve: { alias: [{ find: /^(?:\.\.\/|\.\/)*platform\.js$/, replacement: resolve(root, 'src/platforms/wechat-entry.js') }] },
  define: {
    __WECHAT_REWARDED_AD_UNIT_ID__: JSON.stringify(rewarded),
    __WECHAT_INTERSTITIAL_AD_UNIT_ID__: JSON.stringify(interstitial),
  },
  build: {
    outDir: out,
    emptyOutDir: true,
    target: 'es2019',
    copyPublicDir: false,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: resolve(root, 'src/main.js'),
      output: { format: 'cjs', entryFileNames: 'lieguo.js', chunkFileNames: '[name].js', manualChunks: { engine: ['phaser'] } },
    },
  },
});

const hostNames = [
  'window', 'self', 'document', 'navigator', 'location', 'screen', 'performance',
  'Image', 'HTMLImageElement', 'HTMLCanvasElement', 'HTMLElement', 'HTMLVideoElement',
  'CanvasRenderingContext2D', 'WebGLRenderingContext', 'WebGL2RenderingContext',
  'Event', 'CustomEvent', 'XMLHttpRequest', 'localStorage', 'URLSearchParams',
  'requestAnimationFrame', 'cancelAnimationFrame', 'fetch',
];
const chunks = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output).filter((f) => f.type === 'chunk');
for (const chunk of chunks) {
  const path = resolve(out, chunk.fileName);
  const code = await readFile(path, 'utf8');
  await writeFile(path, `(function (globalThis) {\nconst { ${hostNames.join(', ')} } = globalThis;\n${code}\n})(require('./adapter.js').host);\n`);
}
await bundle({
  entryPoints: [resolve(root, 'src/minigame/install-wechat.js')],
  bundle: true, platform: 'neutral', format: 'cjs', target: 'es2019', minify: true,
  outfile: resolve(out, 'adapter.js'), logLevel: 'warning',
});
await writeFile(resolve(out, 'game.js'), "require('./adapter.js');\nrequire('./lieguo.js');\n");
await writeFile(resolve(out, 'game.json'), JSON.stringify({ deviceOrientation: 'portrait', showStatusBar: false }, null, 2));
await writeFile(resolve(out, 'project.config.json'), JSON.stringify({
  appid: appid || 'touristappid',
  projectname: gameName,
  description: `${gameName} 微信小游戏`,
  compileType: 'game',
  miniprogramRoot: './',
  setting: { es6: false, minified: true, urlCheck: true },
}, null, 2));

async function files(dir) {
  const list = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) list.push(...(await files(p)));
    else list.push({ path: p, bytes: (await stat(p)).size });
  }
  return list;
}
const battleAssets = ['atlas-relief.jpg', 'royal-landscape.jpg', 'royal-items.png', 'regalia.png'];
for (const asset of battleAssets) await copyFile(resolve(root, 'public', asset), resolve(out, asset));
const entries = await files(out);
for (const f of entries) {
  const ext = extname(f.path);
  if (!battleAssets.includes(relative(out, f.path)) && !['.js', '.json'].includes(ext)) throw new Error(`包里不该有这个文件：${relative(out, f.path)}`);
  if (ext !== '.js') continue;
  if (f.bytes >= 2_000_000) throw new Error(`${relative(out, f.path)} 有 ${f.bytes} 字节，单个脚本要小于 2,000,000`);
  const code = await readFile(f.path, 'utf8');
  if (/\[pP]\{/.test(code)) throw new Error(`${relative(out, f.path)} 里有 \p{...} 正则，真机可能不支持`);
}
const total = entries.reduce((s, f) => s + f.bytes, 0);
if (total >= 4 * 1024 * 1024) throw new Error('主包超过 4 MiB');

console.log(`微信小游戏 v${version} → ${out}`);
for (const f of entries) console.log(`  ${relative(out, f.path).padEnd(22)} ${(f.bytes / 1000).toFixed(1)} KB`);
console.log(`  合计 ${(total / 1024 / 1024).toFixed(2)} MiB（上限 4 MiB）`);
if (!appid) console.log('还没填 AppID：开发者工具里会是游客模式，填 config/wechat.json 的 appid 后再打包。');
if (!rewarded) console.log('未配置激励视频广告位，隐藏 ① 援军复活、② 开局加兵、⑤ 刀币翻倍、⑥ 府库广告解锁入口。');
if (!interstitial) console.log('未配置插屏广告位，胜利后返回首页时不展示 ④ 插屏。');
