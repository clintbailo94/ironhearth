import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let _activeMaxTexSize = 512;
let _activeAnisotropy = 4;

function toTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  let finalCanvas = canvas;
  const maxDim = Math.max(canvas.width, canvas.height);
  if (maxDim > _activeMaxTexSize) {
    const scale = _activeMaxTexSize / maxDim;
    const nw = Math.max(32, Math.round(canvas.width * scale));
    const nh = Math.max(32, Math.round(canvas.height * scale));
    const resized = makeCanvas(nw, nh);
    const rctx = resized.getContext('2d');
    rctx.drawImage(canvas, 0, 0, nw, nh);
    finalCanvas = resized;
  }
  const tex = new THREE.CanvasTexture(finalCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = _activeAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tangent-space Normal Map from a grayscale height canvas using a 3x3 Sobel filter.
 */
export function heightCanvasToNormal(heightCanvas, strength = 2.2, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d', { willReadFrequently: true });
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outC = makeCanvas(w, h);
  const outCtx = outC.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
      const dY = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return toTexture(outC, repeatX, repeatY, false);
}

/**
 * Generates a height canvas from an albedo canvas using luminance (great for ground/wood/fabric).
 */
function albedoToHeightCanvas(albedoCanvas, scale = 0.5) {
  const w = Math.max(128, Math.round(albedoCanvas.width * scale));
  const h = Math.max(128, Math.round(albedoCanvas.height * scale));
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(albedoCanvas, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    d[i] = d[i + 1] = d[i + 2] = lum;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function drawWeatheredHullBase(ctx, w, h, seed) {
  const rnd = seededRand(seed);
  const s = w / 512;

  // Base weathered Soviet polar snow-cruiser red-orange with grime gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#de5228');
  grad.addColorStop(0.45, '#c93e1d');
  grad.addColorStop(0.8, '#a62d14');
  grad.addColorStop(1.0, '#6b2213');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle mottled oxidation patches
  for (let i = 0; i < 65; i++) {
    const gx = rnd() * w;
    const gy = rnd() * h;
    const gr = (24 + rnd() * 75) * s;
    const rg = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    rg.addColorStop(0, rnd() > 0.5 ? 'rgba(92, 32, 14, 0.16)' : 'rgba(255, 165, 110, 0.08)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brushed weather streaks & wind-blasted paint wear
  for (let i = 0; i < 1100; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const lw = (12 + rnd() * 68) * s;
    const lh = (1 + rnd() * 2.2) * s;
    ctx.fillStyle = rnd() > 0.48 ? 'rgba(255,212,170,0.065)' : 'rgba(30,10,5,0.085)';
    ctx.fillRect(x, y, lw, lh);
  }

  // Paint scratches (bare steel flecks + dark undercoat)
  for (let i = 0; i < 200; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const len = (8 + rnd() * 34) * s;
    const ang = (rnd() - 0.5) * 0.5;
    ctx.strokeStyle = 'rgba(28, 12, 8, 0.35)';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(x, y + s);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len + s);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(218, 226, 235, 0.36)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Armour panel seams + bright worn bevel edge highlights
  const stepX = 128 * s;
  const stepY = 128 * s;
  ctx.lineWidth = 3 * s;
  for (let y = 0; y <= h; y += stepY) {
    ctx.strokeStyle = 'rgba(24, 9, 5, 0.72)';
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    // Edge wear highlight along top of each plate
    ctx.strokeStyle = 'rgba(255, 205, 175, 0.24)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(0, y + 2.5 * s); ctx.lineTo(w, y + 2.5 * s); ctx.stroke();
    ctx.lineWidth = 3 * s;
  }
  for (let x = 0; x <= w; x += stepX) {
    ctx.strokeStyle = 'rgba(24, 9, 5, 0.72)';
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 205, 175, 0.18)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(x + 2.5 * s, 0); ctx.lineTo(x + 2.5 * s, h); ctx.stroke();
    ctx.lineWidth = 3 * s;
  }

  // Vertical rust streaks dripping from panel seams & rivets
  for (let i = 0; i < 160; i++) {
    const x = rnd() * w;
    const y = Math.floor(rnd() * (h / stepY)) * stepY + rnd() * 14 * s;
    const dripH = (22 + rnd() * 90) * s;
    const dripW = (2 + rnd() * 6.5) * s;
    const rg = ctx.createLinearGradient(x, y, x, y + dripH);
    rg.addColorStop(0, 'rgba(84, 30, 12, 0.52)');
    rg.addColorStop(0.55, 'rgba(115, 46, 16, 0.26)');
    rg.addColorStop(1, 'rgba(84, 30, 12, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, dripW, dripH);
  }

  // Rivets along panel edges
  for (let py = 0; py < h; py += stepY) {
    for (let px = 0; px < w; px += stepX) {
      for (let k = 16 * s; k < stepX; k += 24 * s) {
        const pts = [
          [px + k, py + 8 * s],
          [px + k, py + stepY - 8 * s],
          [px + 8 * s, py + k],
          [px + stepX - 8 * s, py + k],
        ];
        for (const [rx, ry] of pts) {
          ctx.fillStyle = 'rgba(22, 8, 4, 0.78)';
          ctx.beginPath();
          ctx.arc(rx + 1.2 * s, ry + 1.4 * s, 2.8 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 194, 156, 0.68)';
          ctx.beginPath();
          ctx.arc(rx, ry, 2.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Bottom dirt / slush / frozen grime gradient
  const dirt = ctx.createLinearGradient(0, h * 0.70, 0, h);
  dirt.addColorStop(0, 'rgba(30, 24, 20, 0)');
  dirt.addColorStop(0.55, 'rgba(42, 34, 28, 0.38)');
  dirt.addColorStop(0.85, 'rgba(58, 52, 48, 0.58)');
  dirt.addColorStop(1, 'rgba(185, 208, 228, 0.52)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, h * 0.70, w, h * 0.30);

  // Subtle frost flecks near top and bottom
  for (let i = 0; i < 420; i++) {
    const fx = rnd() * w;
    const fy = rnd() < 0.5 ? rnd() * h * 0.22 : h * 0.78 + rnd() * h * 0.22;
    ctx.fillStyle = `rgba(235, 246, 255, ${0.09 + rnd() * 0.16})`;
    ctx.fillRect(fx, fy, (2 + rnd() * 5) * s, (2 + rnd() * 3) * s);
  }
}

export function createTextureLibrary(quality = 'medium') {
  _activeMaxTexSize = quality === 'low' ? 256 : quality === 'medium' ? 512 : 1024;
  _activeAnisotropy = quality === 'low' ? 1 : quality === 'medium' ? 4 : 8;
  const lib = {};
  const texSize = _activeMaxTexSize;

  // 1a. General weathered polar red/orange hull armour (sized to quality)
  {
    const c = makeCanvas(texSize, texSize);
    const ctx = c.getContext('2d');
    drawWeatheredHullBase(ctx, texSize, texSize, 101);
    lib.hullOuter = toTexture(c, 2, 1);

    // Height & roughness canvases for hull
    const hc = makeCanvas(512, 512);
    const hctx = hc.getContext('2d');
    const rc = makeCanvas(512, 512);
    const rctx = rc.getContext('2d');
    const rnd = seededRand(109);

    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#a2a2a2'; // base ~0.64 roughness
    rctx.fillRect(0, 0, 512, 512);

    // Brushed micro-variation
    for (let i = 0; i < 500; i++) {
      const x = rnd() * 512, y = rnd() * 512, lw = 10 + rnd() * 40;
      hctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      hctx.fillRect(x, y, lw, 1.5);
      // Bare metal scratches are shinier (darker roughness)
      rctx.fillStyle = rnd() > 0.7 ? 'rgba(40,40,40,0.45)' : 'rgba(220,220,220,0.22)';
      rctx.fillRect(x, y, lw, 2);
    }

    // Panel seams (deep in height, rough in roughness)
    hctx.strokeStyle = '#1e1e1e';
    hctx.lineWidth = 4;
    rctx.strokeStyle = '#ececec';
    rctx.lineWidth = 5;
    for (let p = 0; p <= 512; p += 128) {
      hctx.beginPath(); hctx.moveTo(0, p); hctx.lineTo(512, p); hctx.stroke();
      hctx.beginPath(); hctx.moveTo(p, 0); hctx.lineTo(p, 512); hctx.stroke();
      rctx.beginPath(); rctx.moveTo(0, p); rctx.lineTo(512, p); rctx.stroke();
      rctx.beginPath(); rctx.moveTo(p, 0); rctx.lineTo(p, 512); rctx.stroke();
    }

    // Raised rivets
    hctx.fillStyle = '#efefef';
    rctx.fillStyle = '#606060';
    for (let py = 0; py < 512; py += 128) {
      for (let px = 0; px < 512; px += 128) {
        for (let k = 16; k < 128; k += 24) {
          for (const [rx, ry] of [[px + k, py + 8], [px + k, py + 120], [px + 8, py + k], [px + 120, py + k]]) {
            hctx.beginPath(); hctx.arc(rx, ry, 2.8, 0, Math.PI * 2); hctx.fill();
            rctx.beginPath(); rctx.arc(rx, ry, 2.8, 0, Math.PI * 2); rctx.fill();
          }
        }
      }
    }

    // Bottom grime is rougher
    const rg = rctx.createLinearGradient(0, 360, 0, 512);
    rg.addColorStop(0, 'rgba(240,240,240,0)');
    rg.addColorStop(1, 'rgba(245,245,245,0.85)');
    rctx.fillStyle = rg;
    rctx.fillRect(0, 360, 512, 152);

    lib.hullBump = toTexture(hc, 2, 1, false);
    lib.hullNormal = heightCanvasToNormal(hc, 2.8, 2, 1);
    lib.hullRough = toTexture(rc, 2, 1, false);
  }

  // 1b. Side hull signage texture: white/black trim stripes + stencilled "IRONHEARTH" & "04" (1024x512)
  {
    const c = makeCanvas(1024, 512);
    const ctx = c.getContext('2d');
    drawWeatheredHullBase(ctx, 1024, 512, 137);

    // Bold horizontal polar expedition trim stripes
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 212, 1024, 14);
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(0, 226, 1024, 34);
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 260, 1024, 14);

    // Weathering chips over the stripes
    const rnd = seededRand(155);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(180, 56, 24, 0.28)' : 'rgba(25, 28, 32, 0.25)';
      ctx.fillRect(rnd() * 1024, 210 + rnd() * 66, 3 + rnd() * 18, 2 + rnd() * 4);
    }

    ctx.save();
    ctx.fillStyle = 'rgba(244, 247, 250, 0.92)';
    ctx.strokeStyle = 'rgba(20, 24, 30, 0.72)';
    ctx.lineWidth = 4;
    ctx.font = '900 72px "Arial Black", Impact, sans-serif';
    ctx.strokeText('IRONHEARTH', 92, 180);
    ctx.fillText('IRONHEARTH', 92, 180);

    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = 'rgba(235, 242, 248, 0.88)';
    ctx.fillText('POLAR CRUISER  •  REACTOR CLASS  •  NO STEP', 98, 312);

    // Stencilled hull number "04"
    ctx.font = '900 124px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = 'rgba(245, 248, 252, 0.92)';
    ctx.strokeStyle = 'rgba(18, 22, 28, 0.74)';
    ctx.lineWidth = 5;
    ctx.strokeText('04', 760, 194);
    ctx.fillText('04', 760, 194);

    // Hazard chevron badge near rear
    ctx.fillStyle = '#eab308';
    ctx.fillRect(764, 294, 152, 26);
    ctx.fillStyle = '#181c22';
    for (let x = 764; x < 916; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 294);
      ctx.lineTo(x + 12, 294);
      ctx.lineTo(x + 2, 320);
      ctx.lineTo(x - 10, 320);
      ctx.closePath();
      ctx.fill();
    }
    // Small warning stencil badge
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(98, 340, 220, 44);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('CAUTION: EXHAUST HEAT', 112, 367);
    ctx.restore();

    lib.hullSideSign = toTexture(c, 1, 1);
    lib.hullSideSign.wrapS = THREE.ClampToEdgeWrapping;
    lib.hullSideSign.wrapT = THREE.ClampToEdgeWrapping;
  }

  // 2. Warm industrial interior steel wall with bolted panels (1024x1024 + normal + rough)
  {
    const c = makeCanvas(1024, 1024);
    const ctx = c.getContext('2d');
    const rnd = seededRand(202);
    const g = ctx.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, '#5a6675');
    g.addColorStop(0.55, '#495564');
    g.addColorStop(1, '#343e4c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 1024);

    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(rnd() * 1024, rnd() * 1024, 24 + rnd() * 72, 2.5);
    }

    // Panel seams & rivets
    ctx.strokeStyle = 'rgba(18,24,32,0.62)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 1024; i += 256) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(i + 3, 0); ctx.lineTo(i + 3, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i + 3); ctx.lineTo(1024, i + 3); ctx.stroke();
      ctx.strokeStyle = 'rgba(18,24,32,0.62)';
      ctx.lineWidth = 4;
    }

    // Corner bolts per panel
    for (let py = 0; py < 1024; py += 256) {
      for (let px = 0; px < 1024; px += 256) {
        for (const [bx, by] of [[px + 18, py + 18], [px + 238, py + 18], [px + 18, py + 238], [px + 238, py + 238]]) {
          ctx.fillStyle = 'rgba(15,20,28,0.7)';
          ctx.beginPath(); ctx.arc(bx + 1.5, by + 1.5, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(165,180,198,0.75)';
          ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Warm ochre hazard stripe along bottom edge
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 980, 1024, 44);
    ctx.fillStyle = '#1f2937';
    for (let x = -40; x < 1080; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 980);
      ctx.lineTo(x + 28, 980);
      ctx.lineTo(x + 4, 1024);
      ctx.lineTo(x - 24, 1024);
      ctx.closePath();
      ctx.fill();
    }

    lib.interiorWall = toTexture(c, 2, 1);
    const wallH = albedoToHeightCanvas(c, 0.5);
    lib.interiorWallNormal = heightCanvasToNormal(wallH, 2.0, 2, 1);
  }

  // 3. Treadplate steel floor (512x512 + normal + roughness)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(512, 512);
    const hctx = hc.getContext('2d');
    const rc = makeCanvas(512, 512);
    const rctx = rc.getContext('2d');
    const rnd = seededRand(250);

    ctx.fillStyle = '#36404c';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#606060';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#c8c8c8';
    rctx.fillRect(0, 0, 512, 512);

    // Subtle oil & boot scuffs
    for (let i = 0; i < 120; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 10 + rnd() * 35;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(20,24,28,0.14)' : 'rgba(130,148,168,0.08)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    for (let y = 16; y < 512; y += 48) {
      for (let x = 16; x < 512; x += 48) {
        const rot = ((x + y) % 96 === 0) ? Math.PI / 4 : -Math.PI / 4;
        for (const [targetCtx, fill] of [[ctx, '#5c6b7e'], [hctx, '#e8e8e8'], [rctx, '#6e6e6e']]) {
          targetCtx.save();
          targetCtx.translate(x, y);
          targetCtx.rotate(rot);
          targetCtx.fillStyle = fill;
          targetCtx.fillRect(-11, -3, 22, 6);
          targetCtx.restore();
        }
      }
    }
    lib.metalFloor = toTexture(c, 4, 8);
    lib.metalFloorNormal = heightCanvasToNormal(hc, 2.8, 4, 8);
    lib.metalFloorRough = toTexture(rc, 4, 8, false);
  }

  // 4. Warm wood paneling (512x512 + normal + roughness)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(512, 512);
    const hctx = hc.getContext('2d');
    const rnd = seededRand(303);

    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 64) {
      const r = 126 + Math.floor(rnd() * 30);
      const g = 84 + Math.floor(rnd() * 20);
      const b = 52 + Math.floor(rnd() * 14);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, y, 512, 60);

      // Plank groove
      ctx.fillStyle = 'rgba(38,18,6,0.58)';
      ctx.fillRect(0, y + 60, 512, 4);
      hctx.fillStyle = '#242424';
      hctx.fillRect(0, y + 60, 512, 4);

      // Wood grain fibers
      for (let gr = 0; gr < 34; gr++) {
        const gy = y + rnd() * 58;
        const gh = 1 + rnd() * 2.5;
        ctx.fillStyle = rnd() > 0.4 ? 'rgba(48,24,8,0.14)' : 'rgba(210,165,115,0.08)';
        ctx.fillRect(0, gy, 512, gh);
        hctx.fillStyle = rnd() > 0.5 ? '#a2a2a2' : '#7a7a7a';
        hctx.fillRect(0, gy, 512, gh);
      }
      // Occasional wood knot
      if (rnd() > 0.45) {
        const kx = 40 + rnd() * 432, ky = y + 16 + rnd() * 28;
        ctx.fillStyle = 'rgba(48, 22, 8, 0.42)';
        ctx.beginPath(); ctx.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        hctx.fillStyle = '#555555';
        hctx.beginPath(); hctx.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2); hctx.fill();
      }
    }
    lib.wood = toTexture(c, 2, 2);
    lib.woodNormal = heightCanvasToNormal(hc, 2.2, 2, 2);
  }

  // 5. Cozy tartan/plaid blanket fabric (512x512 + woven normal)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(512, 512);
    const hctx = hc.getContext('2d');
    ctx.fillStyle = '#9b3526';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.48)';
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i, 0, 36, 512);
      ctx.fillRect(0, i, 512, 36);
    }
    ctx.strokeStyle = 'rgba(254, 240, 199, 0.58)';
    ctx.lineWidth = 5;
    for (let i = 64; i < 512; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    // Fine woven thread texture
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 4) {
      for (let x = 0; x < 512; x += 4) {
        const odd = ((x + y) >> 2) & 1;
        hctx.fillStyle = odd ? '#9e9e9e' : '#646464';
        hctx.fillRect(x, y, 3, 3);
      }
    }
    lib.fabric = toTexture(c, 2, 2);
    lib.fabricNormal = heightCanvasToNormal(hc, 1.4, 2, 2);
  }

  // 5b. Woven bedroom rug
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#8c3b2b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#e7c697';
    ctx.lineWidth = 20;
    ctx.strokeRect(28, 28, 456, 456);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 12;
    ctx.strokeRect(56, 56, 400, 400);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(256, 96); ctx.lineTo(416, 256); ctx.lineTo(256, 416); ctx.lineTo(96, 256);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3e1c0';
    ctx.beginPath();
    ctx.moveTo(256, 164); ctx.lineTo(348, 256); ctx.lineTo(256, 348); ctx.lineTo(164, 256);
    ctx.closePath(); ctx.fill();
    lib.rug = toTexture(c, 1, 1);
  }

  // 5c. Bedroom Posters
  {
    const c = makeCanvas(256, 320);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 300);
    const sky = ctx.createLinearGradient(0, 20, 0, 220);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.5, '#0e7490');
    sky.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sky;
    ctx.fillRect(18, 18, 220, 210);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath(); ctx.arc(128, 125, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(18, 228); ctx.lineTo(82, 138); ctx.lineTo(148, 228); ctx.fill();
    ctx.beginPath(); ctx.moveTo(100, 228); ctx.lineTo(174, 122); ctx.lineTo(238, 228); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('POLAR ROUTE', 44, 265);
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SOUTH SECTOR 04', 52, 292);
    lib.poster1 = toTexture(c, 1, 1);
  }
  {
    const c = makeCanvas(256, 320);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f5efe0';
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 232, 296);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(24, 24, 208, 62);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('IRONHEARTH', 38, 64);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 120, 172, 78);
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(36, 198, 184, 22);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('REACTOR: INFINITE', 42, 258);
    ctx.fillText('CRUISE: 2.5 MPH', 42, 284);
    lib.poster2 = toTexture(c, 1, 1);
  }

  // 5d. Labelled provision tin texture
  {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 28, 256, 72);
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('RATION STEW', 44, 62);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('NET WT 400G • POLAR', 48, 86);
    lib.tinFood = toTexture(c, 1, 1);
  }

  // 6. Tank tread texture
  {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1d20';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = '#32383f';
      ctx.fillRect(8, y + 8, 240, 44);
      ctx.fillStyle = '#505a66';
      ctx.fillRect(20, y + 16, 216, 12);
      ctx.fillStyle = '#111315';
      ctx.fillRect(116, y + 8, 24, 44);
      ctx.fillStyle = 'rgba(215, 232, 248, 0.28)';
      ctx.fillRect(16, y + 44, 92, 6);
      ctx.fillRect(148, y + 44, 92, 6);
    }
    lib.trackTread = toTexture(c, 1, 10);
  }

  // 7. Ceramic shower tiles (512x512 + normal + rough)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(512, 512);
    const hctx = hc.getContext('2d');
    const rc = makeCanvas(512, 512);
    const rctx = rc.getContext('2d');
    ctx.fillStyle = '#a8c6d4';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#d8d8d8';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#3c3c3c'; // glossy ceramic
    rctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = (x + y) % 128 === 0 ? '#b7d4e2' : '#9ec0d0';
        ctx.fillRect(x + 4, y + 4, 56, 56);
      }
    }
    ctx.strokeStyle = '#e2eff5';
    ctx.lineWidth = 4;
    hctx.strokeStyle = '#303030';
    hctx.lineWidth = 5;
    rctx.strokeStyle = '#e0e0e0'; // rough grout
    rctx.lineWidth = 5;
    for (let i = 0; i <= 512; i += 64) {
      for (const tctx of [ctx, hctx, rctx]) {
        tctx.beginPath(); tctx.moveTo(i, 0); tctx.lineTo(i, 512); tctx.stroke();
        tctx.beginPath(); tctx.moveTo(0, i); tctx.lineTo(512, i); tctx.stroke();
      }
    }
    lib.tile = toTexture(c, 2, 2);
    lib.tileNormal = heightCanvasToNormal(hc, 2.4, 2, 2);
    lib.tileRough = toTexture(rc, 2, 2, false);
  }

  // 8. Window crack overlays + Weather frost / raindrop / dirt overlays
  function makeCrackTex(severity) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const rnd = seededRand(severity * 991);
    const cx = 128, cy = 128;
    const branches = severity === 1 ? 6 : 14;
    ctx.strokeStyle = 'rgba(230, 245, 255, 0.85)';
    ctx.lineWidth = severity === 1 ? 1.5 : 2.2;
    for (let b = 0; b < branches; b++) {
      let ang = (b / branches) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      let x = cx, y = cy;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = severity === 1 ? 5 : 9;
      for (let s = 0; s < steps; s++) {
        ang += (rnd() - 0.5) * 0.5;
        x += Math.cos(ang) * (14 + rnd() * 18);
        y += Math.sin(ang) * (14 + rnd() * 18);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (severity >= 2) {
      ctx.strokeStyle = 'rgba(200, 230, 255, 0.6)';
      ctx.lineWidth = 1.2;
      for (let r = 24; r <= 78; r += 24) {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
    }
    return toTexture(c, 1, 1);
  }
  lib.crack1 = makeCrackTex(1);
  lib.crack2 = makeCrackTex(2);

  // 8b. Window frost border texture (icy crystals around edges, clear center)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const g = ctx.createRadialGradient(256, 256, 120, 256, 256, 340);
    g.addColorStop(0, 'rgba(220, 242, 255, 0)');
    g.addColorStop(0.65, 'rgba(215, 240, 255, 0.32)');
    g.addColorStop(1, 'rgba(238, 249, 255, 0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    const rnd = seededRand(812);
    for (let i = 0; i < 650; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = 140 + rnd() * 185;
      const x = 256 + Math.cos(a) * rad;
      const y = 256 + Math.sin(a) * rad;
      ctx.fillStyle = `rgba(240, 250, 255, ${0.18 + rnd() * 0.45})`;
      ctx.fillRect(x, y, 2 + rnd() * 6, 2 + rnd() * 6);
    }
    lib.windowFrost = toTexture(c, 1, 1);
    lib.windowFrost.wrapS = THREE.ClampToEdgeWrapping;
    lib.windowFrost.wrapT = THREE.ClampToEdgeWrapping;
  }

  // 8c. Window raindrops / rivulets running down glass (thin tapered trails + tiny glistening beads, no big blobs)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const rnd = seededRand(833);
    // Fine vertical rivulet trails
    for (let i = 0; i < 190; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const len = 18 + rnd() * 54;
      const drift = (rnd() - 0.5) * 2.5;
      const rg = ctx.createLinearGradient(x, y - len, x, y);
      rg.addColorStop(0, 'rgba(200, 232, 255, 0)');
      rg.addColorStop(0.55, 'rgba(215, 240, 255, 0.24)');
      rg.addColorStop(0.92, 'rgba(240, 250, 255, 0.48)');
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = 0.8 + rnd() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y - len);
      ctx.lineTo(x + drift, y);
      ctx.stroke();
    }
    // Tiny subtle elongated water beads clinging to the glass
    for (let i = 0; i < 140; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const rx = 0.8 + rnd() * 0.9;
      const ry = rx * (1.4 + rnd() * 0.8);
      ctx.fillStyle = `rgba(225, 244, 255, ${0.22 + rnd() * 0.28})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    lib.windowRain = toTexture(c, 1, 1);
  }

  // 9. High-res 1024x1024 Terrain ground textures + shared normal/rock slope layer
  function makeGroundTex(baseColor, accent1, accent2, seed, streaks = false, extraDraw = null) {
    const c = makeCanvas(1024, 1024);
    const ctx = c.getContext('2d');
    const rnd = seededRand(seed);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 1024, 1024);

    // Broad organic tonal patches to break tiling
    for (let i = 0; i < 60; i++) {
      const gx = rnd() * 1024, gy = rnd() * 1024, gr = 45 + rnd() * 140;
      const rg = ctx.createRadialGradient(gx, gy, 4, gx, gy, gr);
      rg.addColorStop(0, rnd() > 0.5 ? accent1 : accent2);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    }

    for (let i = 0; i < 2400; i++) {
      const x = rnd() * 1024;
      const y = rnd() * 1024;
      const w = streaks ? 36 + rnd() * 120 : 8 + rnd() * 34;
      const h = streaks ? 4 + rnd() * 12 : 8 + rnd() * 34;
      ctx.fillStyle = rnd() > 0.5 ? accent1 : accent2;
      ctx.fillRect(x, y, w, h);
    }
    if (extraDraw) extraDraw(ctx, rnd);
    const tex = toTexture(c, 8, 8);
    return { tex, canvas: c };
  }

  const gPolar = makeGroundTex('#dae7f2', 'rgba(255,255,255,0.36)', 'rgba(136,174,210,0.28)', 501, true);
  lib.groundPolar = gPolar.tex;
  lib.groundSnowNormal = heightCanvasToNormal(albedoToHeightCanvas(gPolar.canvas, 0.5), 2.4, 8, 8);

  const gAsh = makeGroundTex('#3b3e42', 'rgba(18,20,23,0.34)', 'rgba(112,115,120,0.24)', 502, false, (ctx, rnd) => {
    ctx.strokeStyle = 'rgba(20,22,25,0.48)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 55; i++) {
      ctx.beginPath();
      let x = rnd() * 1024, y = rnd() * 1024;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rnd() - 0.5) * 76;
        y += (rnd() - 0.5) * 76;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  lib.groundAsh = gAsh.tex;

  const gCity = makeGroundTex('#40454c', 'rgba(24,27,32,0.3)', 'rgba(100,106,114,0.25)', 503, false, (ctx) => {
    ctx.strokeStyle = 'rgba(20,23,28,0.58)';
    ctx.lineWidth = 4;
    for (let p = 0; p <= 1024; p += 256) {
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke();
    }
  });
  lib.groundCity = gCity.tex;

  const gDesert = makeGroundTex('#d8a75c', 'rgba(248,214,148,0.34)', 'rgba(162,106,46,0.28)', 504, true);
  lib.groundDesert = gDesert.tex;
  lib.groundSandNormal = heightCanvasToNormal(albedoToHeightCanvas(gDesert.canvas, 0.5), 2.6, 8, 8);

  lib.groundForest = makeGroundTex('#2e3d29', 'rgba(84,132,58,0.28)', 'rgba(20,28,18,0.34)', 505, false, (ctx, rnd) => {
    for (let i = 0; i < 36; i++) {
      const gx = rnd() * 1024, gy = rnd() * 1024, gr = 20 + rnd() * 44;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      g.addColorStop(0, 'rgba(74, 222, 128, 0.26)');
      g.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    }
  }).tex;

  lib.groundJungle = makeGroundTex('#1f4d28', 'rgba(52,138,58,0.32)', 'rgba(16,42,18,0.35)', 506, false, (ctx, rnd) => {
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rnd() > 0.4 ? 'rgba(34, 197, 94, 0.16)' : 'rgba(92, 68, 38, 0.24)';
      ctx.beginPath();
      ctx.arc(rnd() * 1024, rnd() * 1024, 10 + rnd() * 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }).tex;

  lib.groundFlooded = makeGroundTex('#5c5346', 'rgba(118,108,92,0.3)', 'rgba(42,46,52,0.32)', 507, true).tex;

  lib.groundVolcanic = makeGroundTex('#1b191c', 'rgba(45,40,42,0.35)', 'rgba(12,10,12,0.4)', 508, false, (ctx, rnd) => {
    for (let i = 0; i < 28; i++) {
      let x = rnd() * 1024, y = rnd() * 1024;
      ctx.strokeStyle = 'rgba(255, 72, 16, 0.78)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (rnd() - 0.5) * 110;
        y += (rnd() - 0.5) * 110;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 206, 80, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }).tex;

  lib.groundCanyon = makeGroundTex('#b8522e', 'rgba(218,118,68,0.34)', 'rgba(116,42,24,0.32)', 509, true).tex;
  lib.groundSwamp = makeGroundTex('#2b3622', 'rgba(64,88,36,0.32)', 'rgba(22,28,16,0.36)', 510, false, (ctx, rnd) => {
    for (let i = 0; i < 44; i++) {
      const gx = rnd() * 1024, gy = rnd() * 1024, gr = 24 + rnd() * 48;
      const g = ctx.createRadialGradient(gx, gy, 3, gx, gy, gr);
      g.addColorStop(0, 'rgba(132, 204, 22, 0.28)');
      g.addColorStop(1, 'rgba(132, 204, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    }
  }).tex;

  lib.groundHighway = makeGroundTex('#34383e', 'rgba(56,60,66,0.28)', 'rgba(22,24,28,0.34)', 511, false, (ctx, rnd) => {
    ctx.strokeStyle = 'rgba(14,16,18,0.58)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 50; i++) {
      let x = rnd() * 1024, y = rnd() * 1024;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }).tex;

  lib.groundGrassland = makeGroundTex('#688a3c', 'rgba(148,176,72,0.32)', 'rgba(72,98,38,0.28)', 512, true).tex;

  // Shared detailed rock / slope texture + normal map (for terrain slope blending & cliffs)
  const gRock = makeGroundTex('#525860', 'rgba(32,36,42,0.42)', 'rgba(128,136,144,0.30)', 519, false, (ctx, rnd) => {
    ctx.strokeStyle = 'rgba(18,22,28,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 80; i++) {
      let x = rnd() * 1024, y = rnd() * 1024;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rnd() - 0.5) * 90; y += (rnd() - 0.5) * 45;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  lib.groundRock = gRock.tex;
  lib.groundRockNormal = heightCanvasToNormal(albedoToHeightCanvas(gRock.canvas, 0.5), 3.2, 8, 8);

  // 9b. Solar panel photovoltaic grid texture
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f2547';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#17386b';
    for (let y = 6; y < 256; y += 32) {
      for (let x = 6; x < 256; x += 32) {
        ctx.fillRect(x, y, 26, 26);
      }
    }
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    for (let p = 0; p <= 256; p += 32) {
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    }
    lib.solarPanel = toTexture(c, 1, 1);
  }

  // 9c. Ribbed blast shutter steel texture
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#252c36';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 448; y += 44) {
      ctx.fillStyle = '#364150';
      ctx.fillRect(0, y, 512, 24);
      ctx.fillStyle = '#151b22';
      ctx.fillRect(0, y + 24, 512, 8);
    }
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 452, 512, 60);
    ctx.fillStyle = '#14181f';
    for (let x = -60; x < 572; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 452); ctx.lineTo(x + 32, 452);
      ctx.lineTo(x + 8, 512); ctx.lineTo(x - 24, 512);
      ctx.closePath(); ctx.fill();
    }
    lib.shutterSteel = toTexture(c, 1, 1);
  }

  // 10. Soft snow/rain particle sprite + streak sprite + cloud sprite + contact shadow
  {
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(235,245,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    lib.particle = toTexture(c, 1, 1);
  }

  // 10b. Soft volumetric-looking cloud deck texture
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const rnd = seededRand(909);
    for (let i = 0; i < 48; i++) {
      const cx = 70 + rnd() * 372;
      const cy = 70 + rnd() * 372;
      const r = 42 + rnd() * 92;
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${0.18 + rnd() * 0.22})`);
      g.addColorStop(0.6, 'rgba(235,244,255,0.08)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    lib.cloudTex = toTexture(c, 1, 1);
  }

  // 10c. Soft elliptical contact shadow under tank
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
    g.addColorStop(0, 'rgba(6, 10, 16, 0.84)');
    g.addColorStop(0.58, 'rgba(8, 12, 18, 0.56)');
    g.addColorStop(0.84, 'rgba(8, 12, 18, 0.18)');
    g.addColorStop(1, 'rgba(8, 12, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    lib.contactShadow = toTexture(c, 1, 1);
    lib.contactShadow.wrapS = THREE.ClampToEdgeWrapping;
    lib.contactShadow.wrapT = THREE.ClampToEdgeWrapping;
  }

  // 10d. Dog fur normal & colour micro-detail
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const rnd = seededRand(955);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = rnd() * 256, y = rnd() * 256;
      const len = 4 + rnd() * 10;
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(235,235,235,0.45)' : 'rgba(35,35,35,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 2.5, y + len);
      ctx.stroke();
    }
    lib.furNormal = heightCanvasToNormal(c, 2.2, 3, 3);
  }

  // 11. Warm Woven Carpet (terracotta / rust fibre noise + woven border + normal map)
  {
    const sz = Math.min(512, texSize);
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(sz, sz);
    const hctx = hc.getContext('2d');
    const rnd = seededRand(601);

    // Rich warm rust/terracotta carpet base
    ctx.fillStyle = '#7c3a27';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#7c7c7c';
    hctx.fillRect(0, 0, sz, sz);

    // Subtle woven grid undertone
    const step = Math.max(4, Math.round(sz / 64));
    for (let y = 0; y < sz; y += step) {
      ctx.fillStyle = y % (step * 2) === 0 ? 'rgba(255,215,180,0.055)' : 'rgba(35,12,6,0.07)';
      ctx.fillRect(0, y, sz, Math.max(1, step / 2));
      hctx.fillStyle = y % (step * 2) === 0 ? '#929292' : '#646464';
      hctx.fillRect(0, y, sz, Math.max(1, step / 2));
    }
    for (let x = 0; x < sz; x += step) {
      ctx.fillStyle = x % (step * 2) === 0 ? 'rgba(255,220,190,0.045)' : 'rgba(30,10,5,0.055)';
      ctx.fillRect(x, 0, Math.max(1, step / 2), sz);
    }

    // Fine carpet fibre speckle noise
    const speckles = Math.round((sz * sz) / 22);
    for (let i = 0; i < speckles; i++) {
      const x = rnd() * sz;
      const y = rnd() * sz;
      const r = rnd();
      ctx.fillStyle =
        r < 0.35
          ? 'rgba(176, 98, 66, 0.34)'
          : r < 0.68
          ? 'rgba(92, 36, 22, 0.36)'
          : r < 0.88
          ? 'rgba(205, 138, 96, 0.24)'
          : 'rgba(55, 22, 14, 0.32)';
      ctx.fillRect(x, y, 2, 2);
      hctx.fillStyle = r > 0.5 ? 'rgba(215,215,215,0.35)' : 'rgba(40,40,40,0.35)';
      hctx.fillRect(x, y, 2, 2);
    }

    // Slightly lighter woven border trim around tile edge
    const bw = Math.max(6, Math.round(sz * 0.045));
    ctx.strokeStyle = 'rgba(208, 148, 106, 0.32)';
    ctx.lineWidth = bw;
    ctx.strokeRect(bw * 0.5, bw * 0.5, sz - bw, sz - bw);
    ctx.strokeStyle = 'rgba(65, 25, 16, 0.35)';
    ctx.lineWidth = Math.max(2, bw * 0.25);
    ctx.strokeRect(bw * 1.15, bw * 1.15, sz - bw * 2.3, sz - bw * 2.3);

    lib.carpet = toTexture(c, 2, 4);
    lib.carpetNormal = heightCanvasToNormal(hc, 2.0, 2, 4);
  }

  // 12. Warm Corduroy Sofa Fabric (deep rust-brown ribbed weave + normal map)
  {
    const sz = Math.min(512, texSize);
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(sz, sz);
    const hctx = hc.getContext('2d');
    const rnd = seededRand(612);

    ctx.fillStyle = '#6e2c22';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);

    // Soft corduroy vertical ribs
    const ribW = Math.max(4, Math.round(sz / 48));
    for (let x = 0; x < sz; x += ribW) {
      const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
      grad.addColorStop(0.0, 'rgba(32, 10, 8, 0.38)');
      grad.addColorStop(0.45, 'rgba(178, 86, 62, 0.28)');
      grad.addColorStop(1.0, 'rgba(32, 10, 8, 0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, ribW, sz);

      const hgrad = hctx.createLinearGradient(x, 0, x + ribW, 0);
      hgrad.addColorStop(0.0, '#444444');
      hgrad.addColorStop(0.5, '#d8d8d8');
      hgrad.addColorStop(1.0, '#444444');
      hctx.fillStyle = hgrad;
      hctx.fillRect(x, 0, ribW, sz);
    }

    // Fine plush fibre nap
    const nap = Math.round((sz * sz) / 40);
    for (let i = 0; i < nap; i++) {
      const x = rnd() * sz;
      const y = rnd() * sz;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(230,165,135,0.14)' : 'rgba(25,8,6,0.18)';
      ctx.fillRect(x, y, 2, 1);
    }

    lib.sofaFabric = toTexture(c, 3, 2);
    lib.sofaFabricNormal = heightCanvasToNormal(hc, 2.4, 3, 2);
  }

  // 13. Knitted Cream/Tan Plaid Throw Blanket texture
  {
    const sz = Math.min(512, texSize);
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    const rnd = seededRand(623);

    // Warm cream base
    ctx.fillStyle = '#ede0c8';
    ctx.fillRect(0, 0, sz, sz);

    const cell = Math.max(16, Math.round(sz / 8));
    // Tan & soft rust plaid stripes
    for (let i = 0; i < sz; i += cell) {
      ctx.fillStyle = 'rgba(168, 124, 82, 0.42)';
      ctx.fillRect(i, 0, cell * 0.42, sz);
      ctx.fillRect(0, i, sz, cell * 0.42);

      ctx.fillStyle = 'rgba(128, 52, 34, 0.34)';
      ctx.fillRect(i + cell * 0.58, 0, cell * 0.14, sz);
      ctx.fillRect(0, i + cell * 0.58, sz, cell * 0.14);

      ctx.fillStyle = 'rgba(72, 54, 38, 0.25)';
      ctx.fillRect(i + cell * 0.78, 0, Math.max(2, cell * 0.06), sz);
      ctx.fillRect(0, i + cell * 0.78, sz, Math.max(2, cell * 0.06));
    }

    // Knitted yarn texture lines
    for (let i = 0; i < sz * 8; i++) {
      const x = rnd() * sz;
      const y = rnd() * sz;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,240,0.18)' : 'rgba(70,45,25,0.12)';
      ctx.fillRect(x, y, 3, 1.5);
    }

    lib.plaidThrow = toTexture(c, 2, 2);
  }

  // 14. Quilted Padded Bedroom Wall Insulation Panel (+ normal map)
  {
    const sz = Math.min(512, texSize);
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    const hc = makeCanvas(sz, sz);
    const hctx = hc.getContext('2d');

    ctx.fillStyle = '#c8b498';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, sz, sz);

    // Diamond quilted stitching
    const step = Math.max(32, Math.round(sz / 6));
    ctx.strokeStyle = 'rgba(92, 70, 48, 0.38)';
    ctx.lineWidth = Math.max(2, sz / 160);
    hctx.strokeStyle = '#383838';
    hctx.lineWidth = Math.max(3, sz / 120);

    for (let d = -sz; d <= sz * 2; d += step) {
      ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + sz, sz); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d + sz, 0); ctx.lineTo(d, sz); ctx.stroke();
      hctx.beginPath(); hctx.moveTo(d, 0); hctx.lineTo(d + sz, sz); hctx.stroke();
      hctx.beginPath(); hctx.moveTo(d + sz, 0); hctx.lineTo(d, sz); hctx.stroke();
    }

    // Tufted button indentations at intersections
    for (let y = 0; y <= sz; y += step) {
      for (let x = 0; x <= sz; x += step) {
        ctx.fillStyle = 'rgba(78, 56, 38, 0.55)';
        ctx.beginPath(); ctx.arc(x, y, Math.max(2, sz / 110), 0, Math.PI * 2); ctx.fill();
        hctx.fillStyle = '#181818';
        hctx.beginPath(); hctx.arc(x, y, Math.max(3, sz / 90), 0, Math.PI * 2); hctx.fill();
      }
    }

    lib.quiltedWall = toTexture(c, 2, 1);
    lib.quiltedWallNormal = heightCanvasToNormal(hc, 2.2, 2, 1);
  }

  // 15. Baked AO-style soft dark contact shadow blob decal for under furniture
  {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(8, 6, 5, 0.62)');
    g.addColorStop(0.55, 'rgba(10, 7, 5, 0.34)');
    g.addColorStop(0.85, 'rgba(10, 7, 5, 0.09)');
    g.addColorStop(1.0, 'rgba(10, 7, 5, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    lib.aoBlob = toTexture(c, 1, 1);
    lib.aoBlob.wrapS = THREE.ClampToEdgeWrapping;
    lib.aoBlob.wrapT = THREE.ClampToEdgeWrapping;
  }

  // 16. Cozy Framed Expedition Map artwork
  {
    const c = makeCanvas(256, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#dfd0b4';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#6b4f35';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 184);
    ctx.strokeStyle = 'rgba(107, 79, 53, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 24; x < 240; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, 180); ctx.stroke();
    }
    for (let y = 24; y < 180; y += 28) {
      ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(244, y); ctx.stroke();
    }
    // Mountain contour curves
    ctx.strokeStyle = 'rgba(92, 64, 42, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(80, 78, 46, 26, -0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(178, 118, 42, 32, 0.3, 0, Math.PI * 2);
    ctx.stroke();
    // Red route line with pins
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(32, 152);
    ctx.bezierCurveTo(85, 128, 130, 62, 222, 38);
    ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    for (const [px, py] of [[32, 152], [116, 94], [222, 38]]) {
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#3f2a1d';
    ctx.font = 'bold 12px serif';
    ctx.fillText('NORTHERN ROUTE · SECTOR 04', 24, 28);
    lib.framedMap = toTexture(c, 1, 1);
  }

  lib.setAnisotropy = (aniso) => {
    for (const val of Object.values(lib)) {
      if (val && val.isTexture) {
        val.anisotropy = aniso;
        val.needsUpdate = true;
      }
    }
  };

  return lib;
}
