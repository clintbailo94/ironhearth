import * as THREE from 'three';

// r30: the survivor, seen in the mirrors and from outside. Jointed hips, knees, ankles, shoulders and elbows,
// and a walk whose steps match the distance covered, so the feet do not slide.
export const PHASE_PER_METRE = 4.6;

export function buildAvatar() {
  const group = new THREE.Group(), std = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const jacket = std(0xd96b27, 0.7), trim = std(0x1e3a5f, 0.78), trousers = std(0x2b3d54, 0.86), boot = std(0x3b2618, 0.6), sole = std(0x15120f, 0.9), skin = std(0xe8be9e, 0.6), knit = std(0x1d4e5e, 0.92), eye = std(0x111827, 0.2), brow = std(0x5a3a22, 0.9), metal = new THREE.MeshStandardMaterial({ color: 0xc9d2da, roughness: 0.3, metalness: 0.85 });
  const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; q.receiveShadow = true; p.add(q); return q; };
  const joint = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const limb = (r1, r2, len, m, p) => { // tapered, with round ends
    const g = new THREE.CylinderGeometry(r1, r2, len, 14); const q = mesh(g, m, p, 0, -len / 2, 0); mesh(new THREE.SphereGeometry(r1, 14, 10), m, p); mesh(new THREE.SphereGeometry(r2, 14, 10), m, p, 0, -len, 0); return q;
  };
  const body = joint(group, 0, 0, 0), pelvis = joint(body, 0, 0.84, 0), spine = joint(pelvis, 0, 0.05, 0);
  const hips = mesh(new THREE.CapsuleGeometry(0.115, 0.1, 6, 14), trousers, pelvis, 0, -0.01, 0); hips.rotation.z = Math.PI / 2; hips.scale.set(1, 1, 0.86);
  const legs = [-1, 1].map((s) => {
    const hip = joint(pelvis, s * 0.098, -0.03, 0); limb(0.083, 0.06, 0.37, trousers, hip);
    const knee = joint(hip, 0, -0.37, 0); limb(0.06, 0.05, 0.33, trousers, knee);
    const cuff = mesh(new THREE.CylinderGeometry(0.06, 0.057, 0.1, 14), boot, knee, 0, -0.31, 0); void cuff;
    const ankle = joint(knee, 0, -0.355, 0); const f = mesh(new THREE.CapsuleGeometry(0.047, 0.13, 6, 12), boot, ankle, 0, -0.03, -0.045); f.rotation.x = Math.PI / 2; f.scale.set(1, 1, 0.86);
    mesh(new THREE.BoxGeometry(0.094, 0.022, 0.24), sole, ankle, 0, -0.073, -0.045); return { hip, knee, ankle };
  });
  // Torso: a jacket that widens to the shoulders
  const prof = [[0.128, -0.05], [0.142, 0.0], [0.138, 0.1], [0.15, 0.24], [0.166, 0.34], [0.158, 0.41], [0.11, 0.465], [0.062, 0.49]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = mesh(new THREE.LatheGeometry(prof, 22), jacket, spine); torso.scale.set(1.1, 1, 0.78);
  const hem = mesh(new THREE.TorusGeometry(0.139, 0.014, 8, 24), trim, spine, 0, -0.035, 0); hem.rotation.x = Math.PI / 2; hem.scale.set(1.1, 0.78, 1);
  const collar = mesh(new THREE.TorusGeometry(0.075, 0.028, 8, 20), trim, spine, 0, 0.47, 0); collar.rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.012, 0.44, 0.012), metal, spine, 0, 0.2, -0.118); for (const s of [-1, 1]) { const p = mesh(new THREE.BoxGeometry(0.08, 0.075, 0.014), trim, spine, s * 0.075, 0.09, -0.104); p.rotation.y = s * -0.35; }
  const arms = [-1, 1].map((s) => {
    const sh = joint(spine, s * 0.192, 0.385, 0); limb(0.062, 0.048, 0.255, jacket, sh);
    const el = joint(sh, 0, -0.255, 0); limb(0.048, 0.038, 0.215, jacket, el); mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.035, 12), trim, el, 0, -0.205, 0);
    const h = mesh(new THREE.SphereGeometry(0.04, 12, 10), skin, el, 0, -0.27, -0.004); h.scale.set(0.72, 1.25, 1); const th = mesh(new THREE.CapsuleGeometry(0.012, 0.035, 4, 8), skin, el, -s * 0.02, -0.26, -0.034); th.rotation.x = 0.5; return { sh, el };
  });
  const neck = joint(spine, 0, 0.49, 0); mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.08, 14), skin, neck, 0, 0.02, 0);
  const head = joint(neck, 0, 0.14, 0); const sk = mesh(new THREE.SphereGeometry(0.108, 22, 18), skin, head); sk.scale.set(0.9, 1.12, 0.98);
  mesh(new THREE.SphereGeometry(0.017, 10, 8), skin, head, 0, -0.012, -0.108).scale.set(0.8, 1.1, 1); const cap = mesh(new THREE.SphereGeometry(0.115, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), knit, head, 0, 0.032, 0.006); cap.scale.set(0.93, 1.02, 1);
  const cuff = mesh(new THREE.TorusGeometry(0.105, 0.018, 9, 26), knit, head, 0, 0.034, 0.005); cuff.rotation.x = Math.PI / 2; cuff.scale.set(0.94, 1.0, 1.35); mesh(new THREE.SphereGeometry(0.026, 12, 10), trim, head, 0, 0.158, 0.01);
  for (const s of [-1, 1]) { mesh(new THREE.SphereGeometry(0.0115, 10, 8), eye, head, s * 0.037, 0.006, -0.097); const b = mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), brow, head, s * 0.038, 0.029, -0.099); b.rotation.z = s * -0.08; mesh(new THREE.SphereGeometry(0.019, 10, 8), skin, head, s * 0.098, -0.004, 0.004).scale.set(0.5, 1.1, 0.8); }
  const lip = mesh(new THREE.CapsuleGeometry(0.0045, 0.026, 4, 8), std(0xb97863, 0.6), head, 0, -0.052, -0.095); lip.rotation.z = Math.PI / 2;
  return { group, body, pelvis, spine, legs, arms, head, walk: 0, sit: 0 };
}

/** pose: 'walk' | 'sit' | 'stand'. phase: walking phase (see PHASE_PER_METRE). climb: -1..1 on stairs. look: head pitch. */
export function animateAvatar(av, dt, { pose = 'stand', phase = 0, climb = 0, look = null, t = performance.now() * 0.001, pace = 1 } = {}) {
  const k = 1 - Math.exp(-dt * 8), w = (av.walk += ((pose === 'walk' ? pace : 0) - av.walk) * k), s = (av.sit += ((pose === 'sit' ? 1 : 0) - av.sit) * (1 - Math.exp(-dt * 5))), up = Math.abs(climb);
  const st = 1 - s, breathe = Math.sin(t * 1.7);
  [0, 1].forEach((i) => {
    const p = phase + i * Math.PI, sn = Math.sin(p), sw = Math.max(0, Math.cos(p)), L = av.legs[i], A = av.arms[i], sd = i ? 1 : -1;
    const hip = w * (sn * 0.46 + 0.04 + sw * up * 0.5), knee = w * (0.1 + sw * (0.95 + up * 0.45) + Math.max(0, -sn) * 0.12);
    L.hip.rotation.x = hip * st + s * 1.45; L.hip.rotation.z = s * sd * 0.09; L.knee.rotation.x = -(knee * st + s * 1.4);
    L.ankle.rotation.x = st * w * (-(hip - knee) * 0.55 + Math.max(0, sn) * 0.2 - Math.max(0, -sn) * 0.32) + s * -0.03;
    A.sh.rotation.x = st * (w * -sn * 0.42 + (1 - w) * (breathe * 0.018 + 0.03)) + s * 0.5; A.sh.rotation.z = sd * (0.1 + (1 - w) * 0.02 + s * 0.03); A.el.rotation.x = st * (0.2 + w * (0.18 + Math.max(0, -sn) * 0.34)) + s * 0.95; A.el.rotation.z = -sd * s * 0.22;
  });
  const sn = Math.sin(phase), cs = Math.cos(phase);
  av.body.position.y = -0.4 * s - st * w * (0.012 + 0.03 * Math.abs(sn)); av.body.position.x = st * w * cs * 0.014; av.body.position.z = 0;
  av.pelvis.rotation.set(st * w * -0.05, st * w * sn * 0.11, st * w * cs * 0.03);
  av.spine.rotation.set(-(st * w * 0.02) + s * 0.05 - st * climb * 0.08, st * w * -sn * 0.2, st * (w * -cs * 0.035 + (1 - w) * Math.sin(t * 0.55) * 0.012)); av.spine.scale.y = 1 + breathe * 0.006;
  av.head.rotation.set(look == null ? Math.sin(t * 0.6) * 0.05 * (1 - w) : look, st * w * sn * 0.08 + (look == null ? (1 - w) * (Math.sin(t * 0.43) * 0.34 + Math.sin(t * 0.19 + 1) * 0.2) : 0), 0);
}
