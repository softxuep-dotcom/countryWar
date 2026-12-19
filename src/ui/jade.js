// 控件按作用分色。保留原有调用名，场景切换状态时同时更新背景和前景。
export const inks = {
  orange: { top:'#ffd373', base:'#ffbd49', edge:'#d4872e', text:'#482c18', sub:'#744419' },
  teal:   { top:'#fffdf4', base:'#fff8e9', edge:'#cbbd9f', text:'#194451', sub:'#4b676b' },
  jade:   { top:'#168673', base:'#0d705e', edge:'#0b584f', text:'#fffcf1', sub:'#ddfff1' },
  muted:  { top:'#e4e9e2', base:'#dae1dc', edge:'#b3c1bc', text:'#4d656a', sub:'#556c70' },
  danger: { top:'#c85242', base:'#b63d32', edge:'#8f3129', text:'#fffaf0', sub:'#ffe7df' },
  ink:    { top:'#234e58', base:'#163c48', edge:'#12343d', text:'#fff9e9', sub:'#d6ebe5' },
};

export function buttonTexture(scene, w, h, variant) {
  const key = ['shell', w, h, variant].join('-');
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, Math.ceil(w), Math.ceil(h + 10));
  const c = texture.getContext();
  const palette = inks[variant] || inks.teal;
  const r = Math.min(h * .24, w * .24, 25);
  const lift = Math.min(6, Math.round(h * .055));
  const surface = c.createLinearGradient(0, 0, 0, h);
  surface.addColorStop(0, palette.top);
  surface.addColorStop(1, palette.base);
  function face(y, fill) {
    c.beginPath();
    c.moveTo(r, y);
    c.arcTo(w, y, w, y+h, r);
    c.arcTo(w, y+h, 0, y+h, r);
    c.arcTo(0, y+h, 0, y, r);
    c.arcTo(0, y, w, y, r);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  face(lift+3, 'rgba(7,32,41,.14)');
  face(lift, palette.edge);
  face(0, surface);
  c.lineWidth = 3;
  c.strokeStyle = variant === 'teal' ? '#d2c4a8' : 'rgba(66,43,11,.08)';
  c.stroke();
  texture.refresh();
  return key;
}

export function creamPanel(g,x,y,w,h,r=26) {
  g.fillStyle(0x0b2935,.23).fillRoundedRect(x,y+10,w,h,r);
  g.fillStyle(0xddcba4).fillRoundedRect(x,y+4,w,h,r);
  g.fillStyle(0xfff8e9).fillRoundedRect(x,y,w,h,r);
  return g;
}

// 菱纹分隔线。给标题留出实际字宽，避免多字标题压到装饰。
export function titleRule(g,cx,cy,gap,extent,color=0xbe8742) {
  if (extent < gap+22) return;
  for(const side of [-1,1]) {
    const x=cx+gap*side;
    g.fillStyle(color).fillPoints([{x:x-6,y:cy},{x,y:cy-7},{x:x+6,y:cy},{x,y:cy+7}],true);
    g.lineStyle(2,color,.5).lineBetween(x+side*11,cy,cx+side*extent,cy);
  }
}
