// 首页入口图标共用深色轮廓，读图尺寸约 36 px。
export function menuIcon(scene, kind) {
  const g=scene.add.graphics();
  const ink=0x273d43, gold=0xffc356, light=0xffe6a0, red=0xc45435, jade=0x228379;
  function polygon(points,fill,edge=ink,thickness=3.5) {
    const path=points.map(([x,y])=>({x,y}));
    g.fillStyle(fill).fillPoints(path,true);
    if(edge) g.lineStyle(thickness,edge).strokePoints(path,true,true);
  }
  function rect(x,y,w,h,r,fill) {
    g.fillStyle(fill).fillRoundedRect(x,y,w,h,r);
    g.lineStyle(3.5,ink).strokeRoundedRect(x,y,w,h,r);
  }
  if(kind==='gear') {
    for(let i=0;i<8;i++){
      const dx=Math.cos(i*Math.PI/4),dy=Math.sin(i*Math.PI/4);
      g.lineStyle(8,0xfff8e6).lineBetween(dx*11,dy*11,dx*18,dy*18);
    }
    g.fillStyle(0xfff8e6).fillCircle(0,0,14).fillStyle(0x19424e).fillCircle(0,0,7);
    return g;
  }
  g.fillStyle(0x654317,.14).fillEllipse(0,28,69,11);
  if(kind==='map') {
    polygon([[-32,-21],[-11,-28],[11,-20],[32,-28],[32,19],[11,27],[-11,20],[-32,28]],light);
    polygon([[-11,-26],[11,-18],[11,25],[-11,18]],0xeaba6b,null);
    polygon([[-30,12],[-12,-5],[1,4],[10,1],[30,-8],[30,17],[11,25],[-11,18],[-30,25]],0x78c7a0,null);
    for(const [x,y] of [[-22,14],[-16,8],[-9,9],[-2,12],[4,11],[10,6],[15,-1]]) g.fillStyle(ink).fillCircle(x,y,2.5);
    g.fillStyle(red).fillCircle(15,-13,10).fillTriangle(6,-10,24,-10,15,2);
    g.fillStyle(0xfff4d6).fillCircle(15,-13,4);
  } else if(kind==='city') {
    g.lineStyle(4,ink).lineBetween(-6,-8,-6,-35);
    polygon([[-5,-34],[18,-34],[13,-27],[18,-21],[-5,-21]],red);
    rect(-23,-7,46,22,3,red);
    for(const x of [-14,0,14])g.fillStyle(light).fillRect(x-3,-5,6,12);
    polygon([[-32,-3],[-21,-6],[-12,-14],[12,-14],[21,-6],[32,-3],[25,2],[-25,2]],jade);
    polygon([[-30,7],[-20,7],[-20,12],[-10,12],[-10,7],[10,7],[10,12],[20,12],[20,7],[30,7],[34,28],[-34,28]],gold);
    g.fillStyle(ink).fillCircle(0,23,8).fillRect(-8,22,16,7);
  } else {
    rect(-32,-18,64,44,8,red);
    rect(-34,-24,68,29,9,gold);
    g.fillStyle(red).fillRoundedRect(-19,-21,38,21,3);
    g.fillStyle(gold).fillRect(-26,7,6,16).fillRect(20,7,6,16);
    g.fillStyle(light).fillRoundedRect(-29,-19,58,4,2);
    rect(-10,-5,20,20,5,gold);
    g.fillStyle(ink).fillCircle(0,3,4).fillRect(-2,4,4,6);
    polygon([[25,-35],[29,-26],[38,-23],[29,-19],[25,-10],[21,-19],[12,-23],[21,-26]],0xfff9bb,0xbd7d24,2);
  }
  return g;
}
