import * as THREE from 'three';

// r30: real reflections for the mirrors in the cabin. Only the nearest mirror in the room is drawn, into one small picture,
// and only while you can see it; the others stay a plain polished surface.
const RANGE = 4.6;

export class Mirrors {
  constructor(size = 640) {
    this.items = []; this.size = size; this.enabled = true; this.active = null; this.frame = 0;
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 });
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.enableAll();
    this.matrix = new THREE.Matrix4();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tMir: { value: this.rt.texture }, uM: { value: this.matrix } },
      vertexShader: 'uniform mat4 uM; varying vec4 vP; varying vec2 vUv; void main(){ vUv=uv; vP = uM * modelMatrix * vec4(position,1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform sampler2D tMir; varying vec4 vP; varying vec2 vUv; void main(){ vec3 c = texture2DProj(tMir, vP).rgb; gl_FragColor = vec4(c*vec3(.93,.96,.96)+vec3(.004,.006,.007),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    this._n = new THREE.Vector3(); this._p = new THREE.Vector3(); this._c = new THREE.Vector3(); this._v = new THREE.Vector3(); this._t = new THREE.Vector3(); this._q = new THREE.Vector4(); this._plane = new THREE.Plane(); this._m = new THREE.Matrix4();
  }

  /** mesh: flat surface whose own +Z looks into the room. room: which room it hangs in. */
  add(mesh, room) { mesh.userData.noMerge = true; mesh.userData.plain = mesh.material; this.items.push({ mesh, room }); return mesh; }

  _pick(camera, room) {
    let best = null, bd = RANGE;
    camera.getWorldPosition(this._c); camera.getWorldDirection(this._v);
    for (const it of this.items) {
      if (it.room !== room) continue;
      it.mesh.getWorldPosition(this._p); this._n.set(0, 0, 1).transformDirection(it.mesh.matrixWorld);
      this._t.copy(this._c).sub(this._p); const d = this._t.length();
      if (d > RANGE || this._t.dot(this._n) < 0.05) continue;
      const facing = -this._t.dot(this._v) / d; if (facing < 0.15 && d > 1.2) continue;
      const s = d - facing * 1.5; if (s < bd) { bd = s; best = it; }
    }
    return best;
  }

  /** before/after: lets the caller show the player's own body in the reflection. */
  render(renderer, scene, camera, room, before, after) {
    const it = this.enabled && room ? this._pick(camera, room) : null;
    if (it !== this.active) { if (this.active) this.active.mesh.material = this.active.mesh.userData.plain; if (it) it.mesh.material = this.mat; this.active = it; }
    if (!it) return false;
    const c = this.cam, n = this._n.set(0, 0, 1).transformDirection(it.mesh.matrixWorld), p = it.mesh.getWorldPosition(this._p);
    // Turn the eye and its directions over in the mirror
    const eye = camera.getWorldPosition(this._c), flip = (v) => v.addScaledVector(n, -2 * v.dot(n));
    c.position.copy(flip(this._t.copy(eye).sub(p))).add(p);
    const look = flip(camera.getWorldDirection(this._v)).add(c.position);
    c.up.set(0, 1, 0).transformDirection(camera.matrixWorld); flip(c.up); c.lookAt(look);
    c.near = camera.near; c.far = 60; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // Start drawing at the glass, so the wall behind the mirror is left out
    const pl = this._plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix, e = P.elements;
    const q = this._q; q.x = (Math.sign(pl.normal.x) + e[8]) / e[0]; q.y = (Math.sign(pl.normal.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
    const k = 2 / (pl.normal.x * q.x + pl.normal.y * q.y + pl.normal.z * q.z + pl.constant * q.w);
    e[2] = pl.normal.x * k; e[6] = pl.normal.y * k; e[10] = pl.normal.z * k + 1; e[14] = pl.constant * k;
    c.projectionMatrixInverse.copy(P).invert();

    const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, tone = renderer.toneMapping, info = renderer.info.autoReset;
    it.mesh.visible = false; if (before) before();
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need; renderer.toneMapping = tone; renderer.info.autoReset = info;
    it.mesh.visible = true; if (after) after();
    return true;
  }
}
