// 微信小游戏模拟器（只用来在浏览器里冒烟测试 dist/wechat，不能代替开发者工具和真机）：
// npm run build:wechat 后 npm run wechat:sim，打开 http://127.0.0.1:8092/
// 页面里放一个假的 wx（画布、存储、触摸、震动、分享、激励视频/插屏广告）和同步 require，
// 然后像微信一样执行 game.js。?w=360&h=640 换屏幕尺寸，?capsule=0 去掉胶囊按钮。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';

const root = resolve(import.meta.dirname, '../../dist/wechat');
const page = resolve(import.meta.dirname, 'index.html');
const port = Number(process.env.PORT || 8092);
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(await readFile(page));
      return;
    }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!path.startsWith(root + sep) || !['.js','.json','.jpg','.png'].includes(extname(path))) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', ({'.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.png':'image/png'})[extname(path)] || 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`WeChat sim: http://127.0.0.1:${port}/  (serving ${root})`));
