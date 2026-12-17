// r28 (owner #6 & #7): Graceful manifest-driven Background Music + Deck/Bridge Radio & Saloon TV.
// - Playlists are separated by each track's `use` field (background / radio / tv), so background
//   serene music never overlaps radio/TV recordings.
// - Only ONE audio stream ever plays at a time (media pauses background music fully).
// - E on a playing radio/TV switches it OFF immediately; Next/Stop live in the on-screen media bar.
// - TV and Radio each have their own volume slider and 3D distance attenuation from the player.

const MANIFEST_URL = './assets/audio/music/manifest.json';
const TRACK_BASE = './assets/audio/music/';

// 3D attenuation: full volume within ~1.2 m, smooth falloff with distance, silent past ~14 m
export function spatialGain(distance) {
  if (!Number.isFinite(distance)) return 1;
  if (distance <= 1.2) return 1;
  if (distance >= 14) return 0;
  const fall = 1 / (1 + Math.pow((distance - 1.2) / 1.8, 2));
  const edge = distance > 10 ? Math.max(0, 1 - Math.pow((distance - 10) / 4, 2)) : 1;
  return Math.max(0, Math.min(1, fall * edge));
}

export class MusicPlayer {
  constructor() {
    this.tracks = [];
    this.bgmTracks = [];
    this.radioTracks = [];
    this.tvTracks = [];
    this.manifestLoaded = false;

    // Saved settings
    this.bgmEnabled = true;
    this.bgmVolume = 0.45;
    this.tvVolume = 0.70;
    this.radioVolume = 0.70;
    try {
      const en = localStorage.getItem('ironhearth_music_on');
      if (en === '0' || en === 'false') this.bgmEnabled = false;
      const vol = parseFloat(localStorage.getItem('ironhearth_music_vol'));
      if (Number.isFinite(vol)) this.bgmVolume = Math.max(0, Math.min(1, vol));
      const tv = parseFloat(localStorage.getItem('ironhearth_tv_vol'));
      if (Number.isFinite(tv)) this.tvVolume = Math.max(0, Math.min(1, tv));
      const rd = parseFloat(localStorage.getItem('ironhearth_radio_vol'));
      if (Number.isFinite(rd)) this.radioVolume = Math.max(0, Math.min(1, rd));
    } catch {}

    this.bgmIndex = 0;
    this.bgmAudio = null;
    this._bgmDuck = 1.0;

    // Active media player ('none' | 'radio' | 'tv' | 'bridge')
    this.mediaSource = 'none';
    this.mediaIndex = 0;
    this.mediaAudio = null;
    this.mediaPlaying = false;
    this.mediaVolume = 0;
    this.mediaGain = 1;
    this.mediaDistance = 0;
    this._mediaIndexBySource = { radio: 0, tv: 0, bridge: 0 };
    this._manifestPromise = null;
  }

  async _loadManifest() {
    if (this._manifestPromise) return this._manifestPromise;
    this._manifestPromise = (async () => {
      try {
        const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
        if (!res.ok) {
          this.manifestLoaded = true;
          return;
        }
        const data = await res.json();
        if (data && Array.isArray(data.tracks)) {
          this.tracks = data.tracks.filter((t) => t && typeof t.file === 'string' && t.file.trim().length > 0);
          const byUse = (uses) => this.tracks.filter((t) => Array.isArray(t.use) && t.use.some((u) => uses.includes(u)));
          this.bgmTracks = byUse(['background']);
          this.radioTracks = byUse(['radio']);
          this.tvTracks = byUse(['tv']);
          // Fallback if a manifest omits `use`: treat everything as background only
          if (!this.bgmTracks.length && this.tracks.length) this.bgmTracks = this.tracks.slice();
        }
      } catch {
        // Missing or invalid manifest is completely fine — stay silent
      } finally {
        this.manifestLoaded = true;
      }
    })();
    return this._manifestPromise;
  }

  _playlistFor(source) {
    if (source === 'tv') return this.tvTracks;
    if (source === 'radio' || source === 'bridge') return this.radioTracks;
    return this.bgmTracks;
  }

  _ensureBgmAudio() {
    if (this.bgmAudio) return this.bgmAudio;
    const a = new Audio();
    a.preload = 'none';
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (!this.bgmEnabled || this.mediaPlaying) return;
      if (this.bgmTracks.length > 0) {
        this.bgmIndex = (this.bgmIndex + 1) % this.bgmTracks.length;
        this._playBgmTrack();
      }
    });
    a.addEventListener('error', () => {
      // Silently ignore missing mp3 files
    });
    this.bgmAudio = a;
    return a;
  }

  _ensureMediaAudio() {
    if (this.mediaAudio) return this.mediaAudio;
    const a = new Audio();
    a.preload = 'none';
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (this.mediaPlaying) {
        this.mediaIndex = (this.mediaIndex + 1) % Math.max(1, this._playlistFor(this.mediaSource).length);
        this._playMediaTrack();
      }
    });
    a.addEventListener('error', () => {
      // Silently ignore missing mp3 files
    });
    this.mediaAudio = a;
    return a;
  }

  _pauseBgm() {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      try { this.bgmAudio.pause(); } catch {}
    }
  }

  _resumeBgmIfAllowed() {
    if (!this.bgmEnabled || this.mediaPlaying) return;
    if (this.bgmTracks.length > 0) this._playBgmTrack();
  }

  _playBgmTrack() {
    if (!this.bgmEnabled || this.mediaPlaying || this.bgmTracks.length === 0) return;
    const tr = this.bgmTracks[this.bgmIndex % this.bgmTracks.length];
    if (!tr) return;
    const a = this._ensureBgmAudio();
    const src = TRACK_BASE + tr.file;
    if (!a.src.endsWith(tr.file)) a.src = src;
    try { a.currentTime = a.currentTime; } catch {}
    a.volume = Math.max(0, Math.min(1, this.bgmVolume));
    a.play().catch(() => {});
  }

  _playMediaTrack() {
    if (!this.mediaPlaying) return;
    const list = this._playlistFor(this.mediaSource);
    if (!list.length) return;
    this.mediaIndex = this.mediaIndex % list.length;
    const tr = list[this.mediaIndex];
    if (!tr) return;
    const a = this._ensureMediaAudio();
    // Stop any previous playback before loading the next recording (never overlap)
    try { a.pause(); } catch {}
    a.src = TRACK_BASE + tr.file;
    a.volume = 0; // update() applies the 3D proximity volume immediately
    a.play().catch(() => {});
  }

  getCurrentTrackTitle() {
    const list = this._playlistFor(this.mediaSource);
    if (this.mediaPlaying && list.length) {
      const tr = list[this.mediaIndex % list.length];
      return tr ? tr.title || tr.file : 'Ambient Visuals';
    }
    if (this.bgmEnabled && !this.mediaPlaying && this.bgmTracks.length) {
      const tr = this.bgmTracks[this.bgmIndex % this.bgmTracks.length];
      return tr ? tr.title || tr.file : 'Ocean Waves';
    }
    return '';
  }

  setBgmEnabled(on) {
    this.bgmEnabled = !!on;
    try { localStorage.setItem('ironhearth_music_on', this.bgmEnabled ? '1' : '0'); } catch {}
    if (!this.bgmEnabled) {
      this._pauseBgm();
    } else if (!this.mediaPlaying) {
      this._resumeBgmIfAllowed();
    }
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try { localStorage.setItem('ironhearth_music_vol', String(this.bgmVolume)); } catch {}
    if (this.bgmAudio) this.bgmAudio.volume = this.bgmEnabled && !this.mediaPlaying ? this.bgmVolume : 0;
  }

  setTvVolume(vol) {
    this.tvVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try { localStorage.setItem('ironhearth_tv_vol', String(this.tvVolume)); } catch {}
  }

  setRadioVolume(vol) {
    this.radioVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try { localStorage.setItem('ironhearth_radio_vol', String(this.radioVolume)); } catch {}
  }

  getSourceVolume(source) {
    if (source === 'tv') return this.tvVolume;
    if (source === 'radio' || source === 'bridge') return this.radioVolume;
    return this.bgmVolume;
  }

  // Called on first user gesture to load manifest & start serene BGM if enabled and no media is on
  onUserGesture() {
    this._loadManifest().then(() => {
      if (this.bgmEnabled && !this.mediaPlaying && this.bgmTracks.length > 0 && (!this.bgmAudio || this.bgmAudio.paused)) {
        this._playBgmTrack();
      }
    });
  }

  // E-key toggle for Deck Radio / Bridge Radio / Saloon TV: one press ON, next press OFF
  toggleMedia(source) {
    if (this.mediaPlaying && this.mediaSource === source) {
      this.stopMedia();
      return { playing: false, source, title: '', action: 'stop' };
    }
    // Switching to this source: stop any other media and pause background music
    this._stopMediaAudio();
    this._pauseBgm();
    this.mediaSource = source;
    this.mediaPlaying = true;
    const list = this._playlistFor(source);
    const saved = this._mediaIndexBySource[source] || 0;
    this.mediaIndex = list.length ? saved % list.length : 0;
    this._mediaIndexBySource[source] = this.mediaIndex;
    this.mediaGain = 1;
    this.mediaVolume = this.getSourceVolume(source);
    this._playMediaTrack();
    return { playing: true, source, title: this.getCurrentTrackTitle(), action: 'play' };
  }

  // Backwards-compatible alias (old code called cycleMedia)
  cycleMedia(source) {
    return this.toggleMedia(source);
  }

  nextMedia() {
    if (!this.mediaPlaying) return { playing: false, source: this.mediaSource, title: '', action: 'none' };
    const list = this._playlistFor(this.mediaSource);
    if (list.length > 1) {
      this.mediaIndex = (this.mediaIndex + 1) % list.length;
      this._mediaIndexBySource[this.mediaSource] = this.mediaIndex;
      this._playMediaTrack();
    }
    return { playing: true, source: this.mediaSource, title: this.getCurrentTrackTitle(), action: 'next' };
  }

  _stopMediaAudio() {
    this.mediaPlaying = false;
    if (this.mediaAudio) {
      try { this.mediaAudio.pause(); } catch {}
    }
    this.mediaVolume = 0;
    this.mediaGain = 0;
  }

  stopMedia() {
    this._stopMediaAudio();
    this.mediaSource = 'none';
    this._resumeBgmIfAllowed();
  }

  // One-click silence: stops radio/TV and switches background music off
  stopAllAudio() {
    this.setBgmEnabled(false);
    this.stopMedia();
  }

  getDebugState() {
    const activeElements = [];
    if (this.bgmAudio && !this.bgmAudio.paused) activeElements.push('bgm');
    if (this.mediaAudio && !this.mediaAudio.paused) activeElements.push('media');
    return {
      bgmEnabled: this.bgmEnabled,
      bgmPaused: this.bgmAudio ? this.bgmAudio.paused : true,
      bgmVolume: this.bgmVolume,
      tvVolume: this.tvVolume,
      radioVolume: this.radioVolume,
      mediaSource: this.mediaSource,
      mediaPlaying: this.mediaPlaying,
      mediaPaused: this.mediaAudio ? this.mediaAudio.paused : true,
      mediaIndex: this.mediaIndex,
      mediaVolume: Number((this.mediaAudio ? this.mediaAudio.volume : 0).toFixed(4)),
      mediaGain: Number(this.mediaGain.toFixed(4)),
      mediaDistance: Number(this.mediaDistance.toFixed(3)),
      activeAudioCount: activeElements.length,
      activeAudio: activeElements,
      trackTitle: this.getCurrentTrackTitle(),
    };
  }

  update(dt, listenerWorldPos = null, sourceWorldPos = null) {
    // Only one stream at a time: whenever media is playing, background music stays fully paused
    if (this.mediaPlaying) {
      this._pauseBgm();
    } else if (this.bgmAudio && !this.bgmAudio.paused && !this.bgmEnabled) {
      this._pauseBgm();
    } else if (this.bgmEnabled && !this.mediaPlaying && this.bgmTracks.length && this.bgmAudio && this.bgmAudio.paused) {
      this._playBgmTrack();
    }
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.bgmEnabled && !this.mediaPlaying ? Math.max(0, Math.min(1, this.bgmVolume)) : 0;
    }
    if (this.mediaPlaying) {
      // 3D proximity attenuation from the player's world position to the source's 3D location
      let gain = 1;
      if (listenerWorldPos && sourceWorldPos) {
        this.mediaDistance = listenerWorldPos.distanceTo(sourceWorldPos);
        gain = spatialGain(this.mediaDistance);
      } else {
        this.mediaDistance = 0;
      }
      this.mediaGain = gain;
      this.mediaVolume = this.getSourceVolume(this.mediaSource);
      const targetVol = Math.max(0, Math.min(1, this.mediaVolume * gain));
      if (this.mediaAudio) {
        this.mediaAudio.volume = Math.max(0, Math.min(1, targetVol));
      }
    } else if (this.mediaAudio && !this.mediaAudio.paused) {
      try { this.mediaAudio.pause(); } catch {}
    }
  }
}
