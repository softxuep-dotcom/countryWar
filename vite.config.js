export default {
  base: './',
  server: { port: 8090, strictPort: true },
  // 网页版打到 dist/web，微信小游戏包在 dist/wechat（npm run build:wechat），互不清空
  build: { outDir: 'dist/web', chunkSizeWarningLimit: 2000 },
};
