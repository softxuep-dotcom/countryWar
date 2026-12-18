// 青玉、鎏金与奶油瓷面的共用绘制，按钮贴图按尺寸缓存。
const edge = 0x583122;
const paints = {
  orange: ['#ffec64', '#ff971d', '#ed3b09', '#ff8911'],
  teal: ['#52efd9', '#02b8a6', '#006a73', '#0bb6a4'],
  jade: ['#b4ff79', '#51df70', '#00845e', '#26c373'],
  muted: ['#ceecf2', '#88aab9', '#526d83', '#819dae'],
  danger: ['#ffafa2', '#ff7366', '#c32836', '#f8524e'],
};

function gradient(c, y, h, colors) {
  const result = c.createLinearGradient(0, y, 0, h + y);
  colors.forEach((color, i) => result.addColorStop(i / (colors.length - 1), color));
  return result;
}

function rounded(c, x, y, w, h, radius, fill) {
  const r = Math.min(radius, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x+r, y);
  c.arcTo(x+w, y, x+w, y+h, r);
  c.arcTo(x+w, y+h, x, y+h, r);
  c.arcTo(x, y+h, x, y, r);
  c.arcTo(x, y, x+w, y, r);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

export function buttonTexture(scene, w, h, variant) {
  const key = ['shell', w, h, variant].join('-');
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, Math.ceil(w), Math.ceil(h + 10));
  const c = texture.getContext();
  const colors = paints[variant] || paints.teal;
  const r = Math.min(h*.49, w*.48, 48);
  const rim = Math.max(4, Math.min(8, Math.round(h * .086)));
  const disabled = variant === 'muted';
  const metallic = disabled ? ['#f5fffb','#bbcfce','#829da2'] : ['#fffbdc','#ffe274','#ffb406','#ffeb7b'];
  rounded(c, 0, 8, w, h+2, r, 'rgba(20,32,53,.23)');
  rounded(c, 0, 2, w, h+5, r, '#382337');
  rounded(c, 2, 3, w-4, h+2, r-2, disabled ? '#779195' : '#ac5313');
  rounded(c, 0, 0, w, h, r, '#673220');
  rounded(c, 2, 1, w-4, h-3, r-2, gradient(c,0,h,metallic));
  rounded(c, rim, rim-1, w-2*rim, h-2*rim+2, r-rim, disabled ? '#485665' : '#713417');
  const b = rim + 2;
  rounded(c,b,b-1,w-2*b,h-2*b+2,r-b,gradient(c,b,h-2*b,colors));
  rounded(c,b+4,b,w-2*b-8,h*.34,r-b,gradient(c,b,h*.34,['rgba(255,255,255,.47)','rgba(255,255,255,0)']));
  c.lineWidth = 3;
  c.strokeStyle = '#fffde8';
  c.lineCap = 'round';
  c.beginPath();
  c.arc(r, r, Math.max(3,r-b-5), Math.PI*1.13, Math.PI*1.41);
  c.stroke();
  c.beginPath();
  c.arc(w-r, h-r, Math.max(3,r-b-5), .08*Math.PI, .29*Math.PI);
  c.strokeStyle = 'rgba(255,248,173,.64)';
  c.stroke();
  texture.refresh();
  return key;
}

export function creamPanel(g,x,y,w,h,r=32) {
  const layer = (d,dy,color,alpha=1) => g.fillStyle(color,alpha).fillRoundedRect(x+d,y+d+dy,w-2*d,h-2*d,Math.max(2,r-d));
  layer(0,12,0x102037,.29);
  layer(0,6,edge);
  layer(3,6,0xba6417);
  layer(0,0,edge);
  layer(3,0,0xfff6a8);
  layer(6,1,0xfcb725);
  layer(10,0,0x944b23);
  layer(12,0,0xfbd88a);
  layer(12,-2,0xfff3d1);
  layer(16,-1,0xfffae6);
  return g;
}

function curl(g,x,y,r) {
  const pts=[];
  for(let i=0;i<=32;i++) {
    const a=i/32*5.8+Math.PI/2;
    const length=r*(1-.85*i/32);
    pts.push({x:x+length*Math.cos(a),y:y+length*Math.sin(a)});
  }
  g.lineStyle(5,0x7b3c22).strokePoints(pts);
  g.lineStyle(3,0xffe584).strokePoints(pts);
}

export function dialogFrame(g, x, top, w, h, tone) {
  creamPanel(g,x,top,w,h,42);
  const bannerWidth = w - 74;
  const bx = x + 37;
  const red = tone === 'red';
  const y = top - 24;
  for (const dx of [bx, bx+bannerWidth]) {
    g.fillStyle(edge).fillCircle(dx,y+48,29);
    g.fillStyle(0xffde64).fillCircle(dx,y+48,26);
    g.fillStyle(red ? 0xd6464a : 0x078b83).fillCircle(dx,y+48,21);
    curl(g,dx,y+48,16);
  }
  const tile = (d,dy,color) => g.fillStyle(color).fillRoundedRect(bx+d,y+d+dy,bannerWidth-d*2,92-d*2,38-d);
  tile(0,5,0x693517);
  tile(0,0,0x8f4d17);
  tile(2,0,0xfffaad);
  tile(6,0,0xffbd18);
  tile(9,0,edge);
  tile(11,0,red ? 0xad3240 : 0x006064);
  tile(13,-1,red ? 0xe8544d : 0x009986);
  g.fillStyle(0xffffff,.16).fillRoundedRect(bx+18,y+13,bannerWidth-36,30,15);
  for (const dx of [bx+39,bx+bannerWidth-39]) {
    g.fillStyle(0xffda49).fillPoints([{x:dx,y:y+34},{x:dx+7,y:y+46},{x:dx,y:y+58},{x:dx-7,y:y+46}],true);
    g.fillStyle(0xfffee4).fillCircle(dx-1,y+43,2.5);
  }
  return g;
}
