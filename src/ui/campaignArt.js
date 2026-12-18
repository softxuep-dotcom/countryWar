// 金边玉扣将关卡路线和列国阵容联系起来。与国球分开绘制，换装时不用重绘底座。
export function medallion(g,x,y,r,color,selected=false) {
  g.fillStyle(0x112844,.33).fillCircle(x,y+9,r+3);
  if(selected) {
    g.lineStyle(7,0xfff7b1).strokeCircle(x,y,r+6);
    g.lineStyle(4,0xffaa0c).strokeCircle(x,y,r+3);
  }
  g.fillStyle(0x432939).fillCircle(x,y+3,r+1);
  g.fillStyle(selected?0xff9d13:0xb97937).fillCircle(x,y+1,r-2);
  g.fillStyle(0xfff1ac).fillCircle(x,y-2,r-3);
  g.fillStyle(0x59393c).fillCircle(x,y,r-8);
  g.fillStyle(0xfff9df).fillCircle(x,y,r-11);
  g.fillStyle(color,selected ? .43 : .22).fillCircle(x,y,r-11);
  g.lineStyle(3,0xffffff,.8).beginPath().arc(x,y,r-5,3.55,4.58).strokePath();
}

export function checkMark(g,x,y,r=18) {
  g.fillStyle(0x123a45).fillCircle(x,y+2,r+2);
  g.fillStyle(0x059767).fillCircle(x,y,r);
  g.lineStyle(2,0xfff9bc).strokeCircle(x,y,r);
  g.lineStyle(4,0xffffff).lineBetween(x-r*.53,y,x-r*.13,y+r*.38)
    .lineBetween(x-r*.15,y+r*.38,x+r*.54,y-r*.41);
}
