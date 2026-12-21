import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/World.js';
import { buildStageLevel } from '../src/data/levels.js';
import { crossedAllies } from '../src/game/OrderGesture.js';
import { MapPainter } from '../src/game/MapPainter.js';

test('快速拖线按手指经过的顺序合兵，忽略敌城、重复城和擦过的兵力牌', () => {
  const cities=[[0,0],[90,0],[30,0],[45,16],[60,1],[80,3]].map(([x,y],id)=>({
    id,x,y,owner:id===4?'wei':'zhao',
  }));
  const sweep=(from,to,selected)=>crossedAllies(cities,'zhao',from,0,to,0,selected,()=>10);
  assert.deepEqual(sweep(0,108,[0]),[2,5,1]);
  assert.deepEqual(sweep(108,0,[1,5]),[2,0]);
  assert.deepEqual(sweep(0,0,[]),[]);
  assert.deepEqual(sweep(0,24,[0]),[2]);
});

test('第一关按示范快速划线，晋阳、邯郸和柏人都能参加合攻', () => {
  const w=new World(buildStageLevel('stage1'));
  const [start,capital,third,end]=w.level.hints[1].path.map(id=>w.city(id));
  w.capture(third,w.player,10);
  const allied=crossedAllies(w.cities,w.player,capital.x,capital.y,550,680,[start.id,capital.id],()=>38);
  assert.deepEqual(allied,[third.id]);
  const paths=w.orderPaths(w.player,start.id);
  assert.deepEqual(paths.get(end.id),[start.id,capital.id,third.id,end.id]);
  assert.equal(paths.has(w.city('lingshou').id),false);
  end.protectedUntil=12;
  assert.equal(w.orderPaths(w.player,start.id).has(end.id),false);
});

test('四关的批量路线与实际出兵一致，包含陆路、海路与易主后的阵营变化', () => {
  for (const level of ['stage1','stage2','stage3','stage4']) {
    const w=new World(buildStageLevel(level,'zhao'));
    for(const expansion of [false,true]) {
      if(expansion) for(const c of w.cities) if(c.id%3!==0) c.owner=w.player;
      for (const src of w.cities) {
        const paths=w.orderPaths(w.player,src.id);
        for (const dst of w.cities) {
          assert.deepEqual(paths.get(dst.id)??null,w.canOrder(w.player,src.id,dst.id));
        }
      }
    }
  }
});

test('屏外变化立即更新路径版本，夺回原地无需重绘，进入视野前合并刷新',()=>{
  const painter=Object.create(MapPainter.prototype);
  let uploads=0;
  Object.assign(painter,{
    scale:2, revision:0, pending:[], paintedOwners:['wei','wei'],
    bounds:[{left:600,right:680,top:50,bottom:80},{left:602,right:660,top:160,bottom:190}],
    world:{cities:[{id:0,owner:'zhao'},{id:1,owner:'wei'}]},
    paint(){uploads++;this.pending.length=0;},
  });
  const cam={scrollX:0,scrollY:0,width:720,height:1000,zoom:1};
  painter.territoriesChanged();
  assert.equal(painter.revision,1);
  painter.flushVisible(cam);
  assert.equal(uploads,0);
  painter.world.cities[0].owner='wei';
  painter.territoriesChanged();
  assert.equal(painter.pending.length,0);
  for(const c of painter.world.cities)c.owner='zhao';
  painter.territoriesChanged();
  painter.flushVisible(cam);
  assert.equal(uploads,0);
  cam.scrollX=455;
  painter.flushVisible(cam);
  painter.flushVisible(cam);
  assert.equal(uploads,1);
});
