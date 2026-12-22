import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Generates a stable key for a material so identical static materials can be
 * shared and their geometries merged into a single draw call.
 */
function getMaterialMergeKey(mat) {
  if (!mat || Array.isArray(mat)) return null;
  // Don't merge custom shaders or animated/canvas textures
  if (mat.isShaderMaterial || mat.userData?.unique || Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile')) return `uid:${mat.uuid}`;
  if (mat.map && mat.map.isCanvasTexture && mat.map.image && mat.map.image.tagName === 'CANVAS') {
    // Only share if it's a static procedural texture (same texture uuid)
  }
  const parts = [
    mat.type,
    mat.color ? mat.color.getHexString() : '',
    mat.emissive ? mat.emissive.getHexString() : '',
    mat.emissiveIntensity ?? 0,
    (mat.roughness ?? -1).toFixed(3),
    (mat.metalness ?? -1).toFixed(3),
    mat.transparent ? 1 : 0,
    (mat.opacity ?? 1).toFixed(3),
    mat.side ?? 0,
    mat.depthWrite === false ? 0 : 1,
    mat.blending ?? 1,
    mat.flatShading ? 1 : 0,
    mat.map ? mat.map.uuid : '',
    mat.normalMap ? mat.normalMap.uuid : '',
    mat.roughnessMap ? mat.roughnessMap.uuid : '',
    mat.bumpMap ? mat.bumpMap.uuid : '',
    mat.transmission ? mat.transmission.toFixed(2) : '',
    mat.emissiveMap ? mat.emissiveMap.uuid : '',
    mat.polygonOffset ? `po${mat.polygonOffsetFactor},${mat.polygonOffsetUnits}` : '',
    mat.clearcoat ?? '', mat.clearcoatRoughness ?? '', mat.reflectivity ?? '', mat.envMapIntensity ?? '',
    mat.normalScale ? `${mat.normalScale.x},${mat.normalScale.y}` : '',
    mat.alphaTest ?? 0, mat.fog === false ? 0 : 1,
  ];
  return parts.join('|');
}

/**
 * Normalizes a BufferGeometry so it has matching non-indexed position/normal/uv
 * attributes suitable for BufferGeometryUtils.mergeGeometries().
 */
function normalizeGeometry(srcGeo, matrix) {
  let g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  g.applyMatrix4(matrix);

  // Keep only position, normal, uv so mergeGeometries never fails on mismatched extras
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Clear groups/morphs so mergeGeometries treats it as a plain geometry
  g.clearGroups();
  g.morphAttributes = {};
  return g;
}

/**
 * Merges all static, non-excluded THREE.Mesh descendants under `rootGroup` into
 * one merged Mesh per shared material & shadow flag.
 *
 * @param {THREE.Object3D} rootGroup - Parent group to optimize
 * @param {Set<THREE.Object3D>} excludeSet - Objects (and their subtrees) to keep separate
 * @param {THREE.Object3D} [targetParent] - Optional group to receive merged meshes (defaults to rootGroup)
 * @returns {{ mergedCount: number, originalCount: number, mergedMeshes: THREE.Mesh[] }}
 */
export function mergeStaticMeshes(rootGroup, excludeSet = new Set(), targetParent = rootGroup) {
  rootGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const isExcluded = (obj) => {
    let cur = obj;
    while (cur && cur !== rootGroup) {
      if (excludeSet.has(cur) || (cur.userData && cur.userData.noMerge)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const buckets = new Map();
  const toRemove = [];

  rootGroup.traverse((obj) => {
    if (obj === rootGroup) return;
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (isExcluded(obj)) return;
    if (!obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    // Skip invisible helper meshes
    if (!obj.visible) return;

    const matKey = getMaterialMergeKey(obj.material);
    if (!matKey) return;

    const bucketKey = `${matKey}__cs:${obj.castShadow ? 1 : 0}__rs:${obj.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: !!obj.castShadow,
        receiveShadow: !!obj.receiveShadow,
        geometries: [],
      };
      buckets.set(bucketKey, bucket);
    }

    relMat.multiplyMatrices(invRoot, obj.matrixWorld);
    try {
      const norm = normalizeGeometry(obj.geometry, relMat);
      bucket.geometries.push(norm);
      toRemove.push(obj);
    } catch {
      // If a weird geometry can't be normalized, leave it unmerged
    }
  });

  const mergedMeshes = [];
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;
    const mergedGeo =
      bucket.geometries.length === 1
        ? bucket.geometries[0]
        : mergeGeometries(bucket.geometries, false);
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingSphere();

    const mesh = new THREE.Mesh(mergedGeo, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.name = 'merged_static';
    targetParent.add(mesh);
    mergedMeshes.push(mesh);

    if (bucket.geometries.length > 1) {
      for (const g of bucket.geometries) g.dispose();
    }
  }

  for (const obj of toRemove) {
    if (obj.parent) obj.parent.remove(obj);
    if (obj.geometry) obj.geometry.dispose();
  }

  return {
    mergedCount: mergedMeshes.length,
    originalCount: toRemove.length,
    mergedMeshes,
  };
}
