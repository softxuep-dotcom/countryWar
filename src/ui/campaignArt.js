import { kingdom, stageById } from '../data/levels.js';
import { clock } from '../challenge.js';

// 赵国可能出现在第三、第四关，确认覆盖时同时说明关卡和国家。
export function campaignWarning(save) {
  if(!save) return '';
  const seconds=save.snap.time;
  const time=Number.isFinite(seconds) && seconds>0 ? ' '+clock(seconds) : '';
  return '将覆盖「'+stageById(save.stageId).name+' · '+kingdom(save.player).name+'国'+time+'」存档';
}

// 统一用印章标明通关和装备，和代表当前选择的底色分开。
export function checkMark(g,x,y,r=18) {
  g.fillStyle(0x107965).fillCircle(x,y,r);
  g.lineStyle(2,0xfff7e6).strokeCircle(x,y,r);
  g.lineStyle(Math.max(3,r*.23),0xfff7e6).strokePoints([
    {x:x-r*.5,y:y-r*.01}, {x:x-r*.13,y:y+r*.36}, {x:x+r*.5,y:y-r*.36},
  ]);
}

export function lock(g,x,y,inverted=false) {
  const metal=inverted?0xfff7e6:0x688080;
  g.lineStyle(6,metal).beginPath().arc(x,y-7,13,Math.PI,Math.PI*2).strokePath();
  g.fillStyle(metal).fillRoundedRect(x-20,y-9,40,32,7);
  g.fillStyle(inverted?0x107965:0xe2ebe6).fillCircle(x,y+4,4).fillRect(x-2,y+5,4,9);
}

// 远山和日轮只做淡底，给国球头饰与旗面留出清晰的轮廓。
export function mountains(g,x,y,r,tint) {
  g.fillStyle(tint,.2).fillCircle(x,y-r*.12,r*.88);
  const ridge = (alpha,points) => g.fillStyle(0x407e79,alpha).fillPoints(
    points.map(([dx,dy])=>({x:x+dx*r,y:y+dy*r})),true
  );
  ridge(.12,[[-1.23,.52],[-.87,-.26],[-.73,-.12],[-.43,-.49],[.1,.18],[.53,-.34],[.77,-.05],[.89,-.16],[1.22,.52]]);
  ridge(.16,[[-1.15,.62],[-.85,.05],[-.53,.31],[.23,-.04],[.68,.35],[.96,.16],[1.17,.62]]);
}
