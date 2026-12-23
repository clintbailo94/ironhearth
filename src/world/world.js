import * as THREE from 'three';
import { hash2 } from './noise.js?v=20261223223119';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const THEMES = [
  'polar',
  'ash',
  'city',
  'desert',
  'forest',
  'jungle',
  'flooded',
  'volcanic',
  'canyon',
  'swamp',
  'highway',
  'grassland',
];

export const THEME_LABELS = {
  polar: 'Frozen Polar Ice',
  ash: 'Ash Wasteland',
  city: 'Ruined City',
  desert: 'Desert Dunes',
  forest: 'Irradiated Forest',
  jungle: 'Overgrown Jungle Ruins',
  flooded: 'Flooded Coastline',
  volcanic: 'Volcanic Badlands',
  canyon: 'Red Canyon / Mesa',
  swamp: 'Toxic Swamp',
  highway: 'Abandoned Highway',
  grassland: 'Grassland / Farmland',
};

const THEME_PALETTES = {
  polar: {
    skyDay: new THREE.Color(0x9fbcd8),
    skyDusk: new THREE.Color(0x3f5878),
    skyNight: new THREE.Color(0x07101e),
    fogDay: new THREE.Color(0xb8cfe3),
    fogNight: new THREE.Color(0x0a1626),
    sunColor: new THREE.Color(0xfff1dc),
    groundHemi: 0x34495e,
  },
  ash: {
    skyDay: new THREE.Color(0x63676d),
    skyDusk: new THREE.Color(0x5c382a),
    skyNight: new THREE.Color(0x0f1014),
    fogDay: new THREE.Color(0x5b5f65),
    fogNight: new THREE.Color(0x121318),
    sunColor: new THREE.Color(0xffc99e),
    groundHemi: 0x2b2d30,
  },
  city: {
    skyDay: new THREE.Color(0x7d8a97),
    skyDusk: new THREE.Color(0x70493c),
    skyNight: new THREE.Color(0x0d121a),
    fogDay: new THREE.Color(0x76828e),
    fogNight: new THREE.Color(0x10151e),
    sunColor: new THREE.Color(0xffe1c2),
    groundHemi: 0x323840,
  },
  desert: {
    skyDay: new THREE.Color(0xe6c38d),
    skyDusk: new THREE.Color(0xc46935),
    skyNight: new THREE.Color(0x171220),
    fogDay: new THREE.Color(0xdfb87e),
    fogNight: new THREE.Color(0x1d1624),
    sunColor: new THREE.Color(0xfff2c2),
    groundHemi: 0x70512d,
  },
  forest: {
    skyDay: new THREE.Color(0x587358),
    skyDusk: new THREE.Color(0x394d3a),
    skyNight: new THREE.Color(0x09140d),
    fogDay: new THREE.Color(0x4f6b50),
    fogNight: new THREE.Color(0x0b1810),
    sunColor: new THREE.Color(0xd9ffbf),
    groundHemi: 0x223620,
  },
  jungle: {
    skyDay: new THREE.Color(0x5ea898),
    skyDusk: new THREE.Color(0x396b5c),
    skyNight: new THREE.Color(0x061a14),
    fogDay: new THREE.Color(0x64a38d),
    fogNight: new THREE.Color(0x081e18),
    sunColor: new THREE.Color(0xe8ffd6),
    groundHemi: 0x1b4222,
  },
  flooded: {
    skyDay: new THREE.Color(0x88b4cc),
    skyDusk: new THREE.Color(0x5a6e82),
    skyNight: new THREE.Color(0x091522),
    fogDay: new THREE.Color(0x91b8cc),
    fogNight: new THREE.Color(0x0c1a2a),
    sunColor: new THREE.Color(0xfff5e0),
    groundHemi: 0x1f495c,
  },
  volcanic: {
    skyDay: new THREE.Color(0x4a2920),
    skyDusk: new THREE.Color(0x732816),
    skyNight: new THREE.Color(0x1a0a08),
    fogDay: new THREE.Color(0x542c20),
    fogNight: new THREE.Color(0x1e0c09),
    sunColor: new THREE.Color(0xff8c4a),
    groundHemi: 0x3b1810,
  },
  canyon: {
    skyDay: new THREE.Color(0x78b6d9),
    skyDusk: new THREE.Color(0xc96438),
    skyNight: new THREE.Color(0x18111c),
    fogDay: new THREE.Color(0xd99268),
    fogNight: new THREE.Color(0x21141c),
    sunColor: new THREE.Color(0xffdfba),
    groundHemi: 0x7c3820,
  },
  swamp: {
    skyDay: new THREE.Color(0x6c7a4e),
    skyDusk: new THREE.Color(0x475232),
    skyNight: new THREE.Color(0x0c140a),
    fogDay: new THREE.Color(0x697848),
    fogNight: new THREE.Color(0x0f180c),
    sunColor: new THREE.Color(0xd8eb9b),
    groundHemi: 0x2a361a,
  },
  highway: {
    skyDay: new THREE.Color(0x9ca4ad),
    skyDusk: new THREE.Color(0x8a5b44),
    skyNight: new THREE.Color(0x0e1218),
    fogDay: new THREE.Color(0x9ca2a8),
    fogNight: new THREE.Color(0x12161d),
    sunColor: new THREE.Color(0xffe9cc),
    groundHemi: 0x3b3e42,
  },
  grassland: {
    skyDay: new THREE.Color(0x7ec2eb),
    skyDusk: new THREE.Color(0xd98c57),
    skyNight: new THREE.Color(0x0b1626),
    fogDay: new THREE.Color(0xa6d2e8),
    fogNight: new THREE.Color(0x101c2c),
    sunColor: new THREE.Color(0xfff6d6),
    groundHemi: 0x4b6b2a,
  },
};

// --- Reusable procedural prop geometries ---
// Tiered pine canopy (owner: 'fix the trees'): 4 overlapping jittered cone tiers, base at y=0, height 1, radius 0.5,
// with baked vertex shading (darker inside/bottom, lighter tips) so trees read as full, natural conifers.
function makePineGeometry() {
  const tiers = [];
  const spec = [[0.50, 0.00, 0.42], [0.41, 0.22, 0.38], [0.31, 0.44, 0.34], [0.20, 0.64, 0.36]];
  for (let t = 0; t < spec.length; t++) {
    const [r, y0, h] = spec[t];
    const g = new THREE.ConeGeometry(r, h, 9, 1, true);
    g.translate(0, y0 + h / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const ang = Math.atan2(p.getZ(i), p.getX(i));
      const jag = 1 + Math.sin(ang * 4 + t * 1.7) * 0.07;
      p.setX(i, p.getX(i) * jag);
      p.setZ(i, p.getZ(i) * jag);
      if (p.getY(i) < y0 + 0.01) p.setY(i, y0 - 0.03); // droop the skirt edge
    }
    g.deleteAttribute('uv');
    tiers.push(g);
  }
  const geo = mergeGeometries(tiers);
  geo.computeVertexNormals();
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const rad = Math.hypot(p.getX(i), p.getZ(i));
    const shade = 0.55 + y * 0.35 + Math.min(1, rad * 2.4) * 0.22;
    col[i * 3] = shade * 0.92; col[i * 3 + 1] = shade; col[i * 3 + 2] = shade * 0.88;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function makeIceRidgeGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.0, 0);
  shape.lineTo(-0.72, 0.58);
  shape.lineTo(-0.28, 0.38);
  shape.lineTo(0.12, 1.0);
  shape.lineTo(0.55, 0.62);
  shape.lineTo(0.85, 0.34);
  shape.lineTo(1.0, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.75,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 1,
  });
  geo.center();
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

function makeTriangularFlagGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.16);
  shape.lineTo(0.52, 0.02);
  shape.lineTo(0, -0.14);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function makePolarHutGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.6, 0);
  shape.lineTo(1.6, 0);
  shape.lineTo(1.6, 1.65);
  shape.lineTo(0, 2.75);
  shape.lineTo(-1.6, 1.65);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 4.4, bevelEnabled: false });
  geo.center();
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

function makeShipHullGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-2.4, 0);
  shape.lineTo(2.4, 0);
  shape.lineTo(3.4, 2.4);
  shape.lineTo(-3.2, 2.4);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 11.5, bevelEnabled: false });
  geo.center();
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

function makeMesaGeometry() {
  const geo = new THREE.CylinderGeometry(0.68, 1.15, 1.0, 7);
  geo.translate(0, 0.5, 0);
  return geo;
}

function makeVolcanicVentGeometry() {
  const geo = new THREE.CylinderGeometry(0.32, 1.15, 1.0, 8, 1, false);
  geo.translate(0, 0.5, 0);
  return geo;
}

export class WorldSystem {
  constructor(scene, route, textures, config) {
    this.scene = scene;
    this.route = route;
    this.textures = textures;
    this.config = config;

    this.chunkLength = 72;
    this.chunkWidth = 180;
    this.chunks = new Map();
    this.activeTheme = config.terrain === 'mixed' ? 'polar' : (config.terrain || 'polar');

    // Dynamic water planes list for gentle wave animation
    this.waterPlanes = [];
    this.swampBubbles = [];
    this.windUniforms = {
      uWindTime: { value: 0 },
      uWindStrength: { value: 0.4 },
      uWindSnap: { value: 0.0 },
    };

    // Dynamic storm-surge / monsoon flood rising water plane
    const floodMat = new THREE.MeshStandardMaterial({
      color: 0x204863,
      roughness: 0.12,
      metalness: 0.58,
      transparent: true,
      opacity: 0.78,
    });
    this.floodPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), floodMat);
    this.floodPlane.rotation.x = -Math.PI / 2;
    this.floodPlane.visible = false;
    this.scene.add(this.floodPlane);
    this.shadowsEnabled = true;

    // Lighting
    this.ambient = new THREE.HemisphereLight(0xb2d0ec, 0x34495e, 0.85);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xfff1dc, 1.85);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 110;
    const d = 22;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.fog = new THREE.FogExp2(0xb8cfe3, 0.017);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0xb8cfe3);

    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);
    this._buildSky();

    // Shared prop geometries (fast instancing)
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.coneGeo = new THREE.ConeGeometry(0.6, 1.8, 6);
    this.coneGeo.translate(0, 0.9, 0);
    this.cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 10);
    this.cylGeo.translate(0, 0.5, 0);
    this.trunkGeo = new THREE.CylinderGeometry(0.12, 0.24, 1.0, 6);
    this.trunkGeo.translate(0, 0.5, 0);
    this.iceRidgeGeo = makeIceRidgeGeometry();
    this.poleGeo = new THREE.CylinderGeometry(0.025, 0.032, 2.25, 6);
    this.poleGeo.translate(0, 1.125, 0);
    this.flagGeo = makeTriangularFlagGeometry();
    this.hutGeo = makePolarHutGeometry();
    this.mastGeo = new THREE.CylinderGeometry(0.06, 0.28, 12.0, 5);
    this.mastGeo.translate(0, 6.0, 0);
    this.shipGeo = makeShipHullGeometry();
    this.mesaGeo = makeMesaGeometry();
    this.ventGeo = makeVolcanicVentGeometry();
    this.sphereGeo = new THREE.SphereGeometry(0.5, 8, 8);
    this.pineGeo = makePineGeometry();
    this._sharedGeos = new Set([
      this.pineGeo, this.boxGeo, this.coneGeo, this.cylGeo, this.trunkGeo, this.iceRidgeGeo,
      this.poleGeo, this.flagGeo, this.hutGeo, this.mastGeo, this.shipGeo,
      this.mesaGeo, this.ventGeo, this.sphereGeo,
    ]);
    this.isInside = false;
    this.quality = 'medium';
    this._tmpColor1 = new THREE.Color();
    this._tmpColor2 = new THREE.Color();
    this._tmpColor3 = new THREE.Color();
    this._tmpColor4 = new THREE.Color();
  }

  setInsideMode(isInside) {
    this.isInside = !!isInside;
  }

  setQuality(quality) {
    this.quality = quality;
    if (quality === 'low') {
      this.sun.castShadow = false;
      if (this.cloudLayers) {
        for (const cl of this.cloudLayers) cl.mesh.visible = false;
      }
    } else if (quality === 'medium') {
      this.sun.castShadow = this.shadowsEnabled;
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      if (this.cloudLayers) {
        for (const cl of this.cloudLayers) cl.mesh.visible = true;
      }
    } else {
      this.sun.castShadow = this.shadowsEnabled;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      if (this.cloudLayers) {
        for (const cl of this.cloudLayers) cl.mesh.visible = true;
      }
    }
  }

  setShadows(enabled) {
    this.shadowsEnabled = !!enabled;
    this.sun.castShadow = this.shadowsEnabled && this.quality !== 'low';
  }

  _applyWindSway(mat, amp = 0.14) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniforms.uWindTime;
      shader.uniforms.uWindStrength = this.windUniforms.uWindStrength;
      shader.uniforms.uWindSnap = this.windUniforms.uWindSnap;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
        uniform float uWindSnap;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayMask = clamp(position.y, 0.0, 2.0);
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instPos = vec3(0.0);
        #endif
        float phase = uWindTime * (1.8 + uWindStrength * 2.4) + instPos.x * 0.25 + instPos.z * 0.25;
        float directionalBend = max(0.0, uWindStrength - 0.85) * 0.52 * swayMask;
        float snapHash = fract(sin(dot(instPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float snapLean = step(0.68, snapHash) * uWindSnap * swayMask * 0.85;
        transformed.x += sin(phase) * ${amp.toFixed(3)} * swayMask * (0.35 + uWindStrength) + directionalBend + snapLean;
        transformed.z += cos(phase * 0.8) * ${(amp * 0.6).toFixed(3)} * swayMask * (0.35 + uWindStrength) + directionalBend * 0.35;
        transformed.y -= snapLean * 0.32;`
      );
    };
    return mat;
  }

  _buildSky() {
    // Atmospheric sky dome shader with Rayleigh horizon gradient & Mie sun scattering
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color(0x5282b8) },
      uHorizonColor: { value: new THREE.Color(0xc8dcf0) },
      uSunColor: { value: new THREE.Color(0xfff1dc) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.5, -0.5).normalize() },
      uSunStrength: { value: 1.0 },
    };
    const skyDomeGeo = new THREE.SphereGeometry(250, 24, 16);
    const skyDomeMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uSunStrength;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.55));
          // Mie sun scattering halo & warm horizon glow
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 8.0) * 0.28 * uSunStrength;
          col += uSunColor * pow(sunAmt, 96.0) * 0.65 * uSunStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    this.skyGroup.add(this.skyDome);

    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8e2, fog: false })
    );
    this.skyGroup.add(this.sunMesh);

    // Sun glare / corona halo sprite
    const glareMat = new THREE.SpriteMaterial({
      map: this.textures.particle,
      color: 0xffe8b5,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sunGlare = new THREE.Sprite(glareMat);
    this.sunGlare.scale.set(46, 46, 1);
    this.skyGroup.add(this.sunGlare);

    // Layered drifting atmospheric cloud decks
    this.cloudLayers = [];
    for (let i = 0; i < 2; i++) {
      const cTex = this.textures.cloudTex.clone();
      cTex.needsUpdate = true;
      cTex.wrapS = THREE.RepeatWrapping;
      cTex.wrapT = THREE.RepeatWrapping;
      cTex.repeat.set(i === 0 ? 3 : 4, i === 0 ? 3 : 4);
      const cGeo = new THREE.PlaneGeometry(420, 420);
      cGeo.rotateX(Math.PI / 2);
      const cMat = new THREE.MeshBasicMaterial({
        map: cTex,
        color: 0xdce8f4,
        transparent: true,
        opacity: i === 0 ? 0.36 : 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      });
      const cMesh = new THREE.Mesh(cGeo, cMat);
      cMesh.position.y = i === 0 ? 58 : 84;
      this.skyGroup.add(cMesh);
      this.cloudLayers.push({ mesh: cMesh, mat: cMat, tex: cTex, speed: i === 0 ? 0.012 : 0.007 });
    }

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xdce8ff, fog: false })
    );
    this.skyGroup.add(this.moonMesh);

    const starCount = 750;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.1 + Math.random() * 0.9);
      const r = 210;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      size: 1.5,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.renderOrder = 0;
    this.skyGroup.add(this.stars);

    // Polar Aurora Borealis ribbons
    this.auroraGroup = new THREE.Group();
    this.auroraRibbons = [];
    const auroraColors = [0x22ff99, 0x38e8ff, 0x9b5de5];
    for (let r = 0; r < 3; r++) {
      const geo = new THREE.PlaneGeometry(250, 48, 36, 4);
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const g = ctx.createLinearGradient(0, 128, 0, 0);
      g.addColorStop(0, 'rgba(34,255,153,0)');
      g.addColorStop(0.28, r === 0 ? 'rgba(34,255,153,0.9)' : r === 1 ? 'rgba(56,232,255,0.82)' : 'rgba(155,93,229,0.72)');
      g.addColorStop(0.7, r === 0 ? 'rgba(56,232,255,0.4)' : 'rgba(155,93,229,0.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      for (let x = 0; x < 256; x += 6) {
        ctx.fillStyle = `rgba(255,255,255,${0.06 + Math.random() * 0.2})`;
        ctx.fillRect(x, 12, 3, 108);
      }
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: auroraColors[r],
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((r - 1) * 28, 62 + r * 10, -140 - r * 14);
      mesh.rotation.x = 0.22;
      this.auroraGroup.add(mesh);
      this.auroraRibbons.push({ mesh, mat, basePos: geo.attributes.position.array.slice(), phase: r * 1.7 });
    }
    this.skyGroup.add(this.auroraGroup);

    // Meteor streak mesh
    this.meteorGroup = new THREE.Group();
    this.meteors = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.25, 16, 5),
        new THREE.MeshBasicMaterial({ color: 0xfff2c6, transparent: true, opacity: 0, fog: false })
      );
      m.rotation.z = 0.85;
      this.meteorGroup.add(m);
      this.meteors.push({ mesh: m, t: i * 1.5 });
    }
    this.skyGroup.add(this.meteorGroup);
    this.meteorShowerTimer = 0;
  }

  // r11: is there sea within [s0, s1] (Earth mode)? Drives the shared ocean's visibility
  earthSeaNear(s0, s1, step = 40) {
    if (this.config.terrain !== 'world' || !this.journey) return false;
    for (let s = s0; s <= s1; s += step) if (this._earthSeaAt(s)) return true;
    return false;
  }

  _earthSeaAt(s) {
    return this.config.terrain === 'world' && this.journey && this.journey.isSeaAtS ? this.journey.isSeaAtS(Math.max(0, s)) : false;
  }

  getThemeAtS(s) {
    if (this.config.terrain === 'world' && this.journey) {
      return this.journey.themeAtS(Math.max(0, s));
    }
    if (this.config.terrain !== 'mixed') {
      return this.config.terrain || 'polar';
    }
    const idx = Math.floor(Math.max(0, s) / 1800) % THEMES.length;
    return THEMES[idx];
  }

  _groundTextureFor(theme) {
    const map = {
      polar: this.textures.groundPolar,
      ash: this.textures.groundAsh,
      city: this.textures.groundCity,
      desert: this.textures.groundDesert,
      forest: this.textures.groundForest,
      jungle: this.textures.groundJungle,
      flooded: this.textures.groundFlooded,
      volcanic: this.textures.groundVolcanic,
      canyon: this.textures.groundCanyon,
      swamp: this.textures.groundSwamp,
      highway: this.textures.groundHighway,
      grassland: this.textures.groundGrassland,
    };
    return map[theme] || this.textures.groundPolar;
  }

  _createChunk(chunkIndex) {
    const sStart = chunkIndex * this.chunkLength;
    const sCenter = sStart + this.chunkLength * 0.5;
    const theme = this.getThemeAtS(sCenter);

    const group = new THREE.Group();
    const disposables = [];
    const chunkWaters = [];
    const chunkBubbles = [];

    const segX = this.quality === 'low' ? 18 : this.quality === 'medium' ? 24 : 36;
    const segZ = this.quality === 'low' ? 12 : this.quality === 'medium' ? 16 : 24;
    const geo = new THREE.PlaneGeometry(this.chunkWidth, this.chunkLength, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const cxCenter = this.route.getCenterX(sCenter);
    const halfW = this.chunkWidth * 0.5;

    for (let i = 0; i < pos.count; i++) {
      // Non-linear X distribution: higher vertex density near the route, LOD further away
      const nx = pos.getX(i) / halfW; // -1..1
      const sign = nx < 0 ? -1 : 1;
      const lx = sign * Math.pow(Math.abs(nx), 1.45) * halfW;
      const lz = pos.getZ(i);
      const wx = cxCenter + lx;
      const wz = -(sCenter - lz);
      const wy = this.route.getHeight(wx, wz, theme);
      pos.setXYZ(i, wx, wy, wz);
      // World-space UVs (texture repeat 8 -> one tile per ~9 m, square, continuous across chunks: no stretched streaks)
      geo.attributes.uv.setXY(i, wx / 72, wz / 72);
    }
    geo.computeVertexNormals();

    const normalMap =
      theme === 'polar'
        ? this.textures.groundSnowNormal
        : theme === 'desert' || theme === 'canyon'
        ? this.textures.groundSandNormal
        : this.textures.groundRockNormal;

    const groundMat = new THREE.MeshStandardMaterial({
      map: this._groundTextureFor(theme),
      normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: theme === 'polar' ? 0.58 : theme === 'volcanic' ? 0.86 : theme === 'flooded' ? 0.45 : 0.92,
      metalness: theme === 'polar' ? 0.08 : theme === 'volcanic' ? 0.16 : 0.03,
    });

    // Multi-layer slope/height texture blending + distance detail fade
    const rockTex = this.textures.groundRock;
    const slopeColorHex =
      theme === 'polar' ? 0x6c8299
      : theme === 'desert' ? 0x9b6d3c
      : theme === 'canyon' ? 0x7c2d18
      : theme === 'volcanic' ? 0x2a1814
      : 0x4b525c;
    groundMat.onBeforeCompile = (shader) => {
      shader.uniforms.uRockMap = { value: rockTex };
      shader.uniforms.uSlopeTint = { value: new THREE.Color(slopeColorHex) };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uRockMap;
          uniform vec3 uSlopeTint;
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float slopeFactor = smoothstep(0.08, 0.36, 1.0 - clamp(vWorldNorm.y, 0.0, 1.0));
          vec2 rockUv = vWorldPos.xz * 0.085;
          vec3 rockCol = texture2D(uRockMap, rockUv).rgb * uSlopeTint * 1.45;
          float camDist = length(vWorldPos - cameraPosition);
          float detailFade = 1.0 - smoothstep(45.0, 130.0, camDist);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, slopeFactor * (0.45 + 0.45 * detailFade));
          // Subtle height shading (valleys slightly darker, ridges slightly brighter)
          float hMod = clamp(0.92 + vWorldPos.y * 0.025, 0.84, 1.12);
          diffuseColor.rgb *= hMod;`
        );
    };

    const terrainMesh = new THREE.Mesh(geo, groundMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
    disposables.push(geo, groundMat);

    const dummy = new THREE.Object3D();
    const pickPos = (seedOffset, minDist, maxDist, fixedSide = 0) => {
      const r1 = hash2(chunkIndex, seedOffset * 3 + 1, 701);
      const r2 = hash2(chunkIndex, seedOffset * 3 + 2, 702);
      const r3 = hash2(chunkIndex, seedOffset * 3 + 3, 703);
      const s = sStart + r1 * this.chunkLength;
      const side = fixedSide !== 0 ? fixedSide : (r2 < 0.5 ? -1 : 1);
      const dist = minDist + Math.pow(r3, 0.8) * (maxDist - minDist);
      const wx = this.route.getCenterX(s) + side * dist;
      const wz = -s;
      const wy = this.route.getHeight(wx, wz, theme);
      return { wx, wy, wz, s, side, r1, r2, r3 };
    };

    if (theme === 'polar') {
      // 1. Sculpted glacial ice ridges with per-instance icy colour variation
      const ridgeMat = new THREE.MeshStandardMaterial({ color: 0xd0e6f7, roughness: 0.36, metalness: 0.16, flatShading: true });
      const instRidges = new THREE.InstancedMesh(this.iceRidgeGeo, ridgeMat, 26);
      instRidges.receiveShadow = true;
      const tmpCol = new THREE.Color();
      for (let i = 0; i < 26; i++) {
        const p = pickPos(i, 14, 78);
        dummy.scale.set(2.4 + p.r3 * 6.5, 1.4 + p.r2 * 4.4, 1.6 + p.r1 * 4.5);
        dummy.position.set(p.wx, p.wy - 0.25, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.15, p.r2 * Math.PI * 2, (p.r3 - 0.5) * 0.15);
        dummy.updateMatrix();
        instRidges.setMatrixAt(i, dummy.matrix);
        tmpCol.setHSL(0.56 + (p.r1 - 0.5) * 0.04, 0.38 + p.r2 * 0.22, 0.78 + p.r3 * 0.16);
        instRidges.setColorAt(i, tmpCol);
      }
      instRidges.instanceMatrix.needsUpdate = true;
      if (instRidges.instanceColor) instRidges.instanceColor.needsUpdate = true;
      group.add(instRidges);
      disposables.push(ridgeMat);

      // (route-marker flags removed at owner request)

      // 3. Polar huts & radio masts
      const hutMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6e, roughness: 0.82, metalness: 0.2 });
      const instHuts = new THREE.InstancedMesh(this.hutGeo, hutMat, 3);
      for (let i = 0; i < 3; i++) {
        const p = pickPos(40 + i, 24, 68);
        dummy.scale.set(1.0 + p.r1 * 0.6, i === 2 ? 0.65 : 1.0 + p.r2 * 0.3, 1.0 + p.r3 * 0.7);
        dummy.position.set(p.wx, p.wy - (i === 2 ? 0.55 : 0.15), p.wz);
        dummy.rotation.set(i === 2 ? 0.18 : 0, p.r2 * Math.PI * 2, i === 2 ? -0.14 : 0);
        dummy.updateMatrix();
        instHuts.setMatrixAt(i, dummy.matrix);
      }
      instHuts.instanceMatrix.needsUpdate = true;
      group.add(instHuts);
      disposables.push(hutMat);

      const mastMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.6 });
      const instMasts = new THREE.InstancedMesh(this.mastGeo, mastMat, 2);
      for (let i = 0; i < 2; i++) {
        const p = pickPos(55 + i, 28, 70, i === 0 ? -1 : 1);
        dummy.scale.set(1, 0.85 + p.r1 * 0.65, 1);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.12, 0, (p.r2 - 0.5) * 0.12);
        dummy.updateMatrix();
        instMasts.setMatrixAt(i, dummy.matrix);
      }
      instMasts.instanceMatrix.needsUpdate = true;
      group.add(instMasts);
      disposables.push(mastMat);
    } else if (theme === 'ash') {
      // Charred dead trees + burnt cars + leaning power pylons
      const charMat = new THREE.MeshStandardMaterial({ color: 0x222427, roughness: 0.95 });
      const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3626, roughness: 0.9, metalness: 0.35 });
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0x3d4248, roughness: 0.75, metalness: 0.55 });
      const instTrunks = new THREE.InstancedMesh(this.trunkGeo, charMat, 32);
      const instBranches = new THREE.InstancedMesh(this.trunkGeo, charMat, 32);
      for (let i = 0; i < 32; i++) {
        const p = pickPos(i, 10, 74);
        const h = 3.5 + p.r3 * 5.0;
        dummy.scale.set(1.2, h, 1.2);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.25, p.r2 * 6.28, (p.r3 - 0.5) * 0.25);
        dummy.updateMatrix();
        instTrunks.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(0.6, h * 0.55, 0.6);
        dummy.position.set(p.wx, p.wy + h * 0.58, p.wz);
        dummy.rotation.set(0.65, p.r2 * 6.28, 0.55);
        dummy.updateMatrix();
        instBranches.setMatrixAt(i, dummy.matrix);
      }
      const instCars = new THREE.InstancedMesh(this.boxGeo, rustMat, 10);
      for (let i = 0; i < 10; i++) {
        const p = pickPos(60 + i, 9, 44);
        dummy.scale.set(1.9, 1.15, 4.1);
        dummy.position.set(p.wx, p.wy + 0.5, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.15, p.r2 * 6.28, (p.r3 - 0.5) * 0.25);
        dummy.updateMatrix();
        instCars.setMatrixAt(i, dummy.matrix);
      }
      const instPylons = new THREE.InstancedMesh(this.mastGeo, pylonMat, 4);
      for (let i = 0; i < 4; i++) {
        const p = pickPos(90 + i, 20, 62, i % 2 === 0 ? -1 : 1);
        dummy.scale.set(1.4, 1.15, 1.4);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.22, p.r2 * 3, (p.r3 - 0.5) * 0.22);
        dummy.updateMatrix();
        instPylons.setMatrixAt(i, dummy.matrix);
      }
      instTrunks.instanceMatrix.needsUpdate = true;
      instBranches.instanceMatrix.needsUpdate = true;
      instCars.instanceMatrix.needsUpdate = true;
      instPylons.instanceMatrix.needsUpdate = true;
      group.add(instTrunks, instBranches, instCars, instPylons);
      disposables.push(charMat, rustMat, pylonMat);
    } else if (theme === 'city') {
      // Ruined tower blocks + overturned buses + concrete rubble + leaning street lamps
      const bldgMat = new THREE.MeshStandardMaterial({ color: 0x4c535c, roughness: 0.9 });
      const busMat = new THREE.MeshStandardMaterial({ color: 0x99582a, roughness: 0.85, metalness: 0.25 });
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.65, metalness: 0.6 });
      const instBldg = new THREE.InstancedMesh(this.boxGeo, bldgMat, 22);
      instBldg.receiveShadow = true;
      for (let i = 0; i < 22; i++) {
        const p = pickPos(i, 15, 76);
        const h = 6 + p.r3 * 22;
        dummy.scale.set(4.5 + p.r1 * 6.5, h, 4.5 + p.r2 * 6.5);
        dummy.position.set(p.wx, p.wy + h * 0.45, p.wz);
        dummy.rotation.set(0, p.r2 * 0.35, (p.r1 - 0.5) * 0.08);
        dummy.updateMatrix();
        instBldg.setMatrixAt(i, dummy.matrix);
      }
      const instBuses = new THREE.InstancedMesh(this.boxGeo, busMat, 8);
      for (let i = 0; i < 8; i++) {
        const p = pickPos(40 + i, 9.5, 34);
        dummy.scale.set(2.4, 2.4, 8.2);
        dummy.position.set(p.wx, p.wy + 1.0, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.15, p.r2 * 6.28, p.r3 > 0.5 ? 1.45 : 0.08);
        dummy.updateMatrix();
        instBuses.setMatrixAt(i, dummy.matrix);
      }
      const instLamps = new THREE.InstancedMesh(this.poleGeo, lampMat, 12);
      for (let i = 0; i < 12; i++) {
        const p = pickPos(70 + i, 7.2, 11.5, i % 2 === 0 ? -1 : 1);
        dummy.scale.set(1.6, 2.5, 1.6);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.25, 0, (p.r2 - 0.5) * 0.28);
        dummy.updateMatrix();
        instLamps.setMatrixAt(i, dummy.matrix);
      }
      instBldg.instanceMatrix.needsUpdate = true;
      instBuses.instanceMatrix.needsUpdate = true;
      instLamps.instanceMatrix.needsUpdate = true;
      group.add(instBldg, instBuses, instLamps);
      disposables.push(bldgMat, busMat, lampMat);
    } else if (theme === 'desert') {
      // Sandstone rock formations + rusted wrecks + dry canal posts
      const sandRockMat = new THREE.MeshStandardMaterial({ color: 0xb5834a, roughness: 0.92, flatShading: true });
      const wreckMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.88, metalness: 0.35 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x8a6d4b, roughness: 0.95 });
      const instRocks = new THREE.InstancedMesh(this.iceRidgeGeo, sandRockMat, 22);
      for (let i = 0; i < 22; i++) {
        const p = pickPos(i, 12, 74);
        dummy.scale.set(2.5 + p.r1 * 6, 1.2 + p.r2 * 3.8, 2.0 + p.r3 * 5);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instRocks.setMatrixAt(i, dummy.matrix);
      }
      const instWrecks = new THREE.InstancedMesh(this.boxGeo, wreckMat, 10);
      for (let i = 0; i < 10; i++) {
        const p = pickPos(40 + i, 10, 52);
        dummy.scale.set(2.2, 1.4, 4.8);
        dummy.position.set(p.wx, p.wy + 0.55, p.wz);
        dummy.rotation.set(0.18, p.r2 * 6.28, -0.22);
        dummy.updateMatrix();
        instWrecks.setMatrixAt(i, dummy.matrix);
      }
      const instPosts = new THREE.InstancedMesh(this.poleGeo, postMat, 12);
      for (let i = 0; i < 12; i++) {
        const p = pickPos(70 + i, 7.5, 16);
        dummy.scale.set(2.2, 0.7 + p.r1 * 0.6, 2.2);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.3, 0, (p.r2 - 0.5) * 0.3);
        dummy.updateMatrix();
        instPosts.setMatrixAt(i, dummy.matrix);
      }
      instRocks.instanceMatrix.needsUpdate = true;
      instWrecks.instanceMatrix.needsUpdate = true;
      instPosts.instanceMatrix.needsUpdate = true;
      group.add(instRocks, instWrecks, instPosts);
      disposables.push(sandRockMat, wreckMat, postMat);
    } else if (theme === 'forest') {
      // Pine forest + low undergrowth + a few dim glowing toadstools
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x302920, roughness: 0.95 });
      const canopyMat = this._applyWindSway(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }), 0.16);
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
      const signMat = new THREE.MeshStandardMaterial({ color: 0xa3b18a, emissive: 0x5f8f4a, emissiveIntensity: 0.35, roughness: 0.7 });
      const instTrunks = new THREE.InstancedMesh(this.trunkGeo, trunkMat, 36);
      const instCanopy = new THREE.InstancedMesh(this.pineGeo, canopyMat, 36);
      const pineCol = new THREE.Color();
      for (let i = 0; i < 36; i++) {
        const p = pickPos(i, 9.5, 76);
        const h = 5.0 + p.r3 * 6.5;
        const lean = (p.r1 - 0.5) * 0.08;
        // Short sturdy trunk (sunk into the ground so it never floats on slopes)
        dummy.scale.set(1.5, h * 0.42, 1.5);
        dummy.position.set(p.wx, p.wy - 0.35, p.wz);
        dummy.rotation.set(lean, p.r2 * 6.28, lean);
        dummy.updateMatrix();
        instTrunks.setMatrixAt(i, dummy.matrix);
        // Full tiered canopy from low on the trunk to the tip
        const cw = h * (0.40 + p.r1 * 0.12);
        dummy.scale.set(cw, h * 0.86, cw);
        dummy.position.set(p.wx, p.wy + h * 0.14, p.wz);
        dummy.rotation.set(lean, p.r2 * 6.28, lean);
        dummy.updateMatrix();
        instCanopy.setMatrixAt(i, dummy.matrix);
        pineCol.setHSL(0.27 + (p.r2 - 0.5) * 0.06, 0.38 + p.r3 * 0.12, 0.17 + p.r1 * 0.07);
        instCanopy.setColorAt(i, pineCol);
      }
      if (instCanopy.instanceColor) instCanopy.instanceColor.needsUpdate = true;
      // Low undergrowth bushes hugging the ground (replaces the old floating signs)
      const instGlow = new THREE.InstancedMesh(this.sphereGeo, glowMat, 22);
      const bushCol = new THREE.Color();
      for (let i = 0; i < 22; i++) {
        const p = pickPos(60 + i, 8.0, 46);
        const w = 1.1 + p.r1 * 1.4;
        dummy.scale.set(w, w * (0.45 + p.r3 * 0.2), w * (0.8 + p.r2 * 0.4));
        dummy.position.set(p.wx, p.wy + 0.05, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instGlow.setMatrixAt(i, dummy.matrix);
        bushCol.setHSL(0.26 + (p.r1 - 0.5) * 0.05, 0.30, 0.12 + p.r3 * 0.05);
        instGlow.setColorAt(i, bushCol);
      }
      if (instGlow.instanceColor) instGlow.instanceColor.needsUpdate = true;
      // Faintly glowing toadstool clusters at a few tree roots (dim, ground level)
      const instSigns = new THREE.InstancedMesh(this.sphereGeo, signMat, 10);
      for (let i = 0; i < 10; i++) {
        const p = pickPos(90 + i, 9.0, 30);
        dummy.scale.set(0.22, 0.10, 0.22);
        dummy.position.set(p.wx, p.wy + 0.04, p.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        instSigns.setMatrixAt(i, dummy.matrix);
      }
      instTrunks.instanceMatrix.needsUpdate = true;
      instCanopy.instanceMatrix.needsUpdate = true;
      instGlow.instanceMatrix.needsUpdate = true;
      instSigns.instanceMatrix.needsUpdate = true;
      group.add(instTrunks, instCanopy, instGlow, instSigns);
      disposables.push(trunkMat, canopyMat, glowMat, signMat);
    } else if (theme === 'jungle') {
      // Overgrown jungle ruins: mossy stone buildings, giant ferns, lush canopies, hanging vines
      const mossStoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5c49, roughness: 0.92, normalMap: this.textures.groundRockNormal });
      const fernMat = this._applyWindSway(new THREE.MeshStandardMaterial({ color: 0x22b358, roughness: 0.72, side: THREE.DoubleSide }), 0.22);
      const vineMat = this._applyWindSway(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }), 0.12);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453220, roughness: 0.95 });

      const instRuins = new THREE.InstancedMesh(this.boxGeo, mossStoneMat, 14);
      const instVines = new THREE.InstancedMesh(this.boxGeo, vineMat, 28);
      for (let i = 0; i < 14; i++) {
        const p = pickPos(i, 12, 62);
        const h = 4.0 + p.r3 * 9.5;
        const w = 3.5 + p.r1 * 4.5;
        dummy.scale.set(w, h, 3.5 + p.r2 * 4.5);
        dummy.position.set(p.wx, p.wy + h * 0.45, p.wz);
        dummy.rotation.set(0, p.r2 * 1.2, (p.r1 - 0.5) * 0.08);
        dummy.updateMatrix();
        instRuins.setMatrixAt(i, dummy.matrix);
        // Hanging vine curtains draped on the ruins
        for (let v = 0; v < 2; v++) {
          dummy.scale.set(0.22, h * 0.85, 0.22);
          dummy.position.set(p.wx + (v === 0 ? -w * 0.45 : w * 0.45), p.wy + h * 0.5, p.wz + 1.5);
          dummy.rotation.set(0, 0, (p.r3 - 0.5) * 0.12);
          dummy.updateMatrix();
          instVines.setMatrixAt(i * 2 + v, dummy.matrix);
        }
      }
      // Giant ferns & jungle palm clusters
      const instFerns = new THREE.InstancedMesh(this.coneGeo, fernMat, 56);
      const instTrunks = new THREE.InstancedMesh(this.trunkGeo, trunkMat, 28);
      for (let i = 0; i < 28; i++) {
        const p = pickPos(30 + i, 8.2, 68);
        const h = 3.2 + p.r3 * 5.2;
        dummy.scale.set(1.5, h, 1.5);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.2, p.r2 * 6.28, (p.r3 - 0.5) * 0.2);
        dummy.updateMatrix();
        instTrunks.setMatrixAt(i, dummy.matrix);

        // Two fanned fern/palm fronds per plant
        for (let f = 0; f < 2; f++) {
          dummy.scale.set(3.2 + p.r1 * 2.0, 1.4 + p.r2 * 1.2, 3.2 + p.r3 * 2.0);
          dummy.position.set(p.wx, p.wy + (f === 0 ? 0.2 : h * 0.78), p.wz);
          dummy.rotation.set(f === 0 ? 0 : Math.PI, p.r2 * 6.28 + f, 0);
          dummy.updateMatrix();
          instFerns.setMatrixAt(i * 2 + f, dummy.matrix);
        }
      }
      instRuins.instanceMatrix.needsUpdate = true;
      instVines.instanceMatrix.needsUpdate = true;
      instFerns.instanceMatrix.needsUpdate = true;
      instTrunks.instanceMatrix.needsUpdate = true;
      group.add(instRuins, instVines, instFerns, instTrunks);
      disposables.push(mossStoneMat, fernMat, vineMat, trunkMat);
    } else if (theme === 'flooded') {
      // Shallow ocean water plane with wave ripples + half-sunk rusted ships + weathered wooden piers
      // (Earth journeys: open sea = deeper colour, no piers; the tank floats)
      const openSea = this._earthSeaAt(sCenter);
      const waterGeo = new THREE.PlaneGeometry(this.chunkWidth, this.chunkLength, 18, 12);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: openSea ? 0x15506a : 0x1b6e84,
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: openSea ? 0.93 : 0.76,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(cxCenter, 0.42, -sCenter);
      // r11: Earth journeys draw the sea with the shared storm ocean instead
      const earthSea = this.config.terrain === 'world';
      if (!earthSea) {
        group.add(waterMesh);
        chunkWaters.push({ mesh: waterMesh, baseY: 0.42, amp: 0.09 });
      }
      disposables.push(waterGeo, waterMat);

      // Half-sunk rusted ship hulls tilted in the shallow sea
      const shipMat = new THREE.MeshStandardMaterial({ color: 0x7c3a24, roughness: 0.85, metalness: 0.4 });
      const instShips = new THREE.InstancedMesh(this.shipGeo, shipMat, 5);
      for (let i = 0; i < 5; i++) {
        const p = pickPos(i, 16, 66);
        dummy.scale.set(1.1 + p.r1 * 0.9, 1.0 + p.r2 * 0.7, 1.1 + p.r3 * 0.9);
        dummy.position.set(p.wx, -0.35, p.wz);
        dummy.rotation.set(0.24, p.r2 * 6.28, (p.r1 < 0.5 ? 1 : -1) * (0.28 + p.r3 * 0.25));
        dummy.updateMatrix();
        instShips.setMatrixAt(i, dummy.matrix);
      }

      // Weathered wooden pier pilings & broken deck planks
      const pierMat = new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.95 });
      const instPilings = new THREE.InstancedMesh(this.cylGeo, pierMat, 28);
      const instDecks = new THREE.InstancedMesh(this.boxGeo, pierMat, 6);
      for (let i = 0; i < 6; i++) {
        const p = pickPos(20 + i, 10, 38);
        dummy.scale.set(2.4, 0.22, 7.5);
        dummy.position.set(p.wx, 1.25, p.wz);
        dummy.rotation.set(0.05, p.r2 * 0.6, (p.r1 - 0.5) * 0.14);
        dummy.updateMatrix();
        instDecks.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 28; i++) {
        const p = pickPos(40 + i, 8, 50);
        dummy.scale.set(0.32, 1.6 + p.r1 * 1.4, 0.32);
        dummy.position.set(p.wx, 0, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.18, 0, (p.r2 - 0.5) * 0.18);
        dummy.updateMatrix();
        instPilings.setMatrixAt(i, dummy.matrix);
      }
      instShips.instanceMatrix.needsUpdate = true;
      instPilings.instanceMatrix.needsUpdate = true;
      instDecks.instanceMatrix.needsUpdate = true;
      if (earthSea) {
        instPilings.dispose();
        instDecks.dispose();
        instShips.dispose();
      } else if (openSea) {
        instShips.count = 2;
        group.add(instShips);
        instPilings.dispose();
        instDecks.dispose();
      } else {
        group.add(instShips, instPilings, instDecks);
      }
      disposables.push(shipMat, pierMat);
    } else if (theme === 'volcanic') {
      // Jagged black basalt spires + glowing lava crack strips + smoking vents
      const basaltMat = new THREE.MeshStandardMaterial({ color: 0x1e1d20, roughness: 0.88, metalness: 0.22, flatShading: true });
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5514 });
      const ventMat = new THREE.MeshStandardMaterial({ color: 0x262122, roughness: 0.92, flatShading: true });

      const instSpires = new THREE.InstancedMesh(this.iceRidgeGeo, basaltMat, 28);
      for (let i = 0; i < 28; i++) {
        const p = pickPos(i, 11, 76);
        dummy.scale.set(2.2 + p.r1 * 5.0, 2.2 + p.r3 * 6.5, 2.0 + p.r2 * 4.5);
        dummy.position.set(p.wx, p.wy - 0.3, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.2, p.r2 * 6.28, (p.r3 - 0.5) * 0.2);
        dummy.updateMatrix();
        instSpires.setMatrixAt(i, dummy.matrix);
      }
      // Glowing molten lava pools / cracks along ground
      const instLava = new THREE.InstancedMesh(this.boxGeo, lavaMat, 18);
      for (let i = 0; i < 18; i++) {
        const p = pickPos(40 + i, 7.5, 58);
        dummy.scale.set(0.45 + p.r1 * 1.4, 0.12, 4.5 + p.r3 * 9.0);
        dummy.position.set(p.wx, p.wy + 0.04, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instLava.setMatrixAt(i, dummy.matrix);
      }
      // Smoking volcanic vents with glowing magma rim
      const instVents = new THREE.InstancedMesh(this.ventGeo, ventMat, 10);
      const instGlowTop = new THREE.InstancedMesh(this.cylGeo, lavaMat, 10);
      for (let i = 0; i < 10; i++) {
        const p = pickPos(70 + i, 12, 54);
        const vh = 1.8 + p.r3 * 2.6;
        dummy.scale.set(1.8 + p.r1 * 1.4, vh, 1.8 + p.r2 * 1.4);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instVents.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(0.9 + p.r1 * 0.6, 0.16, 0.9 + p.r2 * 0.6);
        dummy.position.set(p.wx, p.wy + vh - 0.24, p.wz);
        dummy.updateMatrix();
        instGlowTop.setMatrixAt(i, dummy.matrix);
      }
      instSpires.instanceMatrix.needsUpdate = true;
      instLava.instanceMatrix.needsUpdate = true;
      instVents.instanceMatrix.needsUpdate = true;
      instGlowTop.instanceMatrix.needsUpdate = true;
      group.add(instSpires, instLava, instVents, instGlowTop);
      disposables.push(basaltMat, lavaMat, ventMat);
    } else if (theme === 'canyon') {
      // Tall red mesa rock pillars + terracotta canyon boulders along dry riverbed
      const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb54b28, roughness: 0.92, flatShading: true });
      const boulderMat = new THREE.MeshStandardMaterial({ color: 0x8f3a1e, roughness: 0.94, flatShading: true });
      const instMesas = new THREE.InstancedMesh(this.mesaGeo, mesaMat, 20);
      instMesas.receiveShadow = true;
      for (let i = 0; i < 20; i++) {
        const p = pickPos(i, 16, 76);
        const h = 8 + p.r3 * 18;
        dummy.scale.set(3.2 + p.r1 * 6.5, h, 3.2 + p.r2 * 6.5);
        dummy.position.set(p.wx, p.wy - 0.6, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instMesas.setMatrixAt(i, dummy.matrix);
      }
      const instBoulders = new THREE.InstancedMesh(this.iceRidgeGeo, boulderMat, 26);
      for (let i = 0; i < 26; i++) {
        const p = pickPos(40 + i, 8.5, 42);
        dummy.scale.set(1.2 + p.r1 * 2.5, 0.7 + p.r2 * 1.6, 1.2 + p.r3 * 2.2);
        dummy.position.set(p.wx, p.wy - 0.15, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, 0);
        dummy.updateMatrix();
        instBoulders.setMatrixAt(i, dummy.matrix);
      }
      instMesas.instanceMatrix.needsUpdate = true;
      instBoulders.instanceMatrix.needsUpdate = true;
      group.add(instMesas, instBoulders);
      disposables.push(mesaMat, boulderMat);
    } else if (theme === 'swamp') {
      // Murky green water plane + gnarled dead cypress trees + bubbling toxic gas pods
      const swampWaterGeo = new THREE.PlaneGeometry(this.chunkWidth, this.chunkLength, 12, 8);
      swampWaterGeo.rotateX(-Math.PI / 2);
      const swampWaterMat = new THREE.MeshStandardMaterial({
        color: 0x3b5222,
        roughness: 0.25,
        metalness: 0.18,
        transparent: true,
        opacity: 0.82,
      });
      const swampWater = new THREE.Mesh(swampWaterGeo, swampWaterMat);
      swampWater.position.set(cxCenter, 0.28, -sCenter);
      group.add(swampWater);
      disposables.push(swampWaterGeo, swampWaterMat);
      chunkWaters.push({ mesh: swampWater, baseY: 0.28, amp: 0.03 });

      const deadWoodMat = new THREE.MeshStandardMaterial({ color: 0x383228, roughness: 0.96 });
      const bubbleMat = new THREE.MeshStandardMaterial({
        color: 0xa3e635,
        emissive: 0x65a30d,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        transparent: true,
        opacity: 0.82,
      });
      const instTrees = new THREE.InstancedMesh(this.trunkGeo, deadWoodMat, 34);
      const instBranches = new THREE.InstancedMesh(this.trunkGeo, deadWoodMat, 34);
      for (let i = 0; i < 34; i++) {
        const p = pickPos(i, 9, 72);
        const h = 4.5 + p.r3 * 5.5;
        dummy.scale.set(2.0, h, 2.0);
        dummy.position.set(p.wx, 0.0, p.wz);
        dummy.rotation.set((p.r1 - 0.5) * 0.22, p.r2 * 6.28, (p.r3 - 0.5) * 0.22);
        dummy.updateMatrix();
        instTrees.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(0.75, h * 0.45, 0.75);
        dummy.position.set(p.wx, h * 0.65, p.wz);
        dummy.rotation.set(0.8, p.r2 * 6.28, 0.6);
        dummy.updateMatrix();
        instBranches.setMatrixAt(i, dummy.matrix);
      }
      // Bubbling toxic gas spheres rising from swamp
      for (let i = 0; i < 16; i++) {
        const p = pickPos(60 + i, 6.5, 42);
        const bub = new THREE.Mesh(this.sphereGeo, bubbleMat);
        const r = 0.25 + p.r1 * 0.45;
        bub.scale.set(r, r * 0.7, r);
        bub.position.set(p.wx, 0.26, p.wz);
        group.add(bub);
        chunkBubbles.push({ mesh: bub, phase: p.r2 * 6.28, baseScale: r });
      }
      instTrees.instanceMatrix.needsUpdate = true;
      instBranches.instanceMatrix.needsUpdate = true;
      group.add(instTrees, instBranches);
      disposables.push(deadWoodMat, bubbleMat);
    } else if (theme === 'highway') {
      // Cracked asphalt road ribbon + dashed yellow centerlines + rusted cars + overpass arches + billboards
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
      const instStripes = new THREE.InstancedMesh(this.boxGeo, stripeMat, 14);
      for (let i = 0; i < 14; i++) {
        const s = sStart + (i + 0.5) * (this.chunkLength / 14);
        const wx = this.route.getCenterX(s);
        const wz = -s;
        const wy = this.route.getHeight(wx, wz, theme);
        const slope = this.route.getSlopeX(s);
        dummy.scale.set(0.24, 0.05, 2.4);
        dummy.position.set(wx, wy + 0.06, wz);
        dummy.rotation.set(0, -Math.atan(slope), 0);
        dummy.updateMatrix();
        instStripes.setMatrixAt(i, dummy.matrix);
      }

      // Rusted cars along highway shoulders
      const carMat = new THREE.MeshStandardMaterial({ color: 0x7c3e26, roughness: 0.85, metalness: 0.35 });
      const instCars = new THREE.InstancedMesh(this.boxGeo, carMat, 14);
      for (let i = 0; i < 14; i++) {
        const p = pickPos(20 + i, 7.2, 22);
        dummy.scale.set(1.9, 1.25, 4.3);
        dummy.position.set(p.wx, p.wy + 0.62, p.wz);
        dummy.rotation.set(0, p.r2 * 1.4 - 0.7, 0);
        dummy.updateMatrix();
        instCars.setMatrixAt(i, dummy.matrix);
      }

      // Concrete highway overpass bridge spanning the road (1 per chunk)
      const concMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92 });
      const sBridge = sStart + this.chunkLength * 0.55;
      const bx = this.route.getCenterX(sBridge);
      const bz = -sBridge;
      const by = this.route.getHeight(bx, bz, theme);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 1.35, 5.2), concMat);
      deck.position.set(bx, by + 9.2, bz);
      group.add(deck);
      for (const px of [-11.5, 11.5]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.8, 10.0, 4.4), concMat);
        pier.position.set(bx + px, by + 4.4, bz);
        group.add(pier);
      }
      disposables.push(deck.geometry);

      // Roadside weathered billboards (3 per chunk)
      const boardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.5 });
      const instBoards = new THREE.InstancedMesh(this.boxGeo, boardMat, 3);
      const instLegs = new THREE.InstancedMesh(this.poleGeo, legMat, 3);
      for (let i = 0; i < 3; i++) {
        const p = pickPos(50 + i, 12, 28, i % 2 === 0 ? -1 : 1);
        dummy.scale.set(2.4, 3.2, 2.4);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        instLegs.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(5.4, 2.6, 0.22);
        dummy.position.set(p.wx, p.wy + 6.4, p.wz);
        dummy.rotation.set(0, p.side > 0 ? -0.35 : 0.35, (p.r1 - 0.5) * 0.12);
        dummy.updateMatrix();
        instBoards.setMatrixAt(i, dummy.matrix);
      }
      instStripes.instanceMatrix.needsUpdate = true;
      instCars.instanceMatrix.needsUpdate = true;
      instBoards.instanceMatrix.needsUpdate = true;
      instLegs.instanceMatrix.needsUpdate = true;
      group.add(instStripes, instCars, instBoards, instLegs);
      disposables.push(stripeMat, carMat, concMat, boardMat, legMat);
    } else if (theme === 'grassland') {
      // Tall golden-green grass tufts (with wind sway & colour variation) + farm silos + broken windmills + scarecrows
      const grassMat = this._applyWindSway(new THREE.MeshStandardMaterial({ color: 0x8fb53c, roughness: 0.84 }), 0.24);
      const siloMat = new THREE.MeshStandardMaterial({ color: 0xb0b7bf, roughness: 0.65, metalness: 0.45 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.92 });
      const hatMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 });

      const instGrass = new THREE.InstancedMesh(this.coneGeo, grassMat, 90);
      for (let i = 0; i < 90; i++) {
        const p = pickPos(i, 6.2, 74);
        dummy.scale.set(0.9 + p.r1 * 1.1, 0.55 + p.r3 * 0.85, 0.9 + p.r2 * 1.1);
        dummy.position.set(p.wx, p.wy - 0.05, p.wz);
        dummy.rotation.set(0, p.r2 * 6.28, (p.r1 - 0.5) * 0.25);
        dummy.updateMatrix();
        instGrass.setMatrixAt(i, dummy.matrix);
      }
      // Tall cylindrical farm silos
      const instSilos = new THREE.InstancedMesh(this.cylGeo, siloMat, 4);
      for (let i = 0; i < 4; i++) {
        const p = pickPos(100 + i, 18, 62);
        dummy.scale.set(4.2, 10.5 + p.r3 * 4.0, 4.2);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set(0, 0, (p.r1 - 0.5) * 0.08);
        dummy.updateMatrix();
        instSilos.setMatrixAt(i, dummy.matrix);
      }
      // Broken wooden windmills (tower + tilted cross-blades)
      const instMillTowers = new THREE.InstancedMesh(this.mastGeo, woodMat, 3);
      const instMillBlades = new THREE.InstancedMesh(this.boxGeo, woodMat, 6);
      for (let i = 0; i < 3; i++) {
        const p = pickPos(120 + i, 16, 56, i % 2 === 0 ? -1 : 1);
        dummy.scale.set(2.2, 0.85, 2.2);
        dummy.position.set(p.wx, p.wy - 0.2, p.wz);
        dummy.rotation.set(0, 0, (p.r1 - 0.5) * 0.16);
        dummy.updateMatrix();
        instMillTowers.setMatrixAt(i, dummy.matrix);
        for (let b = 0; b < 2; b++) {
          dummy.scale.set(5.2, 0.35, 0.12);
          dummy.position.set(p.wx, p.wy + 9.2, p.wz + 0.6);
          dummy.rotation.set(0, 0, b * Math.PI * 0.5 + 0.35);
          dummy.updateMatrix();
          instMillBlades.setMatrixAt(i * 2 + b, dummy.matrix);
        }
      }
      // Scarecrows near the road
      const instScarePoles = new THREE.InstancedMesh(this.poleGeo, woodMat, 6);
      const instScareCross = new THREE.InstancedMesh(this.boxGeo, hatMat, 6);
      for (let i = 0; i < 6; i++) {
        const p = pickPos(140 + i, 8, 22);
        dummy.scale.set(1.8, 0.95, 1.8);
        dummy.position.set(p.wx, p.wy - 0.1, p.wz);
        dummy.rotation.set(0, p.r2 * 3, (p.r1 - 0.5) * 0.15);
        dummy.updateMatrix();
        instScarePoles.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(1.4, 0.28, 0.22);
        dummy.position.set(p.wx, p.wy + 1.55, p.wz);
        dummy.rotation.set(0, p.r2 * 3, (p.r1 - 0.5) * 0.15);
        dummy.updateMatrix();
        instScareCross.setMatrixAt(i, dummy.matrix);
      }
      instGrass.instanceMatrix.needsUpdate = true;
      instSilos.instanceMatrix.needsUpdate = true;
      instMillTowers.instanceMatrix.needsUpdate = true;
      instMillBlades.instanceMatrix.needsUpdate = true;
      instScarePoles.instanceMatrix.needsUpdate = true;
      instScareCross.instanceMatrix.needsUpdate = true;
      group.add(instGrass, instSilos, instMillTowers, instMillBlades, instScarePoles, instScareCross);
      disposables.push(grassMat, siloMat, woodMat, hatMat);
    }

    // Earth journeys: a land chunk that reaches the shore still needs its sea
    if (false && theme !== 'flooded' && (this._earthSeaAt(sStart) || this._earthSeaAt(sStart + this.chunkLength))) {
      const seaGeo = new THREE.PlaneGeometry(this.chunkWidth, this.chunkLength, 18, 12);
      seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshStandardMaterial({ color: 0x15506a, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.9 });
      const seaMesh = new THREE.Mesh(seaGeo, seaMat);
      seaMesh.position.set(cxCenter, 0.42, -sCenter);
      group.add(seaMesh);
      disposables.push(seaGeo, seaMat);
      chunkWaters.push({ mesh: seaMesh, baseY: 0.42, amp: 0.09 });
    }

    this.scene.add(group);
    for (const w of chunkWaters) this.waterPlanes.push(w);
    for (const b of chunkBubbles) this.swampBubbles.push(b);
    return {
      index: chunkIndex,
      group,
      disposables,
      chunkWaters,
      chunkBubbles,
      groundMat,
      baseRoughness: groundMat.roughness,
    };
  }

  _disposeChunk(chunk) {
    this.scene.remove(chunk.group);
    for (const w of chunk.chunkWaters || []) {
      const idx = this.waterPlanes.indexOf(w);
      if (idx >= 0) this.waterPlanes.splice(idx, 1);
    }
    for (const b of chunk.chunkBubbles || []) {
      const idx = this.swampBubbles.indexOf(b);
      if (idx >= 0) this.swampBubbles.splice(idx, 1);
    }
    const disposed = new Set();
    for (const d of chunk.disposables) {
      if (d && d.dispose && !disposed.has(d)) {
        d.dispose();
        disposed.add(d);
      }
    }
    chunk.group.traverse((obj) => {
      if (obj.geometry && !this._sharedGeos.has(obj.geometry) && !disposed.has(obj.geometry)) {
        obj.geometry.dispose();
        disposed.add(obj.geometry);
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && m.dispose && !disposed.has(m)) {
            m.dispose();
            disposed.add(m);
          }
        }
      }
    });
  }

  // Route ahead changed (new destination): rebuild only the chunks beyond that point
  invalidateChunksFrom(s) {
    for (const [idx, c] of [...this.chunks.entries()]) {
      if ((idx + 1) * this.chunkLength > s - 130) {
        this._disposeChunk(c);
        this.chunks.delete(idx);
      }
    }
  }

  clearChunks() {
    for (const c of this.chunks.values()) {
      this._disposeChunk(c);
    }
    this.chunks.clear();
    this.waterPlanes = [];
    this.swampBubbles = [];
  }

  update(dt, tankPos, tankS, dayFraction, weather, forceAurora = false) {
    this.activeTheme = this.getThemeAtS(tankS);

    const centerIdx = Math.floor(tankS / this.chunkLength);
    // r13 (owner): shorter draw distance -> fewer chunks generated around the tank
    // Sea-based catamaran engine: ocean.js renders the entire sea surface; no land/road chunks needed.
    if (this.chunks.size > 0) this.clearChunks();
    const t = performance.now() * 0.001;
    this.windUniforms.uWindTime.value = t;
    this.windUniforms.uWindStrength.value = weather ? Math.min(3.2, weather.gustStrength) : 0.35;
    if (this.floodPlane) this.floodPlane.visible = false;

    for (const w of this.waterPlanes) {
      w.mesh.position.y = w.baseY + Math.sin(t * 2.1 + w.mesh.position.z * 0.05) * w.amp;
    }
    for (const b of this.swampBubbles) {
      const p = (t * 0.9 + b.phase) % 1;
      const s = b.baseScale * (0.4 + Math.sin(p * Math.PI) * 1.15);
      b.mesh.scale.set(s, s * 0.7, s);
      b.mesh.position.y = 0.25 + p * 0.22;
    }

    this.skyGroup.position.set(tankPos.x, tankPos.y, tankPos.z);

    const sunAngle = (dayFraction - 0.25) * Math.PI * 2;
    const wCurType = weather && weather.current;
    const isSunrise = wCurType === 'sunrise';
    const isSunset = wCurType === 'sunset';
    const isGolden = isSunrise || isSunset;
    let sunElev = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    // r28 (owner #2): Sunrise / Sunset keep the sun low on the horizon for golden-hour lighting
    if (isGolden) sunElev = isSunrise ? 0.17 : 0.12;

    const skyRadius = 175;
    this.sunMesh.position.set(sunHoriz * skyRadius, sunElev * skyRadius, -70);
    this.sunMesh.visible = sunElev > -0.1;
    if (this.sunGlare) {
      this.sunGlare.position.copy(this.sunMesh.position);
      this.sunGlare.visible = sunElev > -0.05;
    }

    this.moonMesh.position.set(-sunHoriz * skyRadius, -sunElev * skyRadius, -70);
    this.moonMesh.visible = sunElev < 0.15;

    let dayFactor = THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0, 1);
    if (isGolden) dayFactor = Math.max(dayFactor, 0.98);
    const duskFactor = Math.max(0, 1 - Math.abs(sunElev) * 4.5);

    const pal = THEME_PALETTES[this.activeTheme] || THEME_PALETTES.polar;
    const isSummer = weather && weather.current === 'summer';
    const isClear = weather && weather.current === 'clear';
    const isBrightClear = isSummer || isClear;
    const isBrightOpen = isBrightClear || isGolden;
    const nightDark = Math.pow(dayFactor, 0.85);
    const pitchSky = this._tmpColor4.setHex(isBrightOpen ? 0x020714 : 0x010205);
    const daySkyCol = isBrightClear
      ? this._tmpColor3.setHex(isSummer ? 0x1266cc : 0x1e72d0)
      : isGolden
      ? this._tmpColor3.setHex(isSunrise ? 0x7fb9e8 : 0x5f6fb8)
      : pal.skyDay;
    const skyColor = this._tmpColor1.lerpColors(pitchSky, daySkyCol, nightDark);
    if (isGolden) {
      skyColor.lerp(this._tmpColor3.setHex(isSunrise ? 0xffbe8f : 0xff8c5a), 0.22);
    } else {
      skyColor.lerp(pal.skyDusk, duskFactor * (isBrightClear ? 0.36 : 0.48));
    }

    const pitchFog = this._tmpColor3.setHex(isBrightOpen ? 0x040d1e : 0x010306);
    const dayFogCol = isBrightClear
      ? new THREE.Color(isSummer ? 0x7ecdf7 : 0x90d2f5)
      : isGolden
      ? new THREE.Color(isSunrise ? 0xffcf9e : 0xff9f6d)
      : pal.fogDay;
    const fogColor = this._tmpColor2.lerpColors(pitchFog, dayFogCol, nightDark);
    if (isGolden) {
      fogColor.lerp(this._tmpColor3.setHex(isSunrise ? 0xffc08c : 0xff8f5c), 0.25);
    } else {
      fogColor.lerp(pal.skyDusk, duskFactor * (isBrightClear ? 0.30 : 0.38));
    }

    // Weather-specific atmospheric tinting (supports Hurricane Eye, Aftermath sunset, Cat 4-5 darkness)
    const wProf = weather.getProfile();
    const skyParams = weather.getEffectiveSkyParams ? weather.getEffectiveSkyParams() : wProf;
    if (!isBrightClear && skyParams.skyTint) {
      skyColor.lerp(this._tmpColor3.setHex(skyParams.skyTint), skyParams.skyTintStrength || 0.55);
      fogColor.lerp(this._tmpColor3.setHex(skyParams.fogTint || skyParams.skyTint), skyParams.skyTintStrength || 0.62);
    }

    const flash = weather.lightningFlash || 0;
    if (flash > 0) {
      this._tmpColor3.setHex(0xdbeeff);
      skyColor.lerp(this._tmpColor3, flash * 0.78);
      fogColor.lerp(this._tmpColor3, flash * 0.68);
    }

    // Update sky shader dome uniforms
    const activeSunCol = isBrightClear
      ? this._tmpColor3.setHex(isSummer ? 0xfff5d6 : 0xfff8ea)
      : isGolden
      ? this._tmpColor3.setHex(isSunrise ? 0xffdfb8 : 0xffb27a)
      : pal.sunColor;
    if (this.skyUniforms) {
      const zenith = isBrightClear
        ? this._tmpColor4.lerpColors(
            new THREE.Color(0x020612),
            new THREE.Color(isSummer ? 0x0b4eb0 : 0x145cb8),
            nightDark
          )
        : isGolden
        ? this._tmpColor4.lerpColors(
            new THREE.Color(0x0a1020),
            new THREE.Color(isSunrise ? 0x5a97d2 : 0x46519c),
            nightDark
          )
        : this._tmpColor4.copy(skyColor).multiplyScalar(0.62 + dayFactor * 0.22);
      this.skyUniforms.uZenithColor.value.copy(zenith);
      this.skyUniforms.uHorizonColor.value.copy(fogColor);
      this.skyUniforms.uSunColor.value.copy(activeSunCol);
      this.skyUniforms.uSunDir.value.copy(this.sunMesh.position).normalize();
      this.skyUniforms.uSunStrength.value = isBrightClear
        ? THREE.MathUtils.clamp(dayFactor * (isSummer ? 1.45 : 1.28), 0.0, 1.55)
        : isGolden
        ? THREE.MathUtils.clamp(dayFactor * 1.15, 0.0, 1.4)
        : THREE.MathUtils.clamp(dayFactor * (skyParams.sunMult || 1.0), 0.05, 1.4);
    }
    if (this.sunGlare) {
      this.sunGlare.material.color.copy(activeSunCol);
      this.sunGlare.material.opacity = isBrightClear
        ? THREE.MathUtils.clamp(dayFactor * (isSummer ? 0.78 : 0.65), 0, 0.85)
        : isGolden
        ? THREE.MathUtils.clamp(dayFactor * 0.60, 0, 0.75)
        : THREE.MathUtils.clamp(dayFactor * (skyParams.sunMult || 1.0) * 0.42, 0, 0.55);
      this.sunGlare.scale.setScalar(isBrightClear ? (isSummer ? 58 : 50) : isGolden ? 62 : 46);
    }
    // Animate layered cloud decks + lightning-lit clouds!
    if (this.cloudLayers) {
      const cloudBright = 0.12 + dayFactor * 0.78 + flash * 1.35;
      this._tmpColor3.setHex(0xeef6ff);
      for (const cl of this.cloudLayers) {
        cl.tex.offset.x = (cl.tex.offset.x + dt * cl.speed * (0.5 + (weather.gustStrength || 0.3))) % 1;
        cl.tex.offset.y = (cl.tex.offset.y + dt * cl.speed * 0.4) % 1;
        cl.mat.color.copy(fogColor).multiplyScalar(cloudBright * 1.15);
        if (flash > 0.1) {
          cl.mat.color.lerp(this._tmpColor3, flash * 0.65);
        }
      }
    }

    this.scene.background.copy(skyColor);
    this.fog.color.copy(fogColor);
    // r13: a minimum haze hides the nearer edge of the (shorter) generated world;
    // r27d: in Summer / Clear, push light fog far away so the sky and ocean stay crisp and clear!
    if (isBrightOpen) {
      this.fog.density = (isSummer ? 0.0014 : isGolden ? 0.0017 : 0.0020) * (0.85 + (1 - dayFactor) * 0.25);
    } else {
      this.fog.density = Math.max(0.009, (skyParams.fogDensity || wProf.fogDensity) * (0.85 + (1 - dayFactor) * 0.25));
    }

    this.sun.position.set(
      tankPos.x + sunHoriz * 36,
      tankPos.y + Math.max(12, sunElev * 40),
      tankPos.z - 16
    );
    this.sun.target.position.copy(tankPos);
    this.sun.color.copy(activeSunCol);
    // r25: Indoors, ambient/sun light is strongly reduced so room PointLights are the main light source
    // (lights off = dark; only a little daylight through windows/portholes by day).
    // Outside at night: realistically near pitch-black; day remains bright & warm in Summer/Clear.
    const sunMult = skyParams.sunMult || 1.0;
    if (this.isInside) {
      // r28 (owner #1/#2): In Clear / Summer / Sunrise / Sunset daytime the cabin is flooded with
      // strong natural daylight (matching outside) instead of the dim r25 cabin look.
      const bClear = isBrightOpen || weather.current === 'heatwave' ? dayFactor : 0; // r29: lamps are off by day now, so daylight alone has to light every room
      if (this.isBelowDeck) {
        if (bClear > 0.01) {
          this.sun.intensity = dayFactor * 0.55 * sunMult + flash * 0.30;
          this.ambient.intensity = 0.02 + bClear * 2.5 + flash * 0.12;
        } else {
          // Other weathers / night: faint directional daylight through round portholes, very low flat ambient
          this.sun.intensity = dayFactor * 0.05 * sunMult + flash * 0.30;
          this.ambient.intensity = 0.006 + dayFactor * 0.028 + flash * 0.12;
        }
      } else {
        if (bClear > 0.01) {
          this.sun.intensity = dayFactor * (isGolden ? 1.0 : 0.95) * sunMult + flash * 0.55;
          this.ambient.intensity = 0.02 + bClear * 3.0 + flash * 0.18;
        } else {
          // Main deck saloon: directional sunlight through framed windows, low flat ambient so corners stay cozy
          this.sun.intensity = dayFactor * 0.24 * sunMult + flash * 0.55;
          this.ambient.intensity = 0.010 + dayFactor * 0.068 + flash * 0.18;
        }
      }
    } else if (isBrightOpen) {
      let sunI = 0.025 + nightDark * (isSummer ? 2.15 : isClear ? 1.92 : isSunrise ? 1.85 : 1.75) + flash * 2.8;
      let ambI = 0.020 + nightDark * (isSummer ? 0.88 : isClear ? 0.78 : 0.72) + flash * 0.75;
      // r28 (owner #5): tone down the very bright/glowy open-air bridge in bright weather
      if (this.isOnBridge && dayFactor > 0.08) {
        sunI *= 0.52;
        ambI *= 0.56;
      }
      this.sun.intensity = sunI;
      this.ambient.intensity = ambI;
    } else {
      this.sun.intensity = (0.025 + nightDark * 1.455) * sunMult + flash * 2.8;
      this.ambient.intensity = 0.020 + nightDark * 0.68 + flash * 0.75;
    }
    if (isGolden) {
      this.ambient.color.setHex(isSunrise ? 0xffe2c4 : 0xffc79e);
      this.ambient.groundColor.setHex(isSunrise ? 0x2f7388 : 0x35597a);
    } else {
      this.ambient.color.copy(isBrightClear && dayFactor > 0.15 ? this._tmpColor3.setHex(0xbde6ff) : skyColor);
      this.ambient.groundColor.setHex(isBrightClear ? (isSummer ? 0x2b8da0 : 0x267494) : (pal.groundHemi || 0x34495e));
      if (!this.isInside && nightDark < 0.5) {
        this.ambient.groundColor.multiplyScalar(0.06 + nightDark * 1.88);
      }
    }
    // r29: daylight bouncing round a cream-walled cabin is soft and warm, not sea-green
    if (this.isInside && dayFactor > 0.01 && (isBrightOpen || weather.current === 'heatwave')) {
      this.ambient.color.setHex(isGolden ? 0xffe6cc : 0xfff8ee);
      this.ambient.groundColor.setHex(0xb9a78e);
    }
    // r29: lamplight bouncing off the walls, so a lit room is cosy instead of black between the lamps
    else if (this.isInside) {
      const lamp = (this.roomLampLevel == null ? 1 : this.roomLampLevel);
      this.ambient.intensity += lamp * 1.5;
      this.ambient.color.lerp(this._tmpColor3.setHex(0xffdcb4), lamp * 0.85);
      this.ambient.groundColor.lerp(this._tmpColor3.setHex(0x9a7a56), lamp * 0.85);
    }
    // r29: ease the light when stepping through a door on to the open deck, so it does not jump
    if (flash > 0.02 || this._sunEase == null || dt > 0.2) { this._sunEase = this.sun.intensity; this._ambEase = this.ambient.intensity; }
    else {
      const k = 1 - Math.exp(-dt * 7);
      this._sunEase += (this.sun.intensity - this._sunEase) * k; this.sun.intensity = this._sunEase;
      this._ambEase += (this.ambient.intensity - this._ambEase) * k; this.ambient.intensity = this._ambEase;
    }

    // Stars & Polar Aurora Borealis at night (crisp starry sky on clear/summer nights!)
    const nightFactor = THREE.MathUtils.clamp(1 - dayFactor * 1.4, 0, 1);
    // r29 (owner #2): stars only when the sky is actually open. Any rain, storm, snow or fog hides them completely.
    const openSky = (isBrightClear || isGolden) && !(weather.transition && weather.transition.active) && !(weather.rainStreakIntensity > 0.03);
    this._starFade = this._starFade == null ? (openSky ? 1 : 0) : openSky ? Math.min(1, this._starFade + dt * 0.4) : 0;
    this.starMat.opacity = nightFactor * this._starFade * (isBrightClear ? 1.0 : 0.92);
    this.stars.visible = this.starMat.opacity > 0.004;

    const showAurora = (this.activeTheme === 'polar' || forceAurora) && nightFactor > 0.15 && openSky;
    for (const r of this.auroraRibbons) {
      r.mat.opacity = showAurora ? nightFactor * (0.68 + Math.sin(t * 0.7 + r.phase) * 0.18) : 0;
      if (showAurora) {
        const pos = r.mesh.geometry.attributes.position;
        const arr = pos.array;
        for (let i = 0; i < pos.count; i++) {
          const bx = r.basePos[i * 3];
          const by = r.basePos[i * 3 + 1];
          const wave = Math.sin(bx * 0.035 + t * 0.9 + r.phase) * 14 + Math.cos(bx * 0.07 - t * 0.6) * 6;
          arr[i * 3 + 2] = wave;
          arr[i * 3 + 1] = by + Math.sin(bx * 0.04 + t * 0.5 + r.phase) * 4;
        }
        pos.needsUpdate = true;
      }
    }

    if (this.meteorShowerTimer > 0) {
      this.meteorShowerTimer = Math.max(0, this.meteorShowerTimer - dt);
      for (const m of this.meteors) {
        m.t = (m.t + dt * 0.8) % 3.0;
        const p = m.t / 3.0;
        m.mesh.position.set(-120 + p * 260, 115 - p * 85, -150);
        m.mesh.material.opacity = nightFactor * this._starFade * Math.sin(p * Math.PI) * 0.9;
      }
    } else {
      for (const m of this.meteors) m.mesh.material.opacity = 0;
    }
  }
}
