// r12: Sign in with Google + cloud save.
// The save file lives in the player's own Google Drive, in the hidden app folder
// (appDataFolder) that only Ironhearth can see. No server of ours is involved.

const CLIENT_ID = '380853599591-154kc9bs4ao55lmc16onb9d1racvdn4g.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE_NAME = 'ironhearth-save.json';
const LINK_KEY = 'ironhearth_google_link';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

function savedAtOf(raw) {
  try {
    return JSON.parse(raw).savedAt || 0;
  } catch {
    return 0;
  }
}

export class CloudSave {
  /**
   * @param {object} cb
   *  getLocalRaw(): string|null   current local save JSON
   *  setLocalRaw(raw)             replace the local save with the cloud copy
   *  preferLocal(): boolean       true while a game is running (never overwrite it)
   *  onCloudLoaded()              a newer cloud save was copied in
   *  onMessage(text)              short status note for the game log
   */
  constructor(cb) {
    this.cb = cb;
    this.token = null;
    this.expiresAt = 0;
    this.fileId = null;
    this.lastSync = 0;
    this.busy = false;
    this.error = '';
    this.tokenClient = null;
    try {
      this.link = JSON.parse(localStorage.getItem(LINK_KEY) || 'null');
    } catch {
      this.link = null;
    }
    this.boxes = [...document.querySelectorAll('[data-gacct]')];
    for (const box of this.boxes) {
      box.innerHTML =
        '<span class="gacct-text"></span>' +
        '<span class="gacct-btns">' +
        '<button type="button" class="gacct-btn gacct-in"><span class="g-logo">G</span><span class="gacct-in-label">Sign in with Google</span></button>' +
        '<button type="button" class="gacct-btn gacct-out">Sign out</button>' +
        '</span>';
      box.querySelector('.gacct-in').addEventListener('click', () => this.signIn());
      box.querySelector('.gacct-out').addEventListener('click', () => this.signOut());
    }
    this._loadGis();
    this.render();
  }

  get connected() {
    return !!this.token && Date.now() < this.expiresAt;
  }

  _loadGis() {
    if (window.google?.accounts?.oauth2) return this._initClient();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => this._initClient();
    s.onerror = () => {
      this.error = 'Google sign-in could not load (offline?).';
      this.render();
    };
    document.head.appendChild(s);
  }

  _initClient() {
    if (this.tokenClient || !window.google?.accounts?.oauth2) return;
    this.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (resp) => this._onToken(resp),
      error_callback: (err) => {
        this.busy = false;
        this.error = err?.type === 'popup_closed' ? '' : 'Sign-in was cancelled or blocked.';
        this.render();
      },
    });
    this.render();
  }

  signIn() {
    if (!this.tokenClient) {
      this.error = 'Google sign-in is still loading. Try again in a moment.';
      this.render();
      this._loadGis();
      return;
    }
    this.error = '';
    this.busy = true;
    this.render();
    // Returning players skip the consent screen
    this.tokenClient.requestAccessToken({ prompt: this.link ? '' : 'consent' });
  }

  signOut() {
    const t = this.token;
    this.token = null;
    this.expiresAt = 0;
    this.fileId = null;
    this.link = null;
    this.error = '';
    try {
      localStorage.removeItem(LINK_KEY);
    } catch {
      // ignore
    }
    if (t && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(t, () => {});
    this.cb.onMessage?.('Signed out of Google. Your journey is still saved on this device.');
    this.render();
  }

  async _onToken(resp) {
    if (!resp || resp.error || !resp.access_token) {
      this.busy = false;
      this.error = 'Google sign-in failed. Please try again.';
      this.render();
      return;
    }
    this.token = resp.access_token;
    this.expiresAt = Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
    try {
      const about = await this._api(`${API}/about?fields=user(displayName,emailAddress)`);
      const u = about.user || {};
      this.link = { name: u.displayName || u.emailAddress || 'Google account' };
      localStorage.setItem(LINK_KEY, JSON.stringify(this.link));
    } catch {
      if (!this.link) this.link = { name: 'Google account' };
    }
    await this.sync();
    this.cb.onSignedIn?.();
  }

  async _api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: { Authorization: `Bearer ${this.token}`, ...(opts.headers || {}) },
    });
    if (res.status === 401) {
      this.token = null;
      this.render();
      throw new Error('auth');
    }
    if (!res.ok) throw new Error(`drive ${res.status}`);
    const type = res.headers.get('content-type') || '';
    return type.includes('json') ? res.json() : res.text();
  }

  async _findFile() {
    if (this.fileId) return this.fileId;
    const q = encodeURIComponent(`name='${FILE_NAME}'`);
    const list = await this._api(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
    this.fileId = list.files && list.files[0] ? list.files[0].id : null;
    return this.fileId;
  }

  /** Newest save wins: pull the cloud copy if it is newer, otherwise push ours. */
  async sync() {
    if (!this.connected) return;
    this.busy = true;
    this.render();
    try {
      const id = await this._findFile();
      const local = this.cb.getLocalRaw();
      let cloud = null;
      if (id) cloud = await this._api(`${API}/files/${id}?alt=media`, { headers: { Accept: 'application/json' } });
      if (cloud && typeof cloud !== 'string') cloud = JSON.stringify(cloud);
      const cloudAt = cloud ? savedAtOf(cloud) : 0;
      const localAt = local ? savedAtOf(local) : 0;
      if (cloud && cloudAt > localAt && !this.cb.preferLocal()) {
        this.cb.setLocalRaw(cloud);
        this.cb.onCloudLoaded?.();
        this.cb.onMessage?.('Loaded your journey from Google.');
      } else if (local && localAt !== cloudAt) {
        await this._upload(local);
      }
      this.lastSync = Date.now();
      this.error = '';
    } catch (e) {
      if (e.message !== 'auth') this.error = 'Could not reach Google Drive. Will retry.';
    }
    this.busy = false;
    this.render();
  }

  async _upload(raw, keepalive = false) {
    const id = await this._findFile();
    if (id) {
      await this._api(`${UPLOAD}/files/${id}?uploadType=media`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: raw,
        keepalive,
      });
    } else {
      const boundary = 'ironhearth' + Math.random().toString(36).slice(2);
      const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
      const body =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
        `--${boundary}\r\nContent-Type: application/json\r\n\r\n${raw}\r\n--${boundary}--`;
      const made = await this._api(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      });
      this.fileId = made.id;
    }
  }

  /** Push the current local save to Google (no-op when not connected). */
  async push(keepalive = false) {
    if (!this.connected || this.busy) return false;
    const raw = this.cb.getLocalRaw();
    if (!raw) return false;
    // keepalive bodies are capped at 64 KB by browsers
    const ka = keepalive && raw.length < 60000;
    this.busy = true;
    try {
      await this._upload(raw, ka);
      this.lastSync = Date.now();
      this.error = '';
      return true;
    } catch (e) {
      if (e.message !== 'auth') this.error = 'Cloud save failed. Will retry.';
      return false;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  render() {
    const linked = !!this.link;
    const ok = this.connected;
    let text;
    if (!linked) text = 'Sign in to keep your journey safe and carry on from any device.';
    else if (ok) {
      const when = this.lastSync ? new Date(this.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      text = `☁ Saving to Google as ${this.link.name}${when ? ` · synced ${when}` : ''}`;
    } else text = `☁ Google: ${this.link.name}. Tap Sync to load and save your journey.`;
    if (this.busy) text = '☁ Talking to Google…';
    if (this.error) text = this.error;
    for (const box of this.boxes) {
      box.querySelector('.gacct-text').textContent = text;
      const inBtn = box.querySelector('.gacct-in');
      inBtn.classList.toggle('hidden', ok);
      inBtn.disabled = this.busy;
      box.querySelector('.gacct-in-label').textContent = linked ? 'Sync with Google' : 'Sign in with Google';
      box.querySelector('.gacct-out').classList.toggle('hidden', !linked);
      box.classList.toggle('is-linked', ok);
    }
  }
}
