// r29 (owner #8): water hitting the boat. Three things work together:
//  1. rain drops and run-down streaks on every cabin window (and a wet sheen on the cabin walls outside),
//  2. spray thrown up when a wave meets the bow or the side, which breaks on the cabin,
//  3. a sheet of foamy water sliding down the glass on the side that was just hit.
import * as THREE from 'three';
import { CABIN, HULL, LOW, ROOF_Y, SL, UPPER_FLOOR_Y, isSloop } from './dims.js?v=20261223223119';
import { SIDE_WINDOWS, FRONT_WINDOWS, SUITE_WINDOWS, PORTHOLES, PORTHOLE_Y, WIN_Y, WIN_H } from './interior-layout.js?v=20261223223119';

const VERT = `varying vec2 vUv; varying vec3 vN; attribute vec4 aInfo; varying vec4 vInfo;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){ vUv=uv; vInfo=aInfo; vec4 mvPosition=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mvPosition;
#include <logdepthbuf_vertex>
}`;
// aInfo: x = width m, y = height m, z = side (0 port, 1 starboard, 2 bow), w = 0 glass / 1 wall / -1 round porthole glass
const FRAG = `precision highp float; varying vec2 vUv; varying vec4 vInfo;
uniform float uTime,uRain,uDay; uniform vec3 uHit,uAge;
#include <common>
#include <logdepthbuf_pars_fragment>
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
#include <logdepthbuf_fragment>
  if(vInfo.w<-0.5&&length(vUv-0.5)>0.49) discard;
  vec2 p=vUv*vInfo.xy; float seed=vInfo.x*7.3+vInfo.z*3.1; float glass=1.0-max(vInfo.w,0.0);
  float hit=vInfo.z<0.5?uHit.x:(vInfo.z<1.5?uHit.y:uHit.z); float age=vInfo.z<0.5?uAge.x:(vInfo.z<1.5?uAge.y:uAge.z);
  float wet=clamp(max(uRain,hit*1.2),0.0,1.0); float a=0.0; float hi=0.0;
  // beads that cling to the glass
  for(int k=0;k<2;k++){ float s=k==0?15.0:27.0; vec2 q=p*s+float(k)*9.7; vec2 id=floor(q); float r=h2(id+seed); vec2 c=vec2(h2(id+3.1),h2(id+7.7))*0.6+0.2; float life=fract(uTime*(0.05+0.09*r)+r*7.0); float rad=(0.10+0.20*r)*smoothstep(0.0,0.08,life)*(1.0-smoothstep(0.75,1.0,life)); vec2 d=fract(q)-c; float m=smoothstep(rad,rad*0.55,length(d))*step(1.0-wet*0.62,h2(id+21.0)); a=max(a,m*0.34*glass); hi+=m*smoothstep(rad*0.6,0.0,length(d-vec2(-0.3,0.35)*rad))*0.9*glass; }
  // drops that let go and run down, leaving a trail
  float cw=0.075; float col=floor(p.x/cw); float rc=h1(col+seed*3.0); float sp=0.16+0.5*rc; float wob=sin(p.y*9.0+rc*40.0)*0.012+sin(p.y*23.0+rc*11.0)*0.005; float x=(fract(p.x/cw)-0.5)*cw+wob; float len=vInfo.y+0.7; float y=p.y+mod(uTime*sp+rc*13.0,len)-vInfo.y; 
  float on=step(1.0-wet*0.8,h1(col*1.7+seed)); float head=smoothstep(0.013,0.005,length(vec2(x,y*0.6))); float trail=smoothstep(0.006,0.001,abs(x))*smoothstep(0.0,0.02,y)*(1.0-smoothstep(0.05,0.5,y)); a=max(a,on*(head*0.5+trail*0.22)); hi+=on*head*0.5;
  // sheet of water after a wave hits
  float slide=age*0.75; float n=vn(vec2(p.x*5.0+seed,p.y*2.0+uTime*1.1))*0.6+vn(vec2(p.x*17.0,p.y*5.0+uTime*2.6))*0.4; float front=smoothstep(-0.1,0.25,(vInfo.y-slide*vInfo.y*0.9)-p.y+n*0.5);
  float sheet=hit*(0.35+0.65*front)*smoothstep(0.32,0.8,n+hit*0.22); a=max(a,sheet*mix(0.62,0.4,vInfo.w)); hi+=sheet*0.35;
  a=max(a,vInfo.w*wet*0.05); 
  if(a<0.01) discard;
  vec3 c=mix(vec3(0.10,0.14,0.19),vec3(0.80,0.90,0.96),uDay)+hi*mix(0.12,0.4,uDay);
  gl_FragColor=vec4(c,min(a,0.8));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

function dropTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(240,248,255,.75)'); g.addColorStop(1, 'rgba(230,244,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

const DROPS = 900, MIST = 26;

export class SplashFX {
  constructor(parent) {
    this.group = new THREE.Group(); parent.add(this.group);
    this.uniforms = { uTime: { value: 0 }, uRain: { value: 0 }, uDay: { value: 1 }, uHit: { value: new THREE.Vector3() }, uAge: { value: new THREE.Vector3(9, 9, 9) } };
    this.bursts = 0;
    this.onHit = null; // (strength 0..1, side) => sound
    this._buildGlass(); this._buildSpray();
    this._next = 2;
  }

  /** r31: called when the boat changes between the big ones and the sloop. */
  setBoat() {
    this.group.remove(this.glass); this.glass.geometry.dispose(); this.glass.material.dispose(); this._buildGlass();
    this.life.fill(0); for (let k = 0; k < DROPS; k++) this.p[k * 3 + 1] = -999; for (const s of this.mist) { s.userData.life = 0; s.visible = false; } this._pending = [];
  }

  _buildGlass() {
    const pos = [], uv = [], info = [], idx = [];
    // side: 0 port, 1 starboard, 2 bow
    const quad = (cx, cy, cz, w, h, side, isWall) => {
      const b = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        if (side === 2) pos.push(cx + (0.5 - u) * w, cy + (v - 0.5) * h, cz); else pos.push(cx, cy + (v - 0.5) * h, cz + (side ? 0.5 - u : u - 0.5) * w);
        uv.push(u, v); info.push(w, h, side, isWall === 'round' ? -1 : isWall ? 1 : 0);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    if (isSloop()) { for (const s of [0, 1]) for (const [z, hw, hh = 0.105] of SL.ports) quad((s ? 1 : -1) * (SL.roofHalf(z) + 0.018), SL.portY, z, hw * 2, hh * 2, s, 'round'); }
    else {
    const X = CABIN.halfX + 0.105, Z = CABIN.z0 - 0.105, wx = CABIN.halfX + 0.092;
    for (const s of [0, 1]) {
      const sg = s ? 1 : -1;
      for (const [z, w] of SIDE_WINDOWS) quad(sg * X, WIN_Y, z, w - 0.06, WIN_H - 0.06, s, false);
      const L = CABIN.z1 - CABIN.z0, y0 = UPPER_FLOOR_Y + 0.03, yb = WIN_Y - WIN_H / 2 - 0.04, yt = WIN_Y + WIN_H / 2 + 0.04;
      quad(sg * wx, (y0 + yb) / 2, (CABIN.z0 + CABIN.z1) / 2, L, yb - y0, s, true);
      quad(sg * wx, (yt + ROOF_Y - 0.2) / 2, (CABIN.z0 + CABIN.z1) / 2, L, ROOF_Y - 0.2 - yt, s, true);
      for (const [z, w] of SUITE_WINDOWS) quad(sg * (LOW.halfX + 0.07), 1.99, z, w - 0.05, 0.4, s, false);
      for (const z of [...(s ? PORTHOLES.stbd : PORTHOLES.port), ...PORTHOLES.engine]) quad(sg * (LOW.halfX + 0.06), PORTHOLE_Y, z, 0.41, 0.41, s, 'round');
    }
    for (const [x, w] of FRONT_WINDOWS) quad(x, WIN_Y, Z, w - 0.06, WIN_H - 0.06, 2, false);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.glass = new THREE.Mesh(g, m); this.glass.renderOrder = 6; this.glass.visible = false; this.group.add(this.glass);
  }

  _buildSpray() {
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(DROPS * 3); this.v = new Float32Array(DROPS * 3); this.life = new Float32Array(DROPS); this.head = 0; this.p.fill(-999);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    this.tex = dropTexture();
    this.dropMat = new THREE.PointsMaterial({ map: this.tex, size: 0.115, transparent: true, opacity: 0.85, depthWrite: false, color: 0xf2f9ff });
    this.points = new THREE.Points(g, this.dropMat); this.points.frustumCulled = false; this.points.visible = false; this.group.add(this.points);
    this.mist = [];
    for (let i = 0; i < MIST; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, opacity: 0, depthWrite: false, color: 0xeef6fb }));
      s.visible = false; s.userData = { life: 0, max: 1, v: new THREE.Vector3() }; this.group.add(s); this.mist.push(s);
    }
  }

  /** Throw up spray. side: 0 port, 1 starboard, 2 bow; strength 0..1. */
  burst(side, strength, z = null) {
    this.bursts++;
    const small = isSloop() ? 0.42 : 1, bowW = isSloop() ? 1.5 : 8.4, n = Math.round((60 + 200 * strength) * small), wl = 1.05, sg = side ? 1 : -1, R = Math.random;
    const cz = z ?? (-6 + R() * 9);
    for (let i = 0; i < n; i++) {
      const k = this.head; this.head = (this.head + 1) % DROPS; const j = k * 3, up = (3.6 + R() * 3.6) * (0.62 + strength * 0.72) * (small < 1 ? 0.72 : 1);
      if (side === 2) {
        const x = (R() - 0.5) * bowW; this.p[j] = x; this.p[j + 1] = wl + R() * 0.5; this.p[j + 2] = HULL.bowZ + (small < 1 ? SL.spray : 0.9) + Math.abs(x) * (small < 1 ? 1.9 : 0.55) - R() * 0.5;
        this.v[j] = x * (small < 1 ? 1.1 : 0.18) + (R() - 0.5) * 1.6; this.v[j + 1] = up; this.v[j + 2] = 1.2 + R() * 4.6 * strength;
      } else {
        this.p[j] = sg * (HULL.halfX + 0.12 + R() * 0.3); this.p[j + 1] = wl + R() * 0.4; this.p[j + 2] = cz + (R() - 0.5) * (2.5 + 3 * strength);
        this.v[j] = -sg * (R() * 1.9 - 0.75); this.v[j + 1] = up; this.v[j + 2] = (R() - 0.35) * 1.8;
      }
      this.life[k] = 1.7 + R() * 0.8;
    }
    let m = Math.round(4 + strength * 7);
    for (const s of this.mist) {
      if (m <= 0) break; if (s.userData.life > 0) continue; m--;
      if (side === 2) s.position.set((R() - 0.5) * bowW * 0.85, (small < 1 ? 1.3 : 1.9) + R(), HULL.bowZ + (small < 1 ? SL.spray - 0.2 : 1.8) + R() * 1.6); else s.position.set(sg * (HULL.halfX + 0.4), 1.9 + R(), cz + (R() - 0.5) * 4);
      s.userData.v.set(side === 2 ? (R() - 0.5) : sg * 0.3, 1.3 + R() * 1.7 * strength, 0.7 + R()); s.userData.life = s.userData.max = 1.0 + R() * 0.7; s.scale.setScalar((0.8 + R()) * (small < 1 ? 0.6 : 1)); s.visible = true;
    }
    // The spray reaches the glass a moment later
    this._pending = this._pending || []; this._pending.push({ t: 0.42, side, s: 0.35 + strength * 0.65 });
    if (this.onHit) this.onHit(strength, side);
  }

  update(dt, { rain = 0, sea = 0, speed = 0, day = 1, shuttered = false, windSide = 1 } = {}) {
    const U = this.uniforms; U.uTime.value = (U.uTime.value + dt) % 1000; U.uDay.value = day;
    U.uRain.value += (rain - U.uRain.value) * Math.min(1, dt * 0.8);
    for (const k of ['x', 'y', 'z']) { U.uHit.value[k] = Math.max(0, U.uHit.value[k] - dt * 0.36); U.uAge.value[k] += dt; }
    // How rough it is decides how often and how hard waves slap the boat
    const force = Math.min(1, sea * 0.85 + (speed / 8) * 0.28);
    this._next -= dt * (0.25 + force * 1.5);
    if (this._next <= 0) {
      this._next = 1.1 + Math.random() * 1.6;
      if (force > 0.12) { const r = Math.random(); this.burst(speed > 0.6 && r < 0.42 ? 2 : (r < 0.72) === (windSide > 0) ? 1 : 0, Math.min(1, force * (0.55 + Math.random() * 0.6))); }
    }
    if (this._pending) for (const q of this._pending) { q.t -= dt; if (q.t <= 0 && !q.done) { q.done = true; const k = ['x', 'y', 'z'][q.side]; U.uHit.value[k] = Math.min(1, Math.max(U.uHit.value[k], q.s)); U.uAge.value[k] = 0; if (q.side === 2) { U.uHit.value.x = Math.max(U.uHit.value.x, q.s * 0.4); U.uHit.value.y = Math.max(U.uHit.value.y, q.s * 0.4); } } }
    if (this._pending?.length && this._pending[0].done) this._pending.shift();
    let alive = false; const sl = isSloop();
    for (let k = 0; k < DROPS; k++) {
      if (this.life[k] <= 0) continue; alive = true; const j = k * 3;
      this.life[k] -= dt; this.v[j + 1] -= 9.2 * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      const x = this.p[j], y = this.p[j + 1], z = this.p[j + 2], ax = Math.abs(x);
      // Never let a drop inside: it breaks on the cabin, lands on the deck or falls back into the sea
      const cab = ax < CABIN.halfX + 0.1 && z > CABIN.z0 - 0.1 && z < CABIN.z1 + 0.1 && y < (sl ? SL.roof.top : ROOF_Y);
      const deck = sl ? z > SL.bow && z < SL.stern && y < SL.deckY(z) + 0.03 && ax < SL.beam(z) : ax < HULL.halfX && z > -9 && z < 8.5 && y < UPPER_FLOOR_Y + 0.03;
      if (this.life[k] <= 0 || cab || deck || y < 0.9) { this.life[k] = 0; this.p[j + 1] = -999; }
    }
    this.points.visible = alive; if (alive) this.points.geometry.attributes.position.needsUpdate = true;
    const lum = 0.16 + 0.84 * day; this.dropMat.color.setRGB(0.93 * lum, 0.97 * lum, lum);
    for (const s of this.mist) {
      const u = s.userData; if (u.life <= 0) continue; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
      s.position.addScaledVector(u.v, dt); u.v.y -= 1.9 * dt; s.scale.addScalar(dt * 1.5); s.material.opacity = 0.3 * (u.life / u.max); s.material.color.copy(this.dropMat.color);
      if (Math.abs(s.position.x) < CABIN.halfX + s.scale.x * 0.5 && s.position.z > CABIN.z0 - s.scale.x * 0.5) { u.life = 0; s.visible = false; }
    }
    this.glass.visible = !shuttered && (U.uRain.value > 0.02 || U.uHit.value.x + U.uHit.value.y + U.uHit.value.z > 0.02);
  }
}
