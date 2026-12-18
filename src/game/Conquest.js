// Keep the old paint ONLY inside a captured city's footprint. The new map and
// ownership go live immediately. Two small reusable textures bound uploads.
const SIZE = 192;
const DURATION = 520;

export class Conquest {
  constructor(scene) {
    this.scene=scene;
    this.slots=[];
    this.next=0;
  }

  makeSlot(index) {
    const scene=this.scene, key='conquest-'+index;
    const texture=scene.textures.exists(key) ? scene.textures.get(key) :
      scene.textures.createCanvas(key,SIZE,SIZE);
    const sprite=scene.toWorld(scene.add.image(0,0,key).setOrigin(0).setDepth(.2).setVisible(false));
    return {sprite, texture, ctx:texture.getContext(), distance:new Float32Array(SIZE*SIZE)};
  }

  start(city) {
    const p=this.scene.painter;
    const {left,top,right,bottom}=p.bounds[city.id];
    const w=right-left+1, h=bottom-top+1;
    if(w<1 || h<1) return;
    const idx=this.next++%2;
    const slot=this.slots[idx] ??= this.makeSlot(idx);
    const {ctx,distance,sprite}=slot;
    ctx.drawImage(p.tex.getSourceImage(),left,top,w,h,0,0,SIZE,SIZE);
    const image=ctx.getImageData(0,0,SIZE,SIZE);
    const data=image.data;
    let max=1;
    for(let y=0,i=0;y<SIZE;y++) {
      const py=top+(y+.5)*h/SIZE;
      for(let x=0;x<SIZE;x++,i++) {
        const px=left+(x+.5)*w/SIZE;
        if(p.near[Math.floor(py)*p.w+Math.floor(px)]!==city.id) {
          data[4*i+3]=0;
          distance[i]=-1;
          continue;
        }
        const d=Math.hypot(px*p.scale-city.x,py*p.scale-city.y);
        distance[i]=d;
        max=Math.max(max,d);
      }
    }
    Object.assign(slot,{image,original:data.slice(),max,age:0});
    sprite.setPosition(left*p.scale,top*p.scale).setDisplaySize(w*p.scale,h*p.scale).setVisible(true);
  }

  update(ms,overview) {
    for(const slot of this.slots) {
      const {sprite,ctx,texture,image,distance,original}=slot;
      if(!sprite.visible) continue;
      slot.age+=ms;
      if(overview || slot.age>=DURATION) { sprite.setVisible(false); continue; }
      if(!ms && slot.age) continue;
      const front=(slot.max+32)*(1-(1-slot.age/DURATION)**2);
      const pixels=image.data;
      for(let i=0;i<distance.length;i++) {
        const d=distance[i], offset=i*4;
        if(d<0 || d>front+20) continue;
        if(d<front-26) { pixels[offset+3]=0; continue; }
        const glow=.82*Math.max(0,1-Math.abs(front-d)/20);
        pixels[offset]=original[offset]*(1-glow)+255*glow;
        pixels[offset+1]=original[offset+1]*(1-glow)+241*glow;
        pixels[offset+2]=original[offset+2]*(1-glow)+131*glow;
        pixels[offset+3]=255*Math.min(1,(d-front+26)/28);
      }
      ctx.putImageData(image,0,0);
      texture.refresh();
    }
  }
}
