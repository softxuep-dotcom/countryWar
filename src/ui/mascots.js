import { skinDef } from '../data/cosmetics.js';

/** Cache small, outlined faction variants of the painted sprites.
 * Only recolour the ball. The original ink, cheeks, headwear and eyes stay intact.
 */
const silhouettes = {
  6: [218, 262, 159, 145],
  7: [178, 240, 157, 154],
  8: [190, 258, 160, 143],
};

export function mascot(scene, color, capital, mood, skin = 'plain') {
  const index = skin === 'plain' ? undefined : skinDef(skin).frame;
  const costume = index !== undefined && scene.textures.exists('regalia');
  const frame = costume ? index
    : !capital ? 7 : mood === 'alert' || mood === 'stern' ? 8 : 6;
  const key = (costume ? (capital ? 'king-' : 'troop-') : 'mascot-') + frame + '-' + color;
  if (scene.textures.exists(key)) return key;
  const tile = scene.textures.getFrame(costume ? 'regalia' : 'royal-items',frame);
  const radius = capital ? 67 : 49;
  const dim = 256, mid = dim/2;
  const tex = scene.textures.createCanvas(key,dim,dim);
  const c = tex.getContext();
  if (costume) {
    // 统一下沿，头饰向上展开。行军、兵力牌与点击判定仍用原来的中心。
    const size = capital ? 174 : 121;
    c.drawImage(tile.source.image,tile.cutX,tile.cutY,tile.cutWidth,tile.cutHeight,
      mid-size/2,mid+radius*.87-size,size,size);
  } else {
    const [cx,cy,rx,ry] = silhouettes[frame];
    const dx = radius/rx, dy = radius/ry;
    c.drawImage(tile.source.image,tile.cutX,tile.cutY,300,300,
      mid-cx*dx,mid-cy*dy,418*dx,418*dy);
  }
  const pixels = c.getImageData(0,0,dim,dim);
  const d = pixels.data;
  const rgb = [color>>16, (color>>8)&255, color&255];
  const original = new Uint8Array(dim*dim);
  for(let i=0;i<original.length;i++) {
    const p=i*4;
    if(d[p+3]<40) { d[p+3]=0; continue; }
    original[i]=1;
    const x=i%dim-mid, y=Math.floor(i/dim)-mid;
    if (!costume && (x*x+y*y>radius*radius || (frame===6 && y < -radius*.79))) continue;
    const r=d[p], g=d[p+1], b=d[p+2];
    const tint = costume ? y > -radius*.62 && b>g && b>r+30 && g>r+15
      : frame===7 ? b>g && b>r+18 && b>78
      : frame===6 ? r>g+18 && g>b+11 && r>100
      : b>g+25 && b>r && b>98;
    if(!tint) continue;
    const peak = Math.max(r,g,b);
    const shade = Math.min(1, peak / 244);
    const light = Math.min(.92, Math.max(0, costume ? (r-43)/212 : (Math.min(r,g,b)-23)/232));
    for(let j=0;j<3;j++) d[p+j] = (rgb[j]*(1-light)+255*light)*shade;
  }
  // Two distance sweeps give every silhouette a uniform warm white cut edge.
  const dist = new Uint16Array(dim*dim);
  for(let i=0;i<dist.length;i++){
    dist[i]=original[i]?0:i<dim||i%dim===0?255:
      Math.min(dist[i-1]+3,dist[i-dim]+3,dist[i-dim-1]+4,dist[i-dim+1]+4);
  }
  for(let i=dist.length-dim-2;i>0;i--){
    if(original[i])continue;
    const v=dist[i]=Math.min(dist[i],dist[i+1]+3,dist[i+dim]+3,dist[i+dim+1]+4,dist[i+dim-1]+4);
    if(v>26)continue;
    const p=i*4;
    const col=v<=9?[25,21,48]:[255,254,242];
    d[p]=col[0];d[p+1]=col[1];d[p+2]=col[2];d[p+3]=Math.min(255, (27-v)*78);
  }
  c.putImageData(pixels,0,0);
  tex.refresh();
  return key;
}
