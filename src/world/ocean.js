import * as THREE from 'three';
import { SL, isSloop } from '../tank/dims.js?v=20261223223119';

// r11: open-sea storm ocean for Earth journeys.
// One camera-following grid with Gerstner swells, crest foam, sky reflection (free CC0 Poly Haven
// storm skies, see tools/build-sky.py), detail ripples (three.js waternormals, MIT) and warm glints
// from the tank's lamps. The same wave sum runs in JS so the tank rides the swell it is drawn on.

export const SEA_LEVEL = 0.42;
const G = 9.81;

export const SEA_STATES = {
  auto:       { label: 'Auto (Matches Weather)', amp: null },
  calm:       { label: 'Calm (Glassy / Summer)', amp: 0.07 },
  gentle:     { label: 'Gentle Swell',           amp: 0.24 },
  moderate:   { label: 'Moderate Seas',          amp: 0.58 },
  rough:      { label: 'Rough Seas',             amp: 1.10 },
  very_rough: { label: 'Very Rough Seas',        amp: 1.80 },
  storm:      { label: 'Storm (Giant Waves)',    amp: 2.70 },
};

// dirX, dirZ, wavelength (m), amplitude (m) at full storm
const WAVES = [
  [1.0, 0.35, 62, 1.15],
  [0.62, 1.0, 37, 0.62],
  [-0.45, 1.0, 23, 0.34],
  [1.0, -0.55, 15, 0.2],
  [0.2, 1.0, 9.5, 0.11],
  [-1.0, 0.3, 6.2, 0.06],
];

function prepWaves(n) {
  return WAVES.slice(0, n).map(([dx, dz, L, A]) => {
    const len = Math.hypot(dx, dz);
    const k = (Math.PI * 2) / L;
    return { dx: dx / len, dz: dz / len, k, c: Math.sqrt(G / k), A };
  });
}

const VERT = /* glsl */ `
  #define NW __NW__
  uniform float uTime;
  uniform float uAmp;
  uniform float uSteep;
  uniform vec4 uW[NW]; // dir.xy, k, A
  uniform float uC[NW];
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeight;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 p = wp.xz;
    vec3 disp = vec3(0.0);
    vec3 n = vec3(0.0, 1.0, 0.0);
    float jac = 1.0;
    for (int i = 0; i < NW; i++) {
      vec2 d = uW[i].xy;
      float k = uW[i].z;
      float A = uW[i].w * uAmp;
      float f = k * (dot(d, p) - uC[i] * uTime);
      float S = sin(f);
      float C = cos(f);
      float Q = uSteep / (k * max(A, 0.001) * float(NW));
      disp.x += Q * A * d.x * C;
      disp.z += Q * A * d.y * C;
      disp.y += A * S;
      float WA = k * A;
      n.x -= d.x * WA * C;
      n.z -= d.y * WA * C;
      n.y -= Q * WA * S;
      jac -= Q * WA * S;
    }
    wp.xyz += disp;
    vWorld = wp.xyz;
    vNormal = n;
    vCrest = 1.0 - jac;
    vHeight = disp.y;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform float uGain;
  uniform sampler2D tNormals;
  uniform sampler2D tSkyDay;
  uniform sampler2D tSkyNight;
  uniform float uNight;
  uniform float uSkyBright;
  uniform float uClearSky;
  uniform float uSummerMix;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHoriz;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform float uSunStrength;
  uniform vec3 uLampA;
  uniform vec3 uLampB;
  uniform vec3 uLampCol;
  uniform float uLamp;
  uniform vec3 uTank;
  uniform vec2 uTankFwd;
  uniform float uTankSpeed;
  uniform float uHullCut;
  uniform vec3 uProf[33];
  uniform vec2 uProfZ;
  uniform float uSmall;
  uniform mat4 uInvTankMat;
  uniform float uFlash;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeight;

  float foamNoiseHull(vec2 p) {
    return texture2D(tNormals, p * 0.11 + uTime * vec2(0.05, -0.03)).b;
  }

  vec3 skyAt(vec3 r) {
    vec2 uv = vec2(atan(r.z, r.x) * 0.15915494 + 0.5, 1.0 - acos(clamp(r.y, -1.0, 1.0)) * 0.31830989);
    vec3 a = texture2D(tSkyDay, uv).rgb;
    vec3 b = texture2D(tSkyNight, uv).rgb;
    vec3 stormSky = mix(a, b, uNight) * uSkyBright;
    if (uClearSky <= 0.001) return stormSky;
    float h = clamp(r.y, 0.0, 1.0);
    vec3 clearSky = mix(uSkyHoriz, uSkyZenith, pow(h, 0.55));
    float sunAmt = max(dot(normalize(r), normalize(uSunDir)), 0.0);
    clearSky += uSunCol * pow(sunAmt, 10.0) * 0.28 * (1.0 - uNight);
    return mix(stormSky, clearSky, uClearSky);
  }

  void main() {
    // r27c: exact 3D boat-local hull cutout — ONLY active while camera is inside the boat (invisible from outside!)
    if (uHullCut > 0.5) {
      vec3 lp = (uInvTankMat * vec4(vWorld, 1.0)).xyz;
      if (uSmall > 0.5) {
        // r31: the sloop's cabin sits below the sea, so cut out the exact shape of her hull (half width, keel line and deck line every 56 cm)
        float f = (lp.z - uProfZ.x) / uProfZ.y * 32.0;
        if (f > 0.0 && f < 32.0) {
          int i = int(floor(f)); vec3 pr = mix(uProf[i], uProf[i + 1], fract(f));
          float t = clamp((lp.y - pr.y) / (pr.z - pr.y), 0.0, 1.0);
          if (lp.y > pr.y + 0.02 && lp.y < pr.z + 0.75 && abs(lp.x) < pr.x * pow(t * (2.0 - t), 0.45) - 0.02) discard;
        }
      } else
      if (abs(lp.x) < 4.58 && lp.z > -7.05 && lp.z < 8.6 && lp.y > -5.0 && lp.y < 4.9) discard;
      if (uSmall < 0.5 && abs(lp.x) < 2.1 && lp.z > -9.6 && lp.z < -7.0 && lp.y > 1.8 && lp.y < 4.9) discard;
    }
    vec3 N = normalize(vNormal);
    vec2 uv1 = vWorld.xz * 0.045 + uTime * vec2(0.021, 0.014);
    vec2 uv2 = vWorld.xz * 0.013 - uTime * vec2(0.011, 0.019);
    vec3 n1 = texture2D(tNormals, uv1).rgb * 2.0 - 1.0;
    vec3 n2 = texture2D(tNormals, uv2).rgb * 2.0 - 1.0;
    vec3 V = normalize(cameraPosition - vWorld);
    float dist = length(cameraPosition - vWorld);
    float detail = (0.45 + uAmp * 0.35) * clamp(1.0 - dist / 260.0, 0.15, 1.0);
    N = normalize(N + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * detail);

    float ndv = max(dot(N, V), 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 refl = skyAt(R);

    // body colour: deep storm teal by day, realistically near pitch-black at night;
    // in Summer / Clear daytime: clear blue-to-turquoise/greenish ocean (lighter near the boat, deeper blue further out)
    float crestH = clamp(vHeight / max(uAmp * 1.6, 0.2) * 0.5 + 0.5, 0.0, 1.0);
    float back = pow(max(dot(V, -normalize(uSunDir + vec3(0.0, 0.4, 0.0))), 0.0), 2.0);
    float daySea = mix(1.0, 0.05, uNight);
    vec3 stormBody = (uDeep + uShallow * (crestH * crestH * (0.55 + back * 0.8)) * (1.0 - uNight * 0.88)) * daySea;
    vec3 body = stormBody;
    if (uClearSky > 0.001) {
      float boatDist = length(vWorld.xz - uTank.xz);
      float nearFactor = 1.0 - smoothstep(10.0, 90.0, boatDist);
      vec3 nearTurq = mix(vec3(0.02, 0.34, 0.44), vec3(0.03, 0.44, 0.48), uSummerMix);
      vec3 farBlue  = mix(vec3(0.01, 0.12, 0.32), vec3(0.01, 0.16, 0.40), uSummerMix);
      vec3 clearBody = mix(farBlue, nearTurq, nearFactor);
      clearBody += vec3(0.04, 0.28, 0.28) * (crestH * (0.45 + back * 0.75)) * (1.0 - uNight);
      clearBody *= daySea;
      body = mix(stormBody, clearBody, uClearSky);
    }
    vec3 col = mix(body, refl, clamp(fres * mix(0.85, 0.68, uClearSky), 0.0, 1.0));

    // sun / moon glitter (extra crisp sparkling highlights in Summer / Clear)
    float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0);
    col += uSunCol * spec * uSunStrength * 2.2;
    if (uClearSky > 0.001) {
      float sparkle = pow(max(dot(R, normalize(uSunDir)), 0.0), 42.0) * (0.35 + 0.65 * clamp(n1.z * 0.5 + 0.5, 0.0, 1.0));
      float glint = pow(max(dot(R, normalize(uSunDir)), 0.0), 340.0);
      col += uSunCol * (sparkle * 0.55 + glint * 3.2) * uSunStrength * uClearSky * (1.0 - uNight);
    }

    // warm lamp glints from the tank (the orange shimmer behind the boat)
    vec3 La = uLampA - vWorld;
    vec3 Lb = uLampB - vWorld;
    float ga = pow(max(dot(R, normalize(La)), 0.0), 26.0) / (1.0 + dot(La, La) * 0.006);
    float gb = pow(max(dot(R, normalize(Lb)), 0.0), 26.0) / (1.0 + dot(Lb, Lb) * 0.006);
    col += uLampCol * (ga + gb) * uLamp * (0.6 + n1.x * 0.4);

    // foam: wave crests + twin catamaran hull wakes
    float foamNoise = clamp(n1.z * 0.5 + n2.z * 0.5, 0.0, 1.0);
    float crest = smoothstep(0.18, 0.75, vCrest + (n1.x + n2.y) * 0.18) * smoothstep(0.0, 0.5, uAmp);
    vec2 rel = vWorld.xz - uTank.xz;
    float along = dot(rel, uTankFwd);
    float signedSide = rel.x * uTankFwd.y - rel.y * uTankFwd.x;
    // r29: one foam ring round the 9 m wide hull, and a wake off each side of the stern
    float sideP = abs(signedSide - mix(3.3, 0.45, uSmall));
    float sideS = abs(signedSide + mix(3.3, 0.45, uSmall));
    float sideH = max(abs(signedSide) - mix(2.7, 0.7, uSmall), 0.0);
    float e = (sideH * sideH) / mix(6.2, 1.35, uSmall) + (along * along) / mix(128.0, 58.0, uSmall);
    float fh = foamNoiseHull(vWorld.xz);
    float ew = e + (fh - 0.5) * 0.5 + n1.y * 0.2;
    float ring = smoothstep(0.45, 0.62, ew) * (1.0 - smoothstep(0.7, 1.08, ew));
    float hull = ring * smoothstep(0.42, 0.8, fh + n2.x * 0.4) * (0.3 + 0.65 * smoothstep(-2.0, 11.0, along));
    float wakeP = smoothstep(mix(9.5, 5.5, uSmall), mix(66.0, 40.0, uSmall), -along) * (1.0 - smoothstep(0.0, mix(0.55, 0.3, uSmall) + abs(along) * mix(0.14, 0.09, uSmall), sideP));
    float wakeS = smoothstep(mix(9.5, 5.5, uSmall), mix(66.0, 40.0, uSmall), -along) * (1.0 - smoothstep(0.0, mix(0.55, 0.3, uSmall) + abs(along) * mix(0.14, 0.09, uSmall), sideS));
    float wake = max(wakeP, wakeS) * (1.0 - smoothstep(38.0, 115.0, -along));
    float churn = clamp(hull * (0.32 + uTankSpeed * 0.35) + wake * uTankSpeed * 0.4 * smoothstep(0.35, 0.8, fh), 0.0, 1.0);
    float foam = clamp(crest * (0.35 + foamNoise * 0.9) + churn * (0.4 + foamNoise), 0.0, 1.0);
    vec3 foamCol = vec3(0.78, 0.86, 0.9) * (0.06 + 0.94 * (1.0 - uNight)) * (0.7 + ndv * 0.3);
    col = mix(col, foamCol, foam * 0.85);

    col += vec3(0.6, 0.75, 1.0) * uFlash * (0.25 + fres * 0.6);
    col *= uGain;

    float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform sampler2D tSkyDay;
  uniform sampler2D tSkyNight;
  uniform float uNight;
  uniform float uSkyBright;
  uniform float uClearSky;
  uniform float uAlpha;
  uniform float uFlash;
  uniform float uGain;
  uniform float uYaw;
  uniform vec3 uFogColor;
  varying vec3 vDir;
  // r29 (owner #2): the night storm photo has a few real stars in a gap in the cloud; keep the darkest of five samples so they vanish
  vec3 nightCloud(sampler2D t, vec2 uv) {
    vec2 d = vec2(0.0016, 0.0032);
    vec3 c = texture2D(t, uv).rgb;
    c = min(c, texture2D(t, uv + vec2(d.x, 0.0)).rgb); c = min(c, texture2D(t, uv - vec2(d.x, 0.0)).rgb);
    c = min(c, texture2D(t, uv + vec2(0.0, d.y)).rgb); c = min(c, texture2D(t, uv - vec2(0.0, d.y)).rgb);
    return c;
  }
  void main() {
    vec3 r = normalize(vDir);
    float a = atan(r.z, r.x) + uYaw;
    vec2 uv = vec2(a * 0.15915494 + 0.5, 1.0 - acos(clamp(r.y, -1.0, 1.0)) * 0.31830989);
    vec3 col = mix(texture2D(tSkyDay, uv).rgb, nightCloud(tSkyNight, uv), uNight) * uSkyBright;
    col += vec3(0.55, 0.7, 1.0) * uFlash * 0.5;
    col *= uGain;
    // melt into the fog at the horizon
    col = mix(uFogColor, col, smoothstep(-0.02, 0.2, r.y));
    gl_FragColor = vec4(col, uAlpha * (1.0 - uClearSky));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Ocean {
  constructor(scene, skyGroup, quality = 'medium') {
    this.scene = scene;
    this.visible = 1; // 100% sea-based catamaran engine: ocean always visible
    this.target = 1;
    this.time = 0;
    this.amp = 0.6;
    this.low = quality === 'low';
    this.waves = prepWaves(this.low ? 4 : 6);

    const loader = new THREE.TextureLoader();
    const suffix = this.low ? '-lo' : '';
    const sky = (name) => {
      const t = loader.load(`assets/sea/${name}${suffix}.jpg`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      return t;
    };
    this.skyDay = sky('sky-day');
    this.skyNight = sky('sky-night');
    this.normals = loader.load('assets/sea/waternormals.jpg');
    this.normals.wrapS = this.normals.wrapT = THREE.RepeatWrapping;

    const NW = this.waves.length;
    this.uniforms = {
      uTime: { value: 0 },
      uAmp: { value: this.amp },
      uSteep: { value: 0.75 },
      uW: { value: this.waves.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.A)) },
      uC: { value: this.waves.map((w) => w.c) },
      uGain: { value: 1 },
      tNormals: { value: this.normals },
      tSkyDay: { value: this.skyDay },
      tSkyNight: { value: this.skyNight },
      uNight: { value: 0 },
      uSkyBright: { value: 1 },
      uClearSky: { value: 0 },
      uSummerMix: { value: 0 },
      uSkyZenith: { value: new THREE.Color(0x1668c4) },
      uSkyHoriz: { value: new THREE.Color(0x90d8fa) },
      uDeep: { value: new THREE.Color(0x021a22) },
      uShallow: { value: new THREE.Color(0x167f74) },
      uSunDir: { value: new THREE.Vector3(0.3, 0.5, -0.8).normalize() },
      uSunCol: { value: new THREE.Color(0xdfe9ff) },
      uSunStrength: { value: 0.4 },
      uLampA: { value: new THREE.Vector3() },
      uLampB: { value: new THREE.Vector3() },
      uLampCol: { value: new THREE.Color(0xffa040) },
      uLamp: { value: 0 },
      uTank: { value: new THREE.Vector3() },
      uTankFwd: { value: new THREE.Vector2(0, -1) },
      uHullCut: { value: 1 },
      uSmall: { value: 0 },
      uProf: { value: Array.from({ length: 33 }, () => new THREE.Vector3()) }, uProfZ: { value: new THREE.Vector2(-9, 17.9) },
      uInvTankMat: { value: new THREE.Matrix4() },
      uTankSpeed: { value: 0 },
      uFlash: { value: 0 },
      uFogColor: { value: new THREE.Color(0x203040) },
      uFogDensity: { value: 0.01 },
    };

    // Grid denser near the centre (camera), sparse towards the fogged horizon
    const seg = this.low ? 110 : 170;
    const half = 330;
    const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      const v = pos.getZ(i);
      const m = Math.max(Math.abs(u), Math.abs(v));
      const scale = m > 0 ? (Math.pow(m, 1.9) * half) / m : 0;
      pos.setXYZ(i, u * scale, 0, v * scale);
    }
    geo.computeBoundingSphere();
    geo.boundingSphere.radius = half * 1.5;

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT.replace('__NW__', String(NW)),
      fragmentShader: FRAG,
      fog: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = true;
    this.mesh.position.y = SEA_LEVEL;
    scene.add(this.mesh);

    // Storm sky dome over the open sea (fades in over the procedural sky)
    this.skyUniforms = {
      tSkyDay: this.uniforms.tSkyDay,
      tSkyNight: this.uniforms.tSkyNight,
      uNight: this.uniforms.uNight,
      uSkyBright: this.uniforms.uSkyBright,
      uClearSky: this.uniforms.uClearSky,
      uFlash: this.uniforms.uFlash,
      uGain: this.uniforms.uGain,
      uFogColor: this.uniforms.uFogColor,
      uAlpha: { value: 0 },
      uYaw: { value: 0 },
    };
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(240, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: SKY_FRAG,
      })
    );
    this.skyDome.renderOrder = -2;
    this.skyDome.visible = true;
    skyGroup.add(this.skyDome);
  }

  // Height and slope of the swell at world (x, z); used to float the tank on the drawn waves
  sample(x, z, out = { y: 0, nx: 0, nz: 0 }) {
    const t = this.time;
    const amp = this.amp * this.visible;
    let y = 0;
    let sx = 0;
    let sz = 0;
    for (const w of this.waves) {
      const f = w.k * (w.dx * x + w.dz * z - w.c * t);
      const A = w.A * amp;
      y += A * Math.sin(f);
      const WA = w.k * A * Math.cos(f);
      sx += w.dx * WA;
      sz += w.dz * WA;
    }
    out.y = SEA_LEVEL + y;
    out.nx = -sx;
    out.nz = -sz;
    return out;
  }

  setVisible(on) {
    this.target = on ? 1 : 0;
  }

  update(dt, o) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    this.visible = 1;
    this.mesh.visible = true;
    this.skyDome.visible = true;
    this.time += dt;
    const u = this.uniforms;
    u.uTime.value = this.time;
    // storm strength from weather or user sea-state override
    const ampTarget = o.storm;
    const rate = o.instant ? 1 : Math.min(1, dt * 0.45);
    this.amp += (ampTarget - this.amp) * rate;
    u.uAmp.value = this.amp * this.visible;
    u.uSteep.value = Math.min(0.88, 0.32 + Math.min(this.amp, 2.5) * 0.22);
    u.uGain.value = o.gain;
    u.uNight.value = o.night;
    u.uSkyBright.value = o.skyBright;
    const clearTarget = o.clearSky != null ? o.clearSky : 0;
    u.uClearSky.value = o.instant ? clearTarget : u.uClearSky.value + (clearTarget - u.uClearSky.value) * Math.min(1, dt * 3.0);
    if (o.summerMix != null) u.uSummerMix.value = o.summerMix;
    if (o.skyZenith) u.uSkyZenith.value.copy(o.skyZenith);
    if (o.skyHoriz) u.uSkyHoriz.value.copy(o.skyHoriz);
    if (o.sunCol) u.uSunCol.value.copy(o.sunCol);
    u.uSunDir.value.copy(o.sunDir);
    u.uSunStrength.value = o.sunStrength;
    u.uFlash.value = o.flash;
    u.uFogColor.value.copy(o.fogColor);
    u.uFogDensity.value = o.fogDensity * (u.uClearSky.value > 0.5 ? 0.45 : 0.55);
    u.uTank.value.copy(o.tankPos);
    u.uTankFwd.value.set(o.tankFwd.x, o.tankFwd.z).normalize();
    u.uTankSpeed.value = Math.min(1, o.tankSpeed / 3.6);
    u.uSmall.value = isSloop() ? 1 : 0;
    if (isSloop() && this._profOf !== SL.beam) { // r32: read the shape of whichever small boat is in the water
      this._profOf = SL.beam; u.uProfZ.value.set(SL.bow, SL.stern - SL.bow);
      u.uProf.value.forEach((v, i) => { const z = SL.bow + ((SL.stern - SL.bow) * i) / 32; v.set(SL.beam(z), SL.bottom(z), SL.deckY(z)); });
    }
    u.uHullCut.value = o.hullCut != null ? o.hullCut : 1;
    if (o.invTankMat) u.uInvTankMat.value.copy(o.invTankMat);
    u.uLampA.value.copy(o.lampA);
    u.uLampB.value.copy(o.lampB);
    u.uLamp.value = o.lamp;
    // the grid follows the camera, snapped so the waves don't swim
    this.mesh.position.set(Math.round(o.camPos.x / 4) * 4, SEA_LEVEL, Math.round(o.camPos.z / 4) * 4);
    this.skyUniforms.uAlpha.value = Math.min(1, this.visible * 1.2);
    this.skyDome.visible = u.uClearSky.value < 0.98;
  }
}
