import * as THREE from 'three';

// r30: small moving things inside the boat: fire, running water, bath and hot-tub water, foam.
const NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }`;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** A band of flames, `width` wide and `height` high, standing on y = 0. Two sheets give it depth; round = true crosses them. */
export function makeFire(width, height, { round = false } = {}) {
  const g = new THREE.Group(); g.userData.noMerge = true;
  const uniforms = { uT: { value: 0 }, uW: { value: width / height } };
  const mk = (seed, k) => new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uS: { value: seed }, uK: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uT,uW,uS,uK; varying vec2 vUv; ${NOISE}
      void main(){
        vec2 p = vec2(vUv.x*uW*2.4+uS, vUv.y*1.7 - uT*1.35);
        float sway = (vn(vec2(vUv.x*uW*1.5+uS, uT*1.1))-.5)*.35*vUv.y;
        float n = fbm(p+vec2(sway*3.,0.)), t = .42 + .58*vn(vec2(vUv.x*uW*1.9+uS*3.1, uT*.75));
        float side = smoothstep(0.,.1/uW+.03,vUv.x)*smoothstep(0.,.1/uW+.03,1.-vUv.x);
        float f = smoothstep(.0,.42, n*1.25 + .28 - vUv.y/t)*side*smoothstep(0.,.05,vUv.y);
        float core = smoothstep(.35,.95,f)*(1.-vUv.y);
        vec3 c = mix(vec3(1.,.2,.02), vec3(1.,.55,.12), f); c = mix(c, vec3(1.,.86,.5), core);
        gl_FragColor = vec4(c*uK, f); ${TAIL} }`,
  });
  const sheets = round ? [[0, 0, 0], [0, 0, Math.PI / 2], [0, 0, Math.PI / 4]] : [[-0.02, 1, 0], [0.025, 0.86, 0]];
  sheets.forEach(([z, , ry], i) => { const p = new THREE.PlaneGeometry(width * (i ? 0.94 : 1), height * (i ? 0.84 : 1)); p.translate(0, height * (i ? 0.42 : 0.5), 0); const m = new THREE.Mesh(p, mk(3.7 + i * 11.3, 0.85)); m.position.z = z; m.rotation.y = ry; m.renderOrder = 3; g.add(m); });
  g.userData.tick = (t) => { uniforms.uT.value = t % 1000; };
  for (const m of g.children) m.material.uniforms.uT = uniforms.uT;
  return g;
}

/** Soft rippling water. `hot` adds jets of bubbles. */
export function makeWaterMaterial({ color = 0x7fc9d6, opacity = 0.62, hot = 0 } = {}) {
  const uT = { value: 0 };
  const m = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3, side: THREE.DoubleSide });
  m.userData.unique = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz + position.xy*0.001;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vWp; uniform float uT; ${NOISE}\nfloat wh(vec2 p){ return vn(p*7.+vec2(uT*.55,uT*.35))*.6 + vn(p*13.-vec2(uT*.7,uT*.2))*.3 + ${hot ? 'vn(p*30.+vec2(uT*1.9,-uT*2.3))*.42' : '0.'}; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e=.012, a=wh(vWp), bx=wh(vWp+vec2(e,0.))-a, by=wh(vWp+vec2(0.,e))-a; vec3 up = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), ex = normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz), ez = normalize(cross(ex,up)); normal = normalize(up*(gl_FrontFacing?1.:-1.) - (ex*bx + ez*by)*${hot ? '1.6' : '1.1'}); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float c = pow(1.-abs(vn(vWp*9.+uT*.5)-vn(vWp*9.3-uT*.4)),9.); diffuseColor.rgb += c*.13; ${hot ? 'float b = smoothstep(.62,.86, vn(vWp*42.+vec2(uT*2.4,uT*1.7))*fbm(vWp*4.+uT*.3)*1.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), b*.75); diffuseColor.a = mix(diffuseColor.a, .95, b);' : ''} }`);
  };
  m.userData.tick = (t) => { uT.value = t % 1000; };
  return m;
}

/** Falling drops inside a box (shower). */
export function makeSpray(count, w, h, d) {
  const g = new THREE.CylinderGeometry(0.0022, 0.0032, 0.075, 5), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.5, depthWrite: false }), count);
  m.userData.noMerge = true; m.frustumCulled = false; m.visible = false;
  const s = Array.from({ length: count }, (_, i) => { const a = i * 2.399, r = Math.sqrt((i + 0.5) / count); return [Math.cos(a) * r, Math.sin(a) * r, (i * 0.618) % 1, 0.8 + ((i * 7) % 5) * 0.09]; });
  const M = new THREE.Matrix4();
  m.userData.tick = (t) => { if (!m.visible) return; for (let i = 0; i < count; i++) { const [x, z, p, v] = s[i], f = (p + t * 1.9 * v) % 1, k = 1 + f * 0.5; M.makeTranslation(x * w * 0.5 * k, h * (1 - f), z * d * 0.5 * k); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; };
  return m;
}

/** Bath foam: small soft bubbles that ride on the water. */
export function makeFoam(count, place) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xe6f1fa, emissiveIntensity: 0.34, transparent: true, opacity: 0.82, depthWrite: false, roughness: 0.22, clearcoat: 0.7 }), count);
  m.userData.noMerge = true; m.frustumCulled = false; m.renderOrder = 2;
  const s = Array.from({ length: count }, (_, i) => place(i)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3();
  m.userData.tick = (t, amount) => { if (!m.visible) return; for (let i = 0; i < count; i++) { const [x, z, r, y] = s[i], a = Math.max(0.001, Math.min(1, amount * 1.6 - (i / count) * 0.6)); p.set(x + Math.sin(t * 0.5 + i) * 0.006, y + Math.sin(t * 1.3 + i * 1.7) * 0.003, z + Math.cos(t * 0.4 + i * 2.1) * 0.006); k.setScalar(r * a); M.compose(p, q, k); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; };
  return m;
}

/** Smooth body through a stack of rounded rectangles: [half width, half depth, corner radius, height]. */
export function loft(rings, seg = 9, capBottom = true) {
  const pos = [], idx = [], n = seg * 4, ring = ([hw, hd, r, y]) => { r = Math.min(r, hw, hd); for (let c = 0; c < 4; c++) { const cx = [1, -1, -1, 1][c] * (hw - r), cz = [1, 1, -1, -1][c] * (hd - r); for (let i = 0; i < seg; i++) { const a = (c + i / (seg - 1)) * Math.PI / 2; pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); } } };
  rings.forEach(ring);
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  if (capBottom) { const e = pos.length / 3, l = (rings.length - 1) * n; pos.push(0, rings[rings.length - 1][3], 0); for (let i = 0; i < n; i++) idx.push(l + i, e, l + (i + 1) % n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
