// 移动事件会被手机合并。按线段穿过球体的顺序选城，近旁的兵力牌只可作为终点。
export function crossedAllies(cities, owner, fromX, fromY, toX, toY, selected, radius) {
  const dx=toX-fromX, dy=toY-fromY;
  const len2=dx*dx+dy*dy;
  const hits=[];
  if (!len2) return hits;
  for (const c of cities) {
    if (c.owner!==owner || selected.includes(c.id)) continue;
    const u=((c.x-fromX)*dx+(c.y-fromY)*dy)/len2;
    if (u<=0) continue;
    const t=Math.min(1,u);
    const x=fromX+t*dx-c.x, y=fromY+t*dy-c.y;
    const r=radius(c);
    if (x*x+y*y < r*r) hits.push({id:c.id,t});
  }
  return hits.sort((a,b)=>a.t-b.t).map(hit=>hit.id);
}
