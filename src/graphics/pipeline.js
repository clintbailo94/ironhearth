import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SAOPass } from 'three/addons/postprocessing/SAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

// Per-terrain cinematic colour grading presets (lift / gain / saturation / contrast / vignette)
const TERRAIN_GRADES = {
  polar:     { tint: [0.94, 0.99, 1.06], lift: [-0.012, -0.004, 0.015], sat: 1.06, contrast: 1.06, vig: 0.30, bloom: 0.18 },
  ash:       { tint: [1.00, 0.96, 0.92], lift: [0.008, 0.004, 0.000],   sat: 0.76, contrast: 1.10, vig: 0.38, bloom: 0.22 },
  city:      { tint: [0.95, 0.98, 1.02], lift: [-0.008, -0.004, 0.008], sat: 0.86, contrast: 1.09, vig: 0.36, bloom: 0.28 },
  desert:    { tint: [1.08, 1.01, 0.89], lift: [0.014, 0.005, -0.012],  sat: 1.12, contrast: 1.07, vig: 0.28, bloom: 0.20 },
  forest:    { tint: [0.93, 1.04, 0.95], lift: [-0.006, 0.010, -0.004], sat: 1.04, contrast: 1.08, vig: 0.36, bloom: 0.26 },
  jungle:    { tint: [0.94, 1.06, 0.97], lift: [-0.005, 0.012, 0.004],  sat: 1.14, contrast: 1.06, vig: 0.32, bloom: 0.22 },
  flooded:   { tint: [0.92, 1.01, 1.07], lift: [-0.010, 0.002, 0.016],  sat: 1.02, contrast: 1.07, vig: 0.32, bloom: 0.22 },
  volcanic:  { tint: [1.10, 0.93, 0.86], lift: [0.022, -0.004, -0.010], sat: 1.15, contrast: 1.14, vig: 0.42, bloom: 0.38 },
  canyon:    { tint: [1.09, 0.97, 0.88], lift: [0.016, 0.002, -0.010],  sat: 1.12, contrast: 1.08, vig: 0.30, bloom: 0.20 },
  swamp:     { tint: [0.97, 1.04, 0.88], lift: [0.002, 0.012, -0.010],  sat: 0.94, contrast: 1.09, vig: 0.40, bloom: 0.26 },
  highway:   { tint: [1.02, 0.99, 0.95], lift: [0.004, 0.002, 0.000],   sat: 0.90, contrast: 1.08, vig: 0.34, bloom: 0.22 },
  grassland: { tint: [1.03, 1.03, 0.94], lift: [0.006, 0.008, -0.004],  sat: 1.10, contrast: 1.05, vig: 0.26, bloom: 0.20 },
};

// r27 (owner #16): In-game visual filter packs (Minecraft shader-pack style), saved in localStorage
export const VISUAL_FILTERS = {
  default:     { label: 'Default',     tint: [1.00, 1.00, 1.00], lift: [0.000, 0.000, 0.000], sat: 1.00, contrast: 1.00, vigAdd: 0.00, grain: 0.020, bloomAdd: 0.00, dof: 0.00, sepia: 0.00 },
  cinematic:   { label: 'Cinematic',   tint: [1.03, 0.99, 0.96], lift: [-0.010, -0.008, 0.004], sat: 1.08, contrast: 1.12, vigAdd: 0.14, grain: 0.042, bloomAdd: 0.14, dof: 0.65, sepia: 0.05 },
  warm_sunset: { label: 'Warm Sunset', tint: [1.14, 0.98, 0.82], lift: [0.018, 0.004, -0.014], sat: 1.18, contrast: 1.06, vigAdd: 0.08, grain: 0.022, bloomAdd: 0.12, dof: 0.00, sepia: 0.12 },
  cool_nordic: { label: 'Cool Nordic', tint: [0.88, 0.98, 1.12], lift: [-0.014, 0.000, 0.018], sat: 0.92, contrast: 1.08, vigAdd: 0.06, grain: 0.018, bloomAdd: 0.04, dof: 0.00, sepia: 0.00 },
  vintage:     { label: 'Vintage',     tint: [1.08, 1.00, 0.86], lift: [0.022, 0.014, 0.002], sat: 0.72, contrast: 0.94, vigAdd: 0.18, grain: 0.055, bloomAdd: 0.05, dof: 0.00, sepia: 0.42 },
  noir:        { label: 'Noir (B&W)',  tint: [1.00, 1.00, 1.00], lift: [-0.018, -0.018, -0.018], sat: 0.00, contrast: 1.24, vigAdd: 0.22, grain: 0.052, bloomAdd: 0.02, dof: 0.00, sepia: 0.00 },
  dreamy:      { label: 'Dreamy',      tint: [1.06, 1.02, 1.08], lift: [0.024, 0.018, 0.026], sat: 1.12, contrast: 0.92, vigAdd: 0.04, grain: 0.012, bloomAdd: 0.26, dof: 0.45, sepia: 0.00 },
  vivid:       { label: 'Vivid',       tint: [1.02, 1.02, 1.04], lift: [-0.004, 0.000, 0.004], sat: 1.38, contrast: 1.12, vigAdd: 0.02, grain: 0.015, bloomAdd: 0.08, dof: 0.00, sepia: 0.00 },
};

const GradeVignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uSaturation: { value: 1.05 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.32 },
    uGrain: { value: 0.022 },
    uTime: { value: 0.0 },
    uInteriorWarmth: { value: 0.0 },
    uRainStreaks: { value: 0.0 },
    uFrostVignette: { value: 0.0 },
    uHeatHaze: { value: 0.0 },
    uDof: { value: 0.0 },
    uSepia: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform vec3 uLift;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform float uInteriorWarmth;
    uniform float uRainStreaks;
    uniform float uFrostVignette;
    uniform float uHeatHaze;
    uniform float uDof;
    uniform float uSepia;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      // Subtle shimmering heat haze distortion in heatwave / firestorm / eruption
      if (uHeatHaze > 0.01) {
        float waveX = sin(uv.y * 42.0 + uTime * 6.5) * 0.0022 * uHeatHaze;
        float waveY = cos(uv.x * 36.0 + uTime * 5.2) * 0.0014 * uHeatHaze;
        uv = clamp(uv + vec2(waveX, waveY), 0.001, 0.999);
      }

      vec4 texel = texture2D(tDiffuse, uv);
      vec3 col = texel.rgb;

      // Lightweight edge depth-of-field / soft dreamy blur for Cinematic & Dreamy filter packs
      if (uDof > 0.01) {
        vec2 cOff = uv - 0.5;
        float edgeBlur = smoothstep(0.18, 0.62, length(cOff)) * uDof * 0.0032;
        if (edgeBlur > 0.0002) {
          vec3 b = col * 0.40;
          b += texture2D(tDiffuse, clamp(uv + vec2(edgeBlur, edgeBlur), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(tDiffuse, clamp(uv + vec2(-edgeBlur, edgeBlur), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(tDiffuse, clamp(uv + vec2(edgeBlur, -edgeBlur), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(tDiffuse, clamp(uv + vec2(-edgeBlur, -edgeBlur), 0.001, 0.999)).rgb * 0.15;
          col = b;
        }
      }

      // Distinct warm cozy moody cabin grading inside (2700K dusk) vs cool weather-driven exterior
      vec3 interiorTint = vec3(0.95, 0.87, 0.76);
      vec3 interiorLift = vec3(-0.008, -0.010, -0.014);
      vec3 finalTint = mix(uTint, interiorTint, uInteriorWarmth * 0.82);
      vec3 finalLift = mix(uLift, interiorLift, uInteriorWarmth * 0.82);
      col = col * finalTint + finalLift;

      // Contrast around mid-grey
      col = (col - 0.5) * uContrast + 0.5;

      // Saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Optional warm sepia tone (Vintage / Cinematic)
      if (uSepia > 0.01) {
        vec3 sep = vec3(
          dot(col, vec3(0.393, 0.769, 0.189)),
          dot(col, vec3(0.349, 0.686, 0.168)),
          dot(col, vec3(0.272, 0.534, 0.131))
        );
        col = mix(col, sep, uSepia);
      }

      // Camera lens rain streaks when outside in heavy rain / hurricane
      if (uRainStreaks > 0.01) {
        float colBand = floor(vUv.x * 64.0);
        float dropY = fract(vUv.y * 3.5 + uTime * (1.6 + hash12(vec2(colBand, 1.0)) * 1.4) + hash12(vec2(colBand, 2.0)));
        float streak = smoothstep(0.08, 0.0, abs(fract(vUv.x * 64.0) - 0.5)) * smoothstep(0.35, 0.0, dropY);
        col += vec3(0.14, 0.20, 0.26) * streak * uRainStreaks * 0.65;
      }

      // Cinematic vignette
      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      float vig = smoothstep(0.68, 0.14, dist * (1.0 + uVignette * 1.35));
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Crystalline frost vignette during ice storm / blizzard
      if (uFrostVignette > 0.01) {
        float edge = smoothstep(0.12, 0.52, dist);
        float crystal = hash12(floor(vUv * vec2(260.0, 150.0)));
        col = mix(col, vec3(0.76, 0.90, 1.0), edge * uFrostVignette * (0.42 + crystal * 0.22));
      }

      // Subtle film grain (stronger in shadows like real film)
      float n = hash12(vUv * vec2(1280.0, 720.0) + fract(uTime * 13.7)) - 0.5;
      float shadowMask = mix(1.0, 0.45, clamp(luma, 0.0, 1.0));
      col += n * uGrain * shadowMask;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

export const QUALITY_PRESETS = {
  low: {
    postFx: false,
    sao: false,
    bloom: false,
    bloomHalfRes: true,
    shadows: false,
    shadowSize: 512,
    shadowEvery2ndFrame: true,
    maxPixelRatio: 1.0,
    renderScale: 1.0,
    envIntensity: 0.45,
    anisotropy: 1,
  },
  medium: {
    postFx: true,
    sao: false,
    bloom: true,
    bloomHalfRes: true,
    shadows: true,
    shadowSize: 1024,
    shadowEvery2ndFrame: true,
    maxPixelRatio: 1.25,
    renderScale: 1.0,
    envIntensity: 0.65,
    anisotropy: 4,
  },
  high: {
    postFx: true,
    sao: true,
    bloom: true,
    bloomHalfRes: false,
    shadows: true,
    shadowSize: 2048,
    shadowEvery2ndFrame: false,
    maxPixelRatio: 1.5,
    renderScale: 1.0,
    envIntensity: 0.78,
    anisotropy: 8,
  },
  ultra: {
    postFx: true,
    sao: true,
    bloom: true,
    bloomHalfRes: false,
    shadows: true,
    shadowSize: 2048,
    shadowEvery2ndFrame: false,
    maxPixelRatio: 1.5,
    renderScale: 1.0,
    envIntensity: 0.88,
    anisotropy: 8,
  },
};

export class GraphicsPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    // Renderer PBR & tone mapping defaults
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Procedural HDR-like environment via PMREM + RoomEnvironment for metal/glass reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;
    roomEnv.dispose();

    // Settings state
    this.quality = 'medium';
    this.postFxEnabled = true;
    this.shadowsEnabled = true;
    this.renderScale = 1.0;
    this.targetRenderScale = 1.0;
    this.adaptiveResEnabled = true;
    this.filterName = 'default';
    try {
      const savedFilter = localStorage.getItem('ironhearth_filter');
      if (savedFilter && VISUAL_FILTERS[savedFilter]) this.filterName = savedFilter;
    } catch {}
    this._lowFpsTimer = 0;
    this._highFpsTimer = 0;
    this._shadowFrame = 0;
    this._shadowEvery2ndFrame = true;

    // Current interpolated colour grade
    this._curTint = new THREE.Vector3(1, 1, 1);
    this._curLift = new THREE.Vector3(0, 0, 0);
    this._curSat = 1.05;
    this._curContrast = 1.06;
    this._curVig = 0.30;
    this._curBloom = 0.34;
    this._curInteriorWarmth = 0;

    // Build EffectComposer
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(this.renderer, rt);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Subtle SAO pass (enabled on High/Ultra)
    this.saoPass = new SAOPass(this.scene, this.camera);
    this.saoPass.params.output = SAOPass.OUTPUT.Default;
    this.saoPass.params.saoBias = 0.5;
    this.saoPass.params.saoIntensity = 0.018;
    this.saoPass.params.saoScale = 18;
    this.saoPass.params.saoKernelRadius = 24;
    this.saoPass.params.saoMinResolution = 0.001;
    this.saoPass.params.saoBlur = true;
    this.saoPass.params.saoBlurRadius = 6;
    this.saoPass.params.saoBlurStdDev = 4;
    this.saoPass.params.saoBlurDepthCutoff = 0.01;
    this.saoPass.enabled = false;
    this.composer.addPass(this.saoPass);

    // Selective HDR Bloom (half-res on Medium for speed!)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.22,
      0.35,
      1.45
    );
    this.composer.addPass(this.bloomPass);

    // OutputPass applies renderer's ACESFilmicToneMapping + sRGB conversion
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Colour grade + vignette + subtle film grain (operates in sRGB post-tonemap)
    this.gradePass = new ShaderPass(GradeVignetteGrainShader);
    this.composer.addPass(this.gradePass);

    // FXAA antialiasing pass
    this.fxaaPass = new FXAAPass();
    this.composer.addPass(this.fxaaPass);

    this.applyQuality('medium');
  }

  applyQuality(quality) {
    const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.medium;
    this.quality = quality;
    this.postFxEnabled = preset.postFx;
    this.shadowsEnabled = preset.shadows;
    this.targetRenderScale = preset.renderScale;
    this.renderScale = preset.renderScale;
    this._shadowEvery2ndFrame = !!preset.shadowEvery2ndFrame;
    this._lowFpsTimer = 0;
    this._highFpsTimer = 0;

    this.saoPass.enabled = preset.sao;
    this.bloomPass.enabled = preset.bloom;
    this.scene.environmentIntensity = preset.envIntensity;

    this._applyRendererResolution();
    this._syncShadows();
    return preset;
  }

  setPostFx(enabled) {
    this.postFxEnabled = !!enabled;
  }

  setFilter(name) {
    const valid = VISUAL_FILTERS[name] ? name : 'default';
    this.filterName = valid;
    try { localStorage.setItem('ironhearth_filter', valid); } catch {}
    if (valid !== 'default' && !this.postFxEnabled) {
      this.postFxEnabled = true;
    }
    return valid;
  }

  setShadows(enabled) {
    this.shadowsEnabled = !!enabled;
    this._syncShadows();
  }

  setRenderScale(scale) {
    this.renderScale = THREE.MathUtils.clamp(Number(scale) || 1.0, 0.6, 1.0);
    this.targetRenderScale = this.renderScale;
    this._applyRendererResolution();
  }

  setAdaptiveResolution(enabled) {
    this.adaptiveResEnabled = !!enabled;
    this._lowFpsTimer = 0;
    this._highFpsTimer = 0;
  }

  updateAdaptiveResolution(dt, currentFps, onScaleChanged = null) {
    if (!this.adaptiveResEnabled) return;
    // Phones: go lower, and change rarely - every resize reallocates buffers and causes a hitch.
    const minScale = this.quality === 'low' ? 0.5 : 0.6;
    if (currentFps < 45) {
      this._lowFpsTimer += dt;
      this._highFpsTimer = 0;
      if (this._lowFpsTimer >= 2.5) {
        this._lowFpsTimer = 0;
        if (this.renderScale > minScale + 0.001) {
          this._downSteps = (this._downSteps || 0) + 1;
          this.renderScale = Math.max(minScale, Math.round((this.renderScale - 0.1) * 100) / 100);
          this._applyRendererResolution();
          if (onScaleChanged) onScaleChanged(this.renderScale);
        }
      }
    } else if (currentFps >= 57) {
      this._highFpsTimer += dt;
      this._lowFpsTimer = 0;
      // after bouncing down a few times, stop trying to climb back (avoids resize ping-pong)
      if ((this._downSteps || 0) < 3 && this._highFpsTimer >= 8.0) {
        this._highFpsTimer = 0;
        if (this.renderScale < this.targetRenderScale - 0.01) {
          this.renderScale = Math.min(this.targetRenderScale, Math.round((this.renderScale + 0.1) * 100) / 100);
          this._applyRendererResolution();
          if (onScaleChanged) onScaleChanged(this.renderScale);
        }
      }
    } else {
      this._lowFpsTimer = Math.max(0, this._lowFpsTimer - dt * 0.5);
      this._highFpsTimer = 0;
    }
  }

  _syncShadows() {
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.autoUpdate = !this._shadowEvery2ndFrame;
    this.renderer.shadowMap.needsUpdate = true;
  }

  _applyRendererResolution() {
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    const cappedDpr = Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio, 1.5);
    const dpr = Math.max(0.5, cappedDpr * this.renderScale);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    if (this.bloomPass) {
      const bloomScale = preset.bloomHalfRes ? 0.5 : 1.0;
      const bw = Math.max(1, Math.floor(w * dpr * bloomScale));
      const bh = Math.max(1, Math.floor(h * dpr * bloomScale));
      this.bloomPass.setSize(bw, bh);
    }
    if (this.fxaaPass && this.fxaaPass.material && this.fxaaPass.material.uniforms.resolution) {
      const effW = Math.max(1, Math.floor(w * dpr));
      const effH = Math.max(1, Math.floor(h * dpr));
      this.fxaaPass.material.uniforms.resolution.value.set(1 / effW, 1 / effH);
    }
  }

  onResize() {
    this._applyRendererResolution();
  }

  update(dt, theme, isInside, dayFraction, lightningFlash = 0, muzzleIntensity = 0, weather = null, isOnBridge = false) {
    const g = TERRAIN_GRADES[theme] || TERRAIN_GRADES.polar;
    const rate = Math.min(1, dt * 3.0);

    // Weather-driven cool/warm exterior tinting (cool steel-blue in storms/cold, warm in heat/fire, bright sunny in summer/clear)
    const wCur = weather ? weather.current : 'clear';
    const isSummer = wCur === 'summer';
    const isClear = wCur === 'clear';
    const isSunrise = wCur === 'sunrise';
    const isSunset = wCur === 'sunset';
    const isGolden = isSunrise || isSunset;
    const isBrightClear = isSummer || isClear;
    const isBrightOpen = isBrightClear || isGolden;
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const dayF = THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0, 1);
    const effDayF = isGolden ? Math.max(dayF, 0.98) : dayF;
    const onBridge = !isInside && isOnBridge;
    const brightClearDay = !isInside && isBrightOpen ? effDayF : 0;
    const brightInteriorDay = isInside && (isBrightOpen || wCur === 'heatwave') ? effDayF : 0;

    let wtR = g.tint[0], wtG = g.tint[1], wtB = g.tint[2];
    if (isGolden && effDayF > 0.08) {
      if (isSunrise) { wtR = 1.06; wtG = 1.00; wtB = 0.93; }
      else { wtR = 1.10; wtG = 0.98; wtB = 0.86; }
    } else if (isBrightClear && !isInside && effDayF > 0.15) {
      wtR = isSummer ? 1.03 : 1.01;
      wtG = 1.01;
      wtB = isSummer ? 0.99 : 1.02;
    } else if (wCur === 'blizzard' || wCur === 'snow' || wCur === 'ice_storm' || wCur === 'hurricane' || wCur === 'rain' || wCur === 'thunderstorm' || wCur === 'monsoon_flood') {
      wtR *= 0.94; wtG *= 0.98; wtB *= 1.07;
    } else if (wCur === 'heatwave' || wCur === 'firestorm' || wCur === 'sandstorm' || wCur === 'haboob' || wCur === 'eruption') {
      wtR *= 1.08; wtG *= 0.99; wtB *= 0.88;
    }

    this._curTint.x += (wtR - this._curTint.x) * rate;
    this._curTint.y += (wtG - this._curTint.y) * rate;
    this._curTint.z += (wtB - this._curTint.z) * rate;
    this._curLift.x += (g.lift[0] - this._curLift.x) * rate;
    this._curLift.y += (g.lift[1] - this._curLift.y) * rate;
    this._curLift.z += (g.lift[2] - this._curLift.z) * rate;
    this._curSat += (g.sat - this._curSat) * rate;
    this._curContrast += (g.contrast - this._curContrast) * rate;
    this._curVig += (g.vig - this._curVig) * rate;
    this._curBloom += (g.bloom - this._curBloom) * rate;
    this._curInteriorWarmth += ((isInside ? 1 : 0) - this._curInteriorWarmth) * Math.min(1, dt * 4.0);

    // Night aurora & lights get a touch more bloom; bright polar snow & white interior surfaces stay crisp!
    const nightBoost = THREE.MathUtils.clamp(-sunElev * 1.4, 0, 1) * 0.03; // r13: no glowy night
    const flashBoost = Math.min(0.22, lightningFlash * 0.14 + muzzleIntensity * 0.03);

    const filt = VISUAL_FILTERS[this.filterName] || VISUAL_FILTERS.default;

    // r26: suppress interior bloom so cabin ceiling lamps show crisp fittings & warm falloff, not white blobs
    // r28 (owner #5): also suppress bloom on the open-air bridge so it does not glow/blow out in summer/clear
    this.bloomPass.strength = (isInside || onBridge
      ? 0.035 + flashBoost * 0.4
      : this._curBloom + nightBoost + flashBoost) + filt.bloomAdd;
    const isBrightDaySnow = !isInside && theme === 'polar' && sunElev > 0.05 && !isBrightOpen;
    this.bloomPass.threshold = filt.bloomAdd > 0.12 ? 0.95 : ((isInside || onBridge) ? 2.8 : isBrightDaySnow ? 2.2 : sunElev < 0.05 ? 1.4 : 1.6);

    // Update grade uniforms (combining terrain grade + active visual shader filter pack!)
    const u = this.gradePass.uniforms;
    u.uTint.value.set(this._curTint.x * filt.tint[0], this._curTint.y * filt.tint[1], this._curTint.z * filt.tint[2]);
    u.uLift.value.set(this._curLift.x + filt.lift[0], this._curLift.y + filt.lift[1], this._curLift.z + filt.lift[2]);
    u.uSaturation.value = this._curSat * filt.sat;
    u.uContrast.value = this._curContrast * filt.contrast;
    u.uVignette.value = Math.min(0.75, Math.max(0, this._curVig * (1.0 - 0.55 * brightClearDay) + (isInside ? 0.11 - 0.2 * brightInteriorDay : 0) + filt.vigAdd));
    u.uGrain.value = filt.grain;
    u.uDof.value = filt.dof;
    u.uSepia.value = filt.sepia;
    u.uTime.value = (u.uTime.value + dt) % 100.0;
    u.uInteriorWarmth.value = this._curInteriorWarmth;
    u.uRainStreaks.value = !isInside && weather && !isBrightClear ? (weather.rainStreakIntensity || 0) : 0;
    u.uFrostVignette.value = weather ? (weather.frostIntensity || 0) * (isInside ? 0.45 : 0.9) : 0;
    u.uHeatHaze.value = !isInside && weather ? (weather.heatIntensity || 0) : 0;

    // Lower environment ambient fill & exposure inside so cabin reads as a cozy dim dusk interior (~40% dimmer)
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    // r13 (owner): outside is dimmer overall and properly dark at night (the room-style reflection fill
    // used to stay at full strength all night)
    const lampLvl = this.interiorLampLevel == null ? 1 : this.interiorLampLevel; // r26: low ambient fill indoors so daylight windows & warm lamps drive lighting
    const targetEnv = isInside
      ? preset.envIntensity * (0.006 + 0.032 * dayF + 0.042 * lampLvl + 0.30 * brightInteriorDay)
      : preset.envIntensity * (0.012 + (0.688 + 0.34 * brightClearDay) * Math.pow(dayF, 0.85) * (1 - (onBridge ? 0.62 * brightClearDay : 0)));
    this.scene.environmentIntensity += (targetEnv - this.scene.environmentIntensity) * Math.min(1, dt * 4.0);

    // Exposure adaptation (bright sunlit Summer/Clear daytime; bright Clear/Summer cabin daylight; cozy cabin at night/other weathers)
    const baseOutExp = isBrightDaySnow ? 0.4 : 0.43;
    const clearDayExp = isSummer ? 0.78 : isClear ? 0.72 : isSunrise ? 0.70 : 0.66;
    const targetExp = isInside
      ? THREE.MathUtils.lerp(0.39, 0.84, brightInteriorDay)
      : onBridge
      ? THREE.MathUtils.lerp(baseOutExp, clearDayExp * 0.72, brightClearDay)
      : THREE.MathUtils.lerp(baseOutExp, clearDayExp, brightClearDay);
    this.renderer.toneMappingExposure += (targetExp - this.renderer.toneMappingExposure) * Math.min(1, dt * 3.0);
  }

  render() {
    this.renderer.info.reset();
    if (this.shadowsEnabled && this._shadowEvery2ndFrame) {
      this._shadowFrame = (this._shadowFrame + 1) & 1;
      if (this._shadowFrame === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    if (this.postFxEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
