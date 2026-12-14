const ink = 0x171931;
const cream = 0xffefc2;
const gold = 0xffbd35;
const teal = 0x086275;

function shape(g, coords, color, outline = ink, width = 2) {
  const points = coords.map(([x, y]) => ({ x, y }));
  g.fillStyle(color).fillPoints(points, true);
  g.lineStyle(width, outline).strokePoints(points, true, true);
}

export function stickerFace(g, capital, size) {
  g.fillStyle(ink, 0.13).beginPath().arc(0, 0, size, 0.45, 2.7).fillPath();
  for (const side of [-1, 1]) {
    const x = size * side * 0.4;
    g.fillStyle(0xffffff).fillEllipse(x, 0, size * 0.54, size * 0.53);
    g.fillStyle(ink).fillEllipse(x * 0.88, 0, size * 0.26, size * 0.39);
    g.fillStyle(0xffffff).fillCircle(x * 0.88 + 1, -1, 1.3);
    g.lineStyle(3, ink).lineBetween(x * 1.68, -7, x * 0.19, -2);
    g.fillStyle(0xffb599, 0.8).fillEllipse(x * 1.4, 7, 6, 3);
  }
  g.lineStyle(2.4, ink).beginPath().arc(1, 5, 4, 0.2, 2.7).strokePath();
  if (capital) {
    shape(g, [[-15,-21],[-13,-34],[12,-37],[17,-23]], ink, cream, 3);
    shape(g, [[-21,-35],[-15,-41],[16,-44],[22,-39],[15,-35],[-16,-32]], ink, gold);
    g.lineStyle(3, gold).lineBetween(-16,-21,17,-24);
    for (const x of [-17, -11, 12, 18]) {
      g.lineStyle(1.6, gold).lineBetween(x,-35,x,-22);
      g.fillStyle(cream).fillCircle(x,-21,2);
    }
    g.fillStyle(gold).fillCircle(0,-28,4);
    g.fillStyle(0xed5237).fillCircle(0,-28,2);
  } else {
    shape(g, [[-14,-11],[-26,-15],[-22,-8],[-29,-4],[-20,-3],[-12,-8]], cream);
    shape(g, [[-17,-9],[-12,-15],[1,-18],[13,-14],[17,-9],[2,-12]], 0xfff6e2);
  }
}

export function stickerPanel(g, x, y, w, h, fill = teal, radius = 28) {
  g.fillStyle(0x12273b, 0.38).fillRoundedRect(x,y+6,w,h,radius);
  g.fillStyle(0x723d24).fillRoundedRect(x,y,w,h,radius);
  g.fillStyle(cream).fillRoundedRect(x+2,y+2,w-4,h-5,radius-2);
  g.fillStyle(0xd99540).fillRoundedRect(x+7,y+7,w-14,h-15,radius-7);
  g.fillStyle(fill).fillRoundedRect(x+9,y+9,w-18,h-19,radius-9);
  g.fillStyle(0xffffff,0.14).fillRoundedRect(x+15,y+12,w-30,h*0.32,12);
}

export function stickerFrame(scene, g, width, height, bottom) {
  g.fillStyle(0x309d99).fillRect(0,0,width,150).fillRect(0,bottom,width,height-bottom);
  stickerPanel(g, 9, 8, width-18, 126);
  const color = scene.colorOf(scene.world.player);
  g.fillStyle(0xffffff).fillCircle(64,56,37);
  g.fillStyle(color).fillCircle(64,56,33);
  g.lineStyle(4,ink).strokeCircle(64,56,33);
  const face = scene.toHud(scene.add.graphics().setPosition(64,56).setDepth(101));
  stickerFace(face,true,32);
  g.fillStyle(gold).fillCircle(width-61,56,29);
  g.lineStyle(4,ink).strokeCircle(width-61,56,29);
  g.lineStyle(3,cream).strokeCircle(width-61,56,23);
  g.fillStyle(0x804026).fillRect(width-69,48,16,16);
  for (const side of [0,width]) {
    for (const [dx,dy,r] of [[0,96,66],[61,55,54],[112,9,53],[164,2,32]]) {
      const cx = side ? width-dx : dx;
      g.fillStyle(0xe9bf80).fillCircle(cx,height-dy,r);
      g.fillStyle(cream).fillCircle(cx,height-dy+5,r-3);
    }
  }
}

export function stickerAction(btn, action) {
  const { g, label, sub, w, h } = btn;
  const fire = action === 'fire';
  btn.draw = (fill) => {
    g.clear();
    stickerPanel(g,-w/2,-h/2,w,h,fire ? (fill === 0x8b3a1a ? 0xff760e : 0xd54316) : teal,36);
    if (fire) {
      const flame = [[-116,30],[-130,12],[-121,-20],[-113,-9],[-97,-43],[-85,-25],[-86,-14],[-74,-21],[-68,8],[-80,28],[-96,34]];
      shape(g,flame,0xff561a,cream,5);
      shape(g,[[-112,25],[-114,5],[-105,10],[-96,-14],[-83,8],[-87,24],[-99,29]],0xffdc37,0xffb528);
    }
    if (action === 'pause') {
      for (const x of [-19,5]) {
        g.fillStyle(cream).fillRoundedRect(x,-22,14,44,6);
        g.lineStyle(3,ink).strokeRoundedRect(x,-22,14,44,6);
      }
    }
  };
  btn.draw();
  sub.setVisible(false);
  label.setPosition(fire ? 34 : 0,0).setFontSize(fire ? 39 : 42).setColor('#fffaf0').setStroke('#251728',6);
  if (action === 'pause') label.setVisible(false);
}
