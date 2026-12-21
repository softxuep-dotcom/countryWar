import { W, H } from '../config.js';
import { text, button, creamPanel } from './widgets.js';
import { titleRule } from './jade.js';
import { mascot } from './mascots.js';
import { cue } from '../audio.js';

// 只在打开战局时统计一次。兵力包括在途部队，野城和已灭亡国家均不计入。
export function standings(w) {
  const rows = [];
  for (const f of w.factions.values()) {
    if (!f.alive) continue;
    const cities = w.citiesOf(f.id);
    const garrison = cities.reduce((sum,c)=>sum+Math.floor(c.troops),0);
    const marching = w.armies.reduce((sum,a)=>!a.dead && a.owner===f.id ? sum+a.count : sum,0);
    const income = cities.reduce((sum,c)=>sum+w.goldOf(c),0);
    rows.push({ f, capital:w.capitalOf(f.id), count:cities.length, troops:garrison+marching, income });
  }
  return rows.sort((a,b)=>b.count-a.count || b.troops-a.troops);
}

export function showStandings(scene, close) {
  const w=scene.world, rows=standings(w);
  const own=rows.find(r=>r.f.isPlayer);
  const cols=rows.length>8?2:1;
  const stride=cols===2?82:91;
  const height=326+Math.ceil(rows.length/cols)*stride;
  const top=Math.round((scene.hudTop+scene.hudBottom-height)/2);
  const parts=[];
  const add=o=>{parts.push(o);return scene.toHud(o);};
  const caption=(x,y,str,fs,color='#153743',origin=.5)=>add(text(scene,x,top+y,str,{
    fontStyle:'bold',fontSize:fs+'px',color,resolution:2,
  }).setOrigin(origin,.5).setDepth(202));
  const block=add(scene.add.rectangle(W/2,H/2,W*6,H*4,0x061f2c,.7).setDepth(200).setInteractive());
  for (const event of ['pointerdown','pointerup']) block.on(event,(p,x,y,e)=>e.stopPropagation());
  const g=add(scene.add.graphics().setDepth(201));
  creamPanel(g,32,top,656,height,28);
  titleRule(g,360,top+53,100,238);
  caption(360,52,'列国战局',40);
  g.fillStyle(0x153743).fillRoundedRect(56,top+96,608,71,16);
  caption(78,131,'我方  '+own.count+' 城',26,'#fff9e9',0);
  caption(346,131,own.troops+' 兵',26,'#fff9e9');
  caption(642,131,'每秒 +'+Number(own.income.toFixed(2))+' 金',25,'#ffd58a',1);
  caption(360,199,'尚存 '+rows.length+' 国   ·   点选国家定位都城',23,'#48626a');
  const width=cols===2?298:608;
  const controls=[];
  rows.forEach(({f,capital,count,troops},i)=>{
    const x=56+(i%cols)*310, y=227+Math.floor(i/cols)*stride;
    const cy=y+(stride-8)/2;
    const selected=f.isPlayer;
    g.fillStyle(selected?0xd4eddf:0xf2e8d5).fillRoundedRect(x,top+y,width,stride-8,14);
    if (selected) g.lineStyle(3,0x107965).strokeRoundedRect(x,top+y,width,stride-8,14);
    const face=mascot(scene,f.color,true,selected?'happy':'proud',selected?scene.skin:'plain');
    add(scene.add.image(x+38,top+cy+3,face).setScale(.32).setDepth(202));
    const right=x+width-18;
    caption(x+78,cy-(cols===2?15:0),f.name+'国',26,selected?'#09695b':'#153743',0);
    caption(x+(cols===2?78:206),cy+(cols===2?15:0),capital.name,22,'#546963',0);
    caption(right-(cols===2?0:154),cy-(cols===2?15:0),count+' 城',26,'#153743',1);
    caption(right,cy+(cols===2?15:0),troops+' 兵',23,'#48626a',1);
    const zone=add(scene.add.zone(x+width/2,top+cy,width,stride-8).setDepth(203).setInteractive({useHandCursor:true}));
    let held=null;
    zone.on('pointerdown',p=>{held=p.id;}).on('pointerout',()=>{held=null;}).on('pointerup',p=>{
      if (p.wasCanceled || p.id!==held) return;
      cue('select');
      close(capital);
    });
    controls.push({id:f.id,zone});
  });
  const resume=add(button(scene,360,top+height-57,606,79,{
    label:'继续征战',variant:'orange',fontSize:31,onClick:()=>close(),
  }).setDepth(203));
  return { controls,buttons:[resume],destroy(){for(const o of parts.splice(0)) o.destroy();} };
}
