import * as THREE from 'three';

// r30: two surfaces in exactly the same place flicker (the graphics card picks a different one every frame).
// This finds every such pair among the parts of a model, before they are merged, and makes the smaller part
// a hair bigger (under a millimetre) so it always sits cleanly on top.
const TOL = 0.0004, STEP = 0.0009, MIN_AREA = 0.0002;

const ccw = (t) => ((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1]) < 0 ? [t[0], t[1], t[4], t[5], t[2], t[3]] : t);
function overlapArea(A, B) {
  let P = ccw(A); const Q = ccw(B);
  for (let i = 0; i < 6 && P.length; i += 2) {
    const ax = Q[i], ay = Q[i + 1], bx = Q[(i + 2) % 6], by = Q[(i + 3) % 6], R = [];
    for (let j = 0; j < P.length; j += 2) {
      const px = P[j], py = P[j + 1], k = (j + 2) % P.length, rx = P[k], ry = P[k + 1];
      const fp = (bx - ax) * (py - ay) - (by - ay) * (px - ax), fr = (bx - ax) * (ry - ay) - (by - ay) * (rx - ax);
      if (fp >= 0) R.push(px, py);
      if (fp * fr < 0) { const t = fp / (fp - fr); R.push(px + (rx - px) * t, py + (ry - py) * t); }
    }
    P = R;
  }
  let s = 0; for (let j = 0; j < P.length; j += 2) { const k = (j + 2) % P.length; s += P[j] * P[k + 1] - P[k] * P[j + 1]; }
  return Math.abs(s) / 2;
}

export function separateCoplanar(root, roots = [root]) {
  const t0 = performance.now(), log = [];
  for (let i = 0; i < 4; i++) { const r = pass(root, roots); log.push(r.pairs); if (!r.pairs) break; }
  return { passes: log, ms: Math.round(performance.now() - t0) };
}

function pass(root, roots) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const parts = [], planes = new Map(), seen = new Set();
  for (const r of roots) r.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || seen.has(o)) return;
    const mat = o.material; if (!mat || Array.isArray(mat) || !o.geometry?.attributes?.position) return;
    seen.add(o);
    const pos = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : pos.count;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    M.multiplyMatrices(inv, o.matrixWorld);
    const size = o.geometry.boundingBox.clone().applyMatrix4(M).getSize(new THREE.Vector3());
    const id = parts.length;
    parts.push({ o, see: mat.transparent ? 0 : 1, vol: (size.x + 0.01) * (size.y + 0.01) * (size.z + 0.01), tex: !!mat.map, mat });
    for (let i = 0; i < N; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(M);
      e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]); n.crossVectors(e1, e2);
      const L = n.length(); if (L < MIN_AREA) continue; n.divideScalar(L);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      const main = ax >= ay - 1e-4 && ax >= az - 1e-4 ? 0 : ay >= az - 1e-4 ? 1 : 2, c = main === 0 ? n.x : main === 1 ? n.y : n.z;
      const s = c < 0 ? -1 : 1;
      const d = (n.x * v[0].x + n.y * v[0].y + n.z * v[0].z) * s;
      const key = Math.round(n.x * s * 300) * 1e6 + Math.round(n.y * s * 300) * 1e3 + Math.round(n.z * s * 300);
      const t = main === 0 ? [v[0].y, v[0].z, v[1].y, v[1].z, v[2].y, v[2].z] : main === 1 ? [v[0].x, v[0].z, v[1].x, v[1].z, v[2].x, v[2].z] : [v[0].x, v[0].y, v[1].x, v[1].y, v[2].x, v[2].y];
      let list = planes.get(key); if (!list) planes.set(key, (list = []));
      list.push({ id, d, t, s: mat.side === THREE.DoubleSide ? 0 : mat.side === THREE.BackSide ? -s : s, dir: s, n: [n.x, n.y, n.z],
        x0: Math.min(t[0], t[2], t[4]), x1: Math.max(t[0], t[2], t[4]), y0: Math.min(t[1], t[3], t[5]), y1: Math.max(t[1], t[3], t[5]) });
    }
  });
  // who sits on top: solid beats see-through, then the smaller part wins
  const under = (a, b) => { const A = parts[a], B = parts[b]; return A.see !== B.see ? A.see < B.see : A.vol !== B.vol ? A.vol > B.vol : a < b; };
  const links = new Map(); let pairs = 0;
  for (const list of planes.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.d - b.d);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < TOL; j++) {
      const a = list[i], b = list[j];
      if (a.id === b.id || a.s * b.s < 0) continue;
      if (a.x0 >= b.x1 || b.x0 >= a.x1 || a.y0 >= b.y1 || b.y0 >= a.y1) continue;
      const pa = parts[a.id], pb = parts[b.id];
      if (pa.mat === pb.mat && !pa.tex) continue; // same plain paint: it looks the same whichever wins
      if (pa.mat.polygonOffset !== pb.mat.polygonOffset) continue;
      const lo = under(a.id, b.id) ? a : b, hi = lo === a ? b : a;
      const k = `${hi.id}|${Math.round(hi.n[0] * 50)},${Math.round(hi.n[1] * 50)},${Math.round(hi.n[2] * 50)}`;
      const L = links.get(k); if (L && L.lows.has(lo.id)) continue;
      if (overlapArea(a.t, b.t) < MIN_AREA) continue;
      if (L) L.lows.add(lo.id); else links.set(k, { id: hi.id, n: hi.n, lows: new Set([lo.id]) });
      pairs++;
    }
  }
  // stack height: a part on a part on a part gets three steps
  const byPart = new Map(); for (const l of links.values()) (byPart.get(l.id) || byPart.set(l.id, []).get(l.id)).push(l);
  const memo = new Map(), height = (id, depth = 0) => {
    if (memo.has(id)) return memo.get(id); if (depth > 12) return 1; memo.set(id, 0);
    let h = 0; for (const l of byPart.get(id) || []) for (const lo of l.lows) h = Math.max(h, height(lo, depth + 1) + 1); memo.set(id, h); return h; };
  const q = new THREE.Quaternion(), qr = root.getWorldQuaternion(new THREE.Quaternion()), ln = new THREE.Vector3(), sc = new THREE.Vector3(), off = new THREE.Vector3(), pq = new THREE.Quaternion();
  const grown = new Map();
  for (const l of links.values()) {
    const { o } = parts[l.id]; let lift = 0; for (const lo of l.lows) lift = Math.max(lift, height(lo) + 1); lift = Math.min(lift, 5) * STEP;
    o.getWorldQuaternion(q); o.getWorldScale(sc); ln.fromArray(l.n).applyQuaternion(qr).applyQuaternion(q.invert());
    const bb = o.geometry.boundingBox, axis = Math.abs(ln.x) > 0.999 ? 'x' : Math.abs(ln.y) > 0.999 ? 'y' : Math.abs(ln.z) > 0.999 ? 'z' : null;
    const half = axis ? (bb.max[axis] - bb.min[axis]) / 2 * sc[axis] : 0;
    if (axis && half > 0.002) { const gk = l.id + axis; grown.set(gk, { o, axis, half, by: Math.max(grown.get(gk)?.by || 0, lift), mid: (bb.max[axis] + bb.min[axis]) / 2 }); } else {
      off.fromArray(l.n).applyQuaternion(qr); if (o.parent) off.applyQuaternion(o.parent.getWorldQuaternion(pq).invert()); o.position.addScaledVector(off, lift);
    }
  }
  for (const { o, axis, half, by, mid } of grown.values()) {
    const s0 = o.scale[axis], s1 = s0 * (half + by) / half; o.scale[axis] = s1;
    off.set(0, 0, 0); off[axis] = mid * (s0 - s1); o.position.add(off.applyQuaternion(o.quaternion));
  }
  root.updateMatrixWorld(true);
  return { parts: parts.length, pairs };
}
