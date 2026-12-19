import { FONT } from '../config.js';
import { clock } from '../challenge.js';
import { kingdom, stageById } from '../data/levels.js';
import { tint } from './lobbyArt.js';
import { mascot } from './mascots.js';

const ink = '#153743';
const paper = '#fff7e6';
const jade = '#107965';
const gold = '#ffc353';
const cinnabar = '#bd4638';

// Keep the exported postcard 5:4 and opaque for both PNG downloads and WeChat JPEGs.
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
  const texture = key => scene.textures.get(key).getSourceImage();
  const word = (label, x, y, size, max, fill = ink) => {
    c.font = 'bold ' + size + 'px "Arial Rounded MT Bold", Arial, ' + FONT;
    c.fillStyle = fill;
    c.fillText(label, x, y, max);
  };
  const line = (x, y, x2, y2, color, width = 2) => {
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(x2,y2);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };

  // The illustrated valley meets the paper along a bank of clouds.
  const bg = texture('royal-landscape');
  c.drawImage(bg, 0, bg.height*.20, bg.width, bg.width*.66, 0, 0, 800, 528);
  c.beginPath();
  c.moveTo(0,0);
  c.lineTo(478,0);
  c.bezierCurveTo(513,45,480,102,443,109);
  c.bezierCurveTo(481,146,460,206,423,218);
  c.bezierCurveTo(467,267,442,331,412,349);
  c.bezierCurveTo(452,364,465,409,445,447);
  c.bezierCurveTo(484,442,526,480,511,528);
  c.lineTo(0,528);
  c.closePath();
  c.fillStyle = paper;
  c.fill();
  c.drawImage(texture('lobby-crest'), 521, 17, 213, 108);

  // A small red campaign seal and a dry brush underline mark the winning side.
  c.save();
  c.translate(74,69);
  c.rotate(-.08);
  c.fillStyle = cinnabar;
  c.fillRect(-26,-26,52,52);
  c.strokeStyle = cinnabar;
  c.lineWidth = 3;
  c.strokeRect(-30,-30,60,60);
  word('捷', 0, 1, 40, 48, paper);
  c.restore();
  word('第 ' + stage.num + ' 关', 180, 71, 30, 110, jade);
  line(251,58,251,84,'#d4c6a9');
  word(stage.name, 342, 71, 34, 152);
  c.beginPath();
  c.moveTo(43,182);
  c.quadraticCurveTo(218,159,394,178);
  c.lineTo(357,181);
  c.lineTo(386,188);
  c.quadraticCurveTo(210,179,48,199);
  c.closePath();
  c.fillStyle = gold;
  c.fill();
  word(state.name + (unify ? '王一统天下' : '国大捷'), 223, 157, 69, 359);

  word('通 关 用 时', 220, 254, 28, 204, jade);
  word(clock(seconds), 220, 339, 110, 344, jade);
  line(53,410,390,410,'#dfd4b8');
  line(220,441,220,484,'#dfd4b8');
  for (const [x, label, value] of [[128,'攻占',captured],[312,'失守',lost]]) {
    word(label, x-49, 462, 27, 55);
    word(String(value), x+12, 461, 44, 58);
    word('城', x+59, 462, 27, 28);
  }

  // Use the same equipped skin and faction colour as the battle.
  c.save();
  c.translate(612, 361);
  c.rotate(-.09);
  if (state.id === 'zhao' && (!scene.skin || scene.skin === 'plain')) {
    const tile = scene.textures.getFrame('royal-items', 6);
    c.drawImage(tile.source.image, tile.cutX, tile.cutY, 300, 300, -185, -230, 370, 370);
  } else {
    const color = scene.world?.faction(state.id)?.color ?? tint(state);
    c.drawImage(texture(mascot(scene, color, true, 'happy', scene.skin)), -235, -235, 470, 470);
  }
  c.restore();
  for (const [x,y,r] of [[493,132,13],[758,150,17],[521,480,12],[757,444,15]]) {
    c.beginPath();
    c.moveTo(x,y-r*1.5);
    c.quadraticCurveTo(x+r*.2,y-r*.25,x+r,y);
    c.quadraticCurveTo(x+r*.2,y+r*.25,x,y+r*1.5);
    c.quadraticCurveTo(x-r*.2,y+r*.25,x-r,y);
    c.quadraticCurveTo(x-r*.2,y-r*.25,x,y-r*1.5);
    c.fillStyle = paper;
    c.fill();
  }

  c.fillStyle = ink;
  c.fillRect(0,528,800,112);
  for (const x of [74,726]) {
    c.save();
    c.translate(x,584);
    c.rotate(Math.PI/4);
    c.fillStyle = gold;
    c.fillRect(-7,-7,14,14);
    c.restore();
  }
  word(unify ? '为家乡出战，你能快过我吗？' : '同一关，你能快过我吗？', 400, 585, 43, 595, paper);
  return canvas;
}
