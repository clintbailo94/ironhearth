import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// r30: draws the scene with real edge smoothing (MSAA), then adds soft contact shadows where things meet:
// under furniture, in corners, where a wall meets the floor. The shadows are worked out at half size from the depth
// picture, with a fixed pattern, so they never crawl or flicker.
const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const COMMON = /* glsl */ `
  uniform sampler2D tDepth; uniform mat4 uInv; varying vec2 vUv;
  vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 c = uInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return c.xyz / c.w; }`;
const mat = (uniforms, fs) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false });

export class ScenePass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = false; this.clear = true;
    this.samples = 4; this.ao = true; this.aoStrength = 1; this.w = 1; this.h = 1; this.rt = null;
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.aoA = half(); this.aoB = half();
    this.aoMat = mat({ tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uPix: { value: new THREE.Vector2() }, uScale: { value: 1 }, uAspect: { value: 1 }, uRadius: { value: 0.48 } }, COMMON + /* glsl */ `
      uniform vec2 uPix; uniform float uScale; uniform float uAspect; uniform float uRadius;
      void main(){
        vec3 P = viewPos(vUv); float z = -P.z;
        if (z > 60.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
        vec3 r = viewPos(vUv + vec2(uPix.x, 0.0)) - P, l = P - viewPos(vUv - vec2(uPix.x, 0.0));
        vec3 t = viewPos(vUv + vec2(0.0, uPix.y)) - P, b = P - viewPos(vUv - vec2(0.0, uPix.y));
        vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(t.z) < abs(b.z) ? t : b;
        vec3 N = normalize(cross(dx, dy));
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
        float rnd = fract((cell.x * 5.0 + cell.y * 11.0) / 16.0) + cell.x * 0.0625;
        float R = uRadius * (1.0 + z * 0.035), R2 = R * R;
        float ss = min(0.17, R * uScale / z);
        float sum = 0.0;
        for (int i = 0; i < 14; i++) {
          float f = (float(i) + 0.5 + rnd * 0.6) / 14.0;
          float a = float(i) * 2.39996 + rnd * 6.28318;
          vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * ss * f;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
          vec3 v = viewPos(uv) - P; float vv = dot(v, v), vn = dot(v, N) - 0.012 - z * 0.0022;
          float fall = max(0.0, 1.0 - vv / R2);
          sum += fall * fall * max(0.0, vn) / sqrt(vv + 0.0006);
        }
        float ao = 1.0 - clamp(sum / 14.0 * 4.1, 0.0, 0.88);
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(24.0, 58.0, z)), z, 0.0, 1.0);
      }`);
    this.blurMat = mat({ tAO: { value: null }, uDir: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D tAO; uniform vec2 uDir; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tAO, vUv); float s = c.x * 1.0, w = 1.0;
        for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = texture2D(tAO, vUv + uDir * float(i)); float k = max(0.0, 1.0 - abs(q.y - c.y) / (0.03 + c.y * 0.02)) * (1.0 - abs(float(i)) * 0.14); s += q.x * k; w += k; }
        gl_FragColor = vec4(s / w, c.y, 0.0, 1.0);
      }`);
    this.outMat = mat({ tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uPix: { value: new THREE.Vector2() }, uK: { value: 1 } }, COMMON + /* glsl */ `
      uniform sampler2D tColor; uniform sampler2D tAO; uniform vec2 uPix; uniform float uK;
      void main(){
        vec4 col = texture2D(tColor, vUv);
        if (uK > 0.0) {
          float z = -viewPos(vUv).z, s = 0.0, w = 0.0;
          for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5) * uPix; vec4 q = texture2D(tAO, vUv + o); float k = 0.001 + max(0.0, 1.0 - abs(q.y - z) / (0.05 + z * 0.03)); s += q.x * k; w += k; }
          float ao = s / w; float lum = dot(col.rgb, vec3(0.3, 0.59, 0.11));
          ao = mix(ao, 1.0, smoothstep(1.2, 3.5, lum)); // lamps keep their glow
          col.rgb *= mix(vec3(1.0), mix(vec3(ao), pow(vec3(ao), vec3(0.88, 1.0, 1.08)), 0.5), uK);
        }
        gl_FragColor = col;
      }`);
    this.quad = new FullScreenQuad(this.aoMat);
  }

  setSize(w, h) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    if (this.rt && this.w === w && this.h === h && this.rt.samples === this.samples) return;
    this.w = w; this.h = h;
    this.rt?.depthTexture?.dispose(); this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.aoA.setSize(hw, hh); this.aoB.setSize(hw, hh);
  }

  setSamples(n) { if (n === this.samples) return; this.samples = n; if (this.rt) this.setSize(this.w, this.h); }

  _draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }

  render(renderer, writeBuffer, readBuffer) {
    const auto = renderer.autoClear; renderer.autoClear = false;
    renderer.setRenderTarget(this.rt); renderer.clear(true, true, true);
    renderer.render(this.scene, this.camera);
    const useAO = this.ao && this.aoStrength > 0.01, depth = this.rt.depthTexture;
    if (useAO) {
      const u = this.aoMat.uniforms, hw = this.aoA.width, hh = this.aoA.height;
      u.tDepth.value = depth; u.uInv.value.copy(this.camera.projectionMatrixInverse); u.uPix.value.set(1 / this.w, 1 / this.h);
      u.uScale.value = this.camera.projectionMatrix.elements[5] * 0.5; u.uAspect.value = this.w / this.h;
      this._draw(renderer, this.aoMat, this.aoA);
      const b = this.blurMat.uniforms;
      b.tAO.value = this.aoA.texture; b.uDir.value.set(1 / hw, 0); this._draw(renderer, this.blurMat, this.aoB);
      b.tAO.value = this.aoB.texture; b.uDir.value.set(0, 1 / hh); this._draw(renderer, this.blurMat, this.aoA);
    }
    const o = this.outMat.uniforms;
    o.tColor.value = this.rt.texture; o.tAO.value = this.aoA.texture; o.tDepth.value = depth; o.uInv.value.copy(this.camera.projectionMatrixInverse);
    o.uPix.value.set(1 / this.aoA.width, 1 / this.aoA.height); o.uK.value = useAO ? this.aoStrength : 0;
    this._draw(renderer, this.outMat, this.renderToScreen ? null : readBuffer);
    renderer.autoClear = auto;
  }

  dispose() { this.rt?.dispose(); this.aoA.dispose(); this.aoB.dispose(); this.aoMat.dispose(); this.blurMat.dispose(); this.outMat.dispose(); this.quad.dispose(); }
}
