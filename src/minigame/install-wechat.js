// 微信包的 adapter.js 入口：在 Phaser 之前建好私有宿主对象，游戏分块通过它拿到 window/document 等。
import { createWechatHost } from './wechat-adapter.js';
export const host = createWechatHost(wx);
