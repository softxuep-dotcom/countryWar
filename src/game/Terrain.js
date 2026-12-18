// Use the same sampled river curve for its banks, bridge placement and tree clearance.
function sampleRiver(knots) {
  const line = [knots[0]];
  for (let i = 1; i < knots.length - 1; i++) {
    const [x, y] = line[line.length - 1];
    const [cx, cy] = knots[i];
    const end = knots[i + 1];
    const ex = i === knots.length - 2 ? end[0] : (cx + end[0]) / 2;
    const ey = i === knots.length - 2 ? end[1] : (cy + end[1]) / 2;
    const steps = Math.ceil((Math.hypot(cx - x, cy - y) + Math.hypot(ex - cx, ey - cy)) / 12);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps, s = 1 - t;
      line.push([s*s*x + 2*t*s*cx + t*t*ex, s*s*y + 2*t*s*cy + t*t*ey]);
    }
  }
  return line;
}

export function waterways(level, world) {
  const rivers = (level.land.rivers || []).map(sampleRiver);
  const bridges = [];
  const roads = world.edges.map(edge => {
    const points = Array.from({length: 17}, (_, i) => world.roadPoint(edge, i / 16));
    if (edge.sea) return points;
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i], dx = b.x - a.x, dy = b.y - a.y;
      for (const river of rivers) for (let j = 1; j < river.length; j++) {
        const [rx, ry] = river[j-1], ux = river[j][0] - rx, uy = river[j][1] - ry;
        const det = dx*uy - dy*ux;
        if (Math.abs(det) < .001) continue;
        const t = ((rx-a.x)*uy - (ry-a.y)*ux) / det;
        const s = ((rx-a.x)*dy - (ry-a.y)*dx) / det;
        if (t < 0 || t > 1 || s < 0 || s > 1) continue;
        const x = a.x + dx*t, y = a.y + dy*t;
        if (world.cities.some(c => Math.hypot(x-c.x, y-c.y) < c.radius+36) ||
            bridges.some(p => Math.hypot(x-p.x, y-p.y) < 54)) continue;
        const angle = Math.atan2(dy, dx);
        const length = Math.min(62, 26 + 18*Math.hypot(dx,dy)*Math.hypot(ux,uy)/Math.abs(det));
        bridges.push({x, y, angle, length, edge});
      }
    }
    return points;
  });
  return { rivers, bridges, roads };
}

// Static, reusable bridge across each actual crossing. Local +x follows the road.
export function placeBridges(scene, bridges) {
  const key = 'river-bridge';
  if (bridges.length && !scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 144, 80);
    const c = texture.getContext();
    c.scale(2, 2);
    c.lineJoin = c.lineCap = 'round';
    c.fillStyle = '#24435766';
    c.fillRect(6, 15, 60, 20);
    c.fillStyle = '#733a29';
    c.fillRect(5, 9, 62, 22);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i%2 ? '#e99c4f' : '#f6b764';
      c.fillRect(6+i*7.6, 10, 6.6, 18);
      c.fillStyle = '#ffde92';
      c.fillRect(6+i*7.6, 10, 1.8, 18);
    }
    for (const y of [9, 28]) {
      for (const [dy, width, color] of [[1,6,'#703827'],[0,3,'#bf5d2a'],[-1,1.5,'#ffd17b']]) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath(); c.moveTo(7,y+dy); c.quadraticCurveTo(36,y+dy-5,65,y+dy); c.stroke();
      }
      for (const x of [8, 64]) {
        c.beginPath(); c.arc(x,y,4.6,0,Math.PI*2);
        c.fillStyle = '#f99e41'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#6e3622'; c.stroke();
        c.fillStyle = '#fff5b8'; c.fillRect(x-2,y-2,4,2);
      }
    }
    texture.refresh();
  }
  return bridges.map(({x,y,length,angle}) => scene.toWorld(scene.add.image(x,y,key)
    .setDisplaySize(length*1.15,31).setRotation(angle).setDepth(5.5)));
}

// Combine the existing painted pieces in small groups so they read as groves
// and ranges at phone scale. Each group is a single cached sprite.
export function landscapeStamp(scene, mountain, south, variant, farm) {
  const kind = mountain ? (south ? 'karst' : 'ridge') : farm ? 'farmland' : 'grove';
  const key = 'landmark-' + kind + variant;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key,256,160);
  const c = tex.getContext();
  const place = (frame,x,y,size) => {
    const t = scene.textures.getFrame('royal-items',frame);
    c.drawImage(t.source.image,t.cutX,t.cutY,t.width,t.height,x-size*.5,y-size*.82,size,size);
  };
  const shade = c.createRadialGradient(0,0,0,0,0,122);
  shade.addColorStop(0,'#64652e60'); shade.addColorStop(1,'#9b713100');
  c.save(); c.translate(128,117); c.scale(1,.28); c.fillStyle=shade; c.fillRect(-128,-128,256,256); c.restore();
  if (mountain) {
    c.globalAlpha=.62;
    place(south?2:0,variant ? 167 : 86,101,110);
    c.globalAlpha=.96;
    place(south?2:0,variant ? 108 : 150,127,151);
    place(1,variant ? 194 : 52,128,60);
    place(3,variant ? 158 : 96,135,42);
  } else if (farm) {
    // Golden rice terraces, separated by grass banks, on the lower plains.
    place(1,variant ? 180 : 69,90,95);
    c.save(); c.translate(130,96); c.transform(1,.26,-.72,.48,0,0);
    c.fillStyle='#9d793a'; c.fillRect(-73,-60,146,123);
    c.fillStyle='#b1bd52'; c.fillRect(-73,-66,146,123);
    for (let i=0;i<3;i++) {
      for (let j=0;j<2;j++) {
        const x=-67+i*47, y=-59+j*58;
        c.fillStyle='#b98930'; c.fillRect(x,y,40,51);
        c.fillStyle=(i+j)%2 ? '#efb536' : '#ffd44c'; c.fillRect(x,y-5,40,47);
        c.fillStyle='#fff28a';
        for(let row=0;row<3;row++) c.fillRect(x+3,y-5+row*14,34,5);
      }
    }
    c.restore();
    place(3,variant?51:184,138,60);
  } else {
    place(1,variant ? 82 : 155,108,variant ? 86 : 106);
    place(variant ? 1 : 3,variant ? 152 : 83,129,variant ? 130 : 97);
    place(3,variant ? 67 : 196,135,54);
  }
  tex.refresh();
  return key;
}

export function renderRivers(c, rivers, overview) {
  c.lineJoin = c.lineCap = 'round';
  for (const river of rivers) {
    c.beginPath();
    c.moveTo(...river[0]);
    for (let i=1;i<river.length;i++) c.lineTo(...river[i]);
    const bands = overview ? [[14,'#fff9d7'],[9,'#47c8fa']] :
      [[23,'#bb693441'],[19,'#fff6cf'],[15,'#229cd7'],[11,'#4ad4ef'],[6,'#76e9f8']];
    for (const [width, color] of bands) {
      c.lineWidth = width; c.strokeStyle = color; c.stroke();
    }
    if (overview) continue;
    // Broken glints keep the water distinct from pale roads.
    c.strokeStyle = '#ecffff'; c.lineWidth = 2.4;
    for (let i=2;i<river.length-2;i+=5) {
      c.beginPath(); c.moveTo(...river[i]); c.lineTo(...river[i+1]); c.stroke();
    }
  }
}

// Draw once onto a transparent layer, then reuse when a city changes hands.
export function terrainDetails(painter) {
  const {w,h,scale,isLand,scene} = painter;
  const key = 'terrain-details';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key,w,h);
  const c = tex.getContext();
  c.scale(1/scale,1/scale);
  let seed = 516;
  const random = () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
  c.lineCap = 'round';
  for (let i = 0; i < w*h/690; i++) {
    const x = random()*w*scale, y = random()*h*scale;
    const land = isLand[Math.floor(y/scale)*w+Math.floor(x/scale)];
    c.save();
    c.translate(x,y);
    if (!land) {
      c.strokeStyle='#e8ffff93'; c.lineWidth=3.8;
      c.beginPath(); c.moveTo(-13,2); c.quadraticCurveTo(-5,5,0,0); c.quadraticCurveTo(5,5,13,2); c.stroke();
      c.fillStyle='#dafbff75'; c.fillRect(2,9,10,2.5);
    } else if (random() < .43) {
      c.strokeStyle = '#704b3526'; c.lineWidth=3.4;
      c.beginPath(); c.moveTo(-7,-3); c.lineTo(-3,1); c.moveTo(1,-6); c.lineTo(1,0);
      c.moveTo(8,-3); c.lineTo(6,1); c.stroke();
      c.fillStyle='#fffde45e'; c.fillRect(-4,3,12,2.5);
    } else {
      c.fillStyle = random() < .65 ? '#fffcd746' : '#8a534118';
      for (let j=0;j<3;j++) {
        const r = 2+random()*5;
        c.beginPath(); c.ellipse(random()*23,random()*12,r,r*.53,0,0,Math.PI*2); c.fill();
      }
    }
    c.restore();
  }
  return tex.getSourceImage();
}
