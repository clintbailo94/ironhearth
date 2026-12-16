// r27 (owner #13 & #17): Graceful manifest-driven Background Music + Deck Radio & Saloon TV player.
// Reads assets/audio/music/manifest.json without ever logging console errors if missing or empty.

const MANIFEST_URL = './assets/audio/music/manifest.json';
const TRACK_BASE = './assets/audio/music/';

export class MusicPlayer {
  constructor() {
    this.tracks = [];
    this.manifestLoaded = false;

    // Saved settings
    this.bgmEnabled = true;
    this.bgmVolume = 0.45;
    try {
      const en = localStorage.getItem('ironhearth_music_on');
      if (en === '0' || en === 'false') this.bgmEnabled = false;
      const vol = parseFloat(localStorage.getItem('ironhearth_music_vol'));
      if (Number.isFinite(vol)) this.bgmVolume = Math.max(0, Math.min(1, vol));
    } catch {}

    this.bgmIndex = 0;
    this.bgmAudio = null;
    this._bgmDuck = 1.0;

    // Active media player ('none' | 'radio' | 'tv')
    this.mediaSource = 'none';
    this.mediaIndex = 0;
    this.mediaAudio = null;
    this.mediaPlaying = false;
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
        }
      } catch {
        // Missing or invalid manifest is completely fine — stay silent
      } finally {
        this.manifestLoaded = true;
      }
    })();
    return this._manifestPromise;
  }

  _ensureBgmAudio() {
    if (this.bgmAudio) return this.bgmAudio;
    const a = new Audio();
    a.preload = 'none';
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (this.tracks.length > 0) {
        this.bgmIndex = (this.bgmIndex + 1) % this.tracks.length;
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
    a.volume = 0.55;
    a.addEventListener('ended', () => {
      if (this.mediaPlaying && this.tracks.length > 0) {
        this.mediaIndex = (this.mediaIndex + 1) % this.tracks.length;
        this._playMediaTrack();
      }
    });
    a.addEventListener('error', () => {
      // Silently ignore missing mp3 files
    });
    this.mediaAudio = a;
    return a;
  }

  _playBgmTrack() {
    if (!this.bgmEnabled || this.tracks.length === 0) return;
    const tr = this.tracks[this.bgmIndex % this.tracks.length];
    if (!tr) return;
    const a = this._ensureBgmAudio();
    const src = TRACK_BASE + tr.file;
    if (!a.src.endsWith(tr.file)) a.src = src;
    a.play().catch(() => {});
  }

  _playMediaTrack() {
    if (!this.mediaPlaying || this.tracks.length === 0) return;
    const tr = this.tracks[this.mediaIndex % this.tracks.length];
    if (!tr) return;
    const a = this._ensureMediaAudio();
    a.src = TRACK_BASE + tr.file;
    a.volume = Math.max(0.1, Math.min(0.85, this.bgmVolume * 1.15 + 0.15));
    a.play().catch(() => {});
  }

  getCurrentTrackTitle() {
    if (!this.tracks.length) return 'Ambient Visuals';
    const tr = this.tracks[this.mediaIndex % this.tracks.length];
    return tr ? tr.title || tr.file : 'Ocean Waves';
  }

  setBgmEnabled(on) {
    this.bgmEnabled = !!on;
    try { localStorage.setItem('ironhearth_music_on', this.bgmEnabled ? '1' : '0'); } catch {}
    if (!this.bgmEnabled && this.bgmAudio) {
      this.bgmAudio.pause();
    } else if (this.bgmEnabled && this.tracks.length > 0) {
      this._playBgmTrack();
    }
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try { localStorage.setItem('ironhearth_music_vol', String(this.bgmVolume)); } catch {}
  }

  // Called on first user gesture to load manifest & start serene BGM if enabled
  onUserGesture() {
    this._loadManifest().then(() => {
      if (this.bgmEnabled && this.tracks.length > 0 && (!this.bgmAudio || this.bgmAudio.paused)) {
        this._playBgmTrack();
      }
    });
  }

  // E-key cycle for Deck Radio or Saloon TV: Off -> Play -> Next Track(s) -> Stop
  cycleMedia(source) {
    if (this.mediaSource !== source || !this.mediaPlaying) {
      this.mediaSource = source;
      this.mediaPlaying = true;
      this.mediaIndex = this.tracks.length ? (this.mediaIndex % this.tracks.length) : 0;
      this._playMediaTrack();
      return { playing: true, source, title: this.getCurrentTrackTitle(), action: 'play' };
    }
    // Already playing on this source: advance to next track, or stop after cycling through
    if (this.tracks.length > 1 && this.mediaIndex < this.tracks.length - 1) {
      this.mediaIndex += 1;
      this._playMediaTrack();
      return { playing: true, source, title: this.getCurrentTrackTitle(), action: 'next' };
    }
    this.stopMedia();
    return { playing: false, source, title: '', action: 'stop' };
  }

  stopMedia() {
    this.mediaPlaying = false;
    this.mediaSource = 'none';
    if (this.mediaAudio) {
      try { this.mediaAudio.pause(); } catch {}
    }
  }

  update(dt) {
    // Smoothly duck background music under Deck Radio / Saloon TV
    const targetDuck = this.mediaPlaying ? 0.12 : 1.0;
    this._bgmDuck += (targetDuck - this._bgmDuck) * Math.min(1, dt * 3.5);
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.bgmEnabled ? Math.max(0, Math.min(1, this.bgmVolume * this._bgmDuck)) : 0;
    }
    if (this.mediaAudio && this.mediaPlaying) {
      this.mediaAudio.volume = Math.max(0.1, Math.min(0.85, this.bgmVolume * 1.15 + 0.15));
    }
  }
}
