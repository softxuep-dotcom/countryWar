import { FONT } from '../config.js';
import { kingdom, stageById } from '../data/levels.js';
import { tint } from './lobbyArt.js';
import { mascot } from './mascots.js';

const ink = '#14223f';
const ivory = '#fffbe2';

// A 5:4 postcard rendered independently of the phone viewport and WebGL back buffer.
export function drawBattleCard(scene, { stageId, player, seconds, captured, lost }) {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 640;
  const c = canvas.getContext('2d');
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high';
  const stage = stageById(stageId);
  const unify = stage.num === 4;
  const state = kingdom(player) || kingdom('zhao');
  const time = Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  const texture = key => scene.textures.get(key).getSourceImage();
  const gradient = (top, bottom, ...colors) => {
    const g = c.createLinearGradient(0, top, 0, bottom);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  };
  const shape = (fill, stroke, width) => {
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  };
  const frame = (x, y, w, h, r, ...style) => {
    c.beginPath();
    c.moveTo(x+r, y);
    c.arcTo(x+w, y, x+w, y+h, r);
    c.arcTo(x+w, y+h, x, y+h, r);
    c.arcTo(x, y+h, x, y, r);
    c.arcTo(x, y, x+w, y, r);
    c.closePath();
    shape(...style);
  };
  const word = (label, x, y, size, max, fill = ivory, outline = 0) => {
    c.font = '900 ' + size + 'px "Arial Rounded MT Bold", Arial, ' + FONT;
    if (outline) {
      c.lineWidth = outline;
      c.strokeStyle = ink;
      c.strokeText(label, x, y+3, max);
      c.strokeText(label, x, y, max);
    }
    c.fillStyle = fill;
    c.fillText(label, x, y, max);
  };

  const bg = texture('royal-landscape');
  c.drawImage(bg, 0, bg.height*.18, bg.width, bg.width*.8, 0, 0, 800, 640);
  c.fillStyle = gradient(425, 640, 'rgba(0,65,65,0)', '#00383d');
  c.fillRect(0, 425, 800, 215);
  c.drawImage(texture('lobby-crest'), 36, 18, 208, 106);
  frame(398, 47, 440, 69, 34, ink, ink, 6);
  frame(398, 42, 440, 69, 34, '#005658', '#ffe388', 5);
  frame(405, 49, 128, 55, 28, '#ffdb71');
  word('第 ' + stage.num + ' 关', 469, 79, 29, 115, '#762d0c');
  word(stage.name, 653, 80, 39, 215);

  // A deep jade field keeps the time legible even at the size of a chat thumbnail.
  frame(330, 207, 430, 264, 55, '#783400', ink, 9);
  frame(330, 198, 430, 264, 55, gradient(198, 455, '#117970', '#003d46'), '#ffd454', 8);
  frame(337, 205, 416, 250, 48, 'transparent', '#fff6bc', 3);
  word(state.name + (unify ? '王一统天下' : '国大捷'), 546, 198, 77, 386,
    gradient(160, 231, '#fffef0', '#ffed6b', '#ffad15'), 15);
  word('通 关 用 时', 545, 271, 26, 180, '#cfffe5');
  word(time, 545, 345, 104, 356, ivory, 8);
  word('攻占 ' + captured + ' 城    ·    失守 ' + lost + ' 城', 545, 421, 29, 359, '#ffdf74');

  c.save();
  c.translate(178, 359);
  c.rotate(-.14);
  if (state.id === 'zhao') {
    // The full-resolution emperor on the original sheet already wears Zhao orange.
    const tile = scene.textures.getFrame('royal-items', 6);
    c.drawImage(tile.source.image, tile.cutX, tile.cutY, 300, 300, -177, -213, 341, 341);
  } else {
    const color = scene.world?.faction(state.id)?.color ?? tint(state);
    c.drawImage(texture(mascot(scene, color, true, 'happy')), -222, -222, 444, 444);
  }
  c.restore();
  for (const [x, y, r] of [[44, 158, 15], [308, 131, 13], [263, 473, 15], [728, 278, 10], [391, 270, 8]]) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, s = i % 2 ? r*.35 : r;
      c.lineTo(x + Math.cos(a)*s, y + Math.sin(a)*s*1.35);
    }
    c.closePath();
    shape('#fff786', '#ffffff', 3);
  }

  // Silk pennant, with the folded tails behind the central band.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(400, 560);
    c.scale(side, 1);
    c.beginPath();
    c.moveTo(305,-28); c.lineTo(375,-28); c.lineTo(354,10);
    c.lineTo(375,48); c.lineTo(305,48); c.closePath();
    shape('#ba2f15', '#ffdc68', 4);
    c.restore();
  }
  frame(78, 521, 644, 88, 20, '#862308', ink, 7);
  frame(78, 514, 644, 87, 20, gradient(514, 600, '#ff8838', '#ed3c15', '#c62c12'), '#ffdf6c', 6);
  word(unify ? '为家乡出战，你能快过我吗？' : '同一关，你能快过我吗？', 406, 559, 43, 590, ivory, 7);
  return canvas;
}
