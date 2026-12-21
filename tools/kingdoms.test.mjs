import test from 'node:test';
import assert from 'node:assert/strict';
import { KINGDOMS, ALL_KINGDOMS, OTHER_KINGDOMS, buildUnifyLevel } from '../src/data/levels.js';
import { FLAGS, exclusiveFlagOf, owns, skinDef } from '../src/data/cosmetics.js';
import { isKingdomUnlocked, isStageUnlocked, unifiedCount } from '../src/save.js';
import { World } from '../src/game/World.js';
import { ADS } from '../src/config.js';
import { standings } from '../src/ui/standings.js';

test('七雄起步，重复统一不计数，新增国家也能推进下一批解锁',()=>{
  const cleared = new Set(['stage3', 'unify:bad']);
  const opened = () => ALL_KINGDOMS.filter(k=>isKingdomUnlocked(k.id, cleared)).map(k=>k.id);
  assert.deepEqual(opened(), KINGDOMS.map(k=>k.id));
  assert.equal(KINGDOMS.length,7);
  assert.equal(unifiedCount(cleared),0);
  assert.equal(isKingdomUnlocked('bad',cleared),false);
  const steps=[
    ['qin',['song','ba','shu']], ['song',['yue','yiqu','lu']],
    ['yue',['zhongshan','wey','zhou']], ['wey',['zou','teng']],
  ];
  for (const [i,[id,batch]] of steps.entries()) {
    const before = opened();
    assert.ok(before.includes(id));
    cleared.add('unify:'+id);
    cleared.add('unify:'+id);
    assert.equal(unifiedCount(cleared),i+1);
    assert.deepEqual(opened().filter(k=>!before.includes(k)),batch);
  }
  const migrated = new Set(['unify:zhou']);
  assert.ok(isStageUnlocked('stage4',migrated));
  assert.ok(isKingdomUnlocked('zhou',migrated));
  assert.ok(!isKingdomUnlocked('zou',migrated));
});

test('列国各有一面独立的专属旗，统一记录与旧版三国奖励兼容',()=>{
  const ctx={flags:['plain'],skins:['plain'],cleared:new Set(),unified:0};
  assert.equal(new Set(FLAGS.map(f=>f.id)).size,24);
  const patterns=new Set();
  for (const k of ALL_KINGDOMS) {
    const flag=exclusiveFlagOf(k.id);
    assert.equal(flag.id,'k_'+k.id);
    assert.ok(!owns('flag',flag,ctx));
    ctx.cleared.add('unify:'+k.id);
    ctx.unified=unifiedCount(ctx.cleared);
    assert.ok(owns('flag',flag,ctx));
    assert.equal(owns('skin',skinDef('tally'),ctx),ctx.unified>=3);
    patterns.add(flag.pattern);
  }
  assert.equal(patterns.size,18);
});

test('18 国均可独立开局、存读档，选国不改变其他势力，完整发放援兵',()=>{
  const normal=buildUnifyLevel('qin');
  assert.equal(OTHER_KINGDOMS.length,11);
  for (const {id} of ALL_KINGDOMS) {
    const level=buildUnifyLevel(id);
    const w=new World(level);
    assert.equal(w.cities.length,51);
    assert.equal(w.factions.size,18);
    assert.equal(level.factions.length,18);
    assert.equal(level.factions[0].id,id);
    assert.equal(level.factions.filter(f=>!!f.ai).length,17);
    assert.ok(w.cities.filter(c=>w.isCapital(c)).length===18);
    const capital=w.capitalOf(id);
    assert.equal(capital.owner,id);
    assert.ok(w.capOf(capital)-capital.troops>=ADS.startBonus);
    for (const c of level.cities) {
      if(c.owner!==id && c.owner!=='qin') assert.deepEqual(c,normal.cities[w.city(c.id).id]);
    }
    w.update(3);
    const copy=new World(buildUnifyLevel(id));
    assert.ok(copy.restore(JSON.parse(JSON.stringify(w.snapshot()))));
    assert.deepEqual(copy.snapshot(),w.snapshot());
  }
  for(const [legacy,original,cities,states] of [[true,false,34,7],[false,true,36,11]]) {
    const w=new World(buildUnifyLevel('wei',legacy,original));
    assert.equal(w.cities.length,cities);
    assert.equal(w.factions.size,states);
    assert.ok(w.restore(w.snapshot()));
  }
});

test('战局汇总含在途兵和实收金，灭国后移除亡国与野城',()=>{
  const w=new World(buildUnifyLevel('chu'));
  const home=w.capitalOf('chu');
  const before=standings(w);
  assert.equal(before.length,18);
  assert.equal(before[0].f.id,'chu');
  assert.ok(w.send('chu',[home.id,w.city('jiangling').id],10));
  const after=standings(w);
  assert.equal(after[0].troops,before[0].troops);
  const gold=w.faction('chu').gold;
  w.update(1);
  assert.ok(Math.abs(w.faction('chu').gold-gold-after[0].income)<1e-6);
  w.capture(w.capitalOf('yue'),'chu',10);
  const rows=standings(w);
  assert.equal(rows.length,17);
  assert.ok(!rows.some(row=>row.f.id==='yue'));
  assert.ok(w.city('wu').wild);
  assert.equal(w.goldOf(w.city('wu')),0);
  assert.equal(rows.find(row=>row.f.id==='chu').count,before[0].count+1);
});

test('粮仓逐级增收，关隘升级影响估兵和实际防守，失守后均回到一级',()=>{
  const w=new World(buildUnifyLevel('chu'));
  const granary=w.city('jiangling'), gate=w.city('guzhang');
  w.faction('chu').gold=200;
  for (const level of [1,2,3]) {
    if(level>1) {
      assert.ok(w.upgrade('chu',granary.id));
      assert.ok(w.upgrade('chu',gate.id));
    }
    assert.equal(w.goldOf(granary),[0,.8,1,1.2][level]);
    assert.equal(w.defOf(gate),[0,1.6,1.7,1.8][level]);
    const before=w.faction('chu').gold;
    const expected=w.citiesOf('chu').reduce((sum,c)=>sum+w.goldOf(c),0);
    w.update(1);
    assert.ok(Math.abs(w.faction('chu').gold-before-expected)<1e-6);
  }
  gate.troops=10;
  gate.burnUntil=w.time+6;
  assert.equal(w.troopsNeeded('yue',gate,0),19);
  const army=w.send('yue',[w.city('kuaiji').id,gate.id],18);
  army.t=army.edge.len-.1;
  w.update(.01);
  assert.equal(gate.owner,'chu');
  assert.equal(gate.troops,0);
  w.capture(gate,'yue',10);
  w.capture(granary,'yue',10);
  assert.equal(w.defOf(gate),1.6);
  assert.equal(w.goldOf(granary),.8);
});
