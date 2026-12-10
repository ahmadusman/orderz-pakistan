// Shared Web Audio order-alarm engine.
//
// Extracted from useKitchenAlert.js (Pass E) so the Vendor Dashboard and the
// Kitchen Display use ONE alarm implementation rather than two. Synthesises
// tones via the Web Audio API — no external sound files. Sound settings
// (volume, preset, repeat interval, repeat-until-ack, master enable) persist
// in localStorage and are shared by every consumer.

const SETTINGS_KEY = 'orderAlarmSettings';
export const DEFAULT_SETTINGS = {
  enabled: true,
  volume: 0.6,
  sound: 'chime',
  repeatInterval: 4,   // seconds between repeats when looping
  repeatUntilAck: true,
};

let settings = loadSettings();
const listeners = new Set();

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...s };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}

export function getSettings() { return { ...settings }; }
export function setSettings(patch) {
  settings = { ...settings, ...patch };
  saveSettings();
  listeners.forEach((l) => l());
}
export function subscribeSettings(l) { listeners.add(l); return () => listeners.delete(l); }

// ── Audio context (lazy singleton) ──────────────────────────────────────────
let audioCtx = null;
function getCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { audioCtx = new AC(); } catch { return null; }
  }
  return audioCtx;
}

// Presets: array of [freq, startOffset, dur, type]
const PRESETS = {
  chime: () => [[880, 0, 0.3, 'sine'], [1100, 0.15, 0.3, 'sine'], [1320, 0.30, 0.3, 'sine']],
  beep:  () => [[1000, 0, 0.18, 'square']],
  ding:  () => [[1568, 0, 0.5, 'sine']],
  siren: () => [[600, 0, 0.4, 'sawtooth'], [900, 0.4, 0.4, 'sawtooth']],
  bell:  () => [[1318, 0, 0.6, 'sine'], [1760, 0.02, 0.5, 'sine']],
};
export const PRESET_LIST = [
  { id: 'chime', label: 'Chime (3-tone)' },
  { id: 'beep', label: 'Beep' },
  { id: 'ding', label: 'Ding' },
  { id: 'siren', label: 'Siren' },
  { id: 'bell', label: 'Bell' },
];

// Play one alert cycle. Returns true if audio actually played.
export function playOnce() {
  const s = getSettings();
  if (!s.enabled) return false;
  const ctx = getCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* ignore */ }
  }
  const notes = (PRESETS[s.sound] || PRESETS.chime)();
  const vol = Math.max(0, Math.min(1, s.volume));
  notes.forEach(([freq, start, dur, type]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  });
  // resume() is asynchronous, so the state is still 'suspended' in this very
  // tick even when the browser has accepted the gesture. The notes above are
  // already scheduled and play as soon as it resumes, so only a closed
  // context means "could not play".
  return ctx.state !== 'closed';
}

let loopTimer = null;
// Start a repeating alert. Respects repeatUntilAck + repeatInterval from settings.
export function startLoop() {
  stopLoop();
  const s = getSettings();
  if (!s.enabled) return;
  playOnce();
  if (s.repeatUntilAck) {
    const interval = Math.max(2, s.repeatInterval) * 1000;
    loopTimer = setInterval(() => { playOnce(); }, interval);
  }
}
export function stopLoop() {
  if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
}

// Unlock audio after a user gesture (autoplay policy). Returns true if audio can play.
export function unlock() {
  const ctx = getCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* ignore */ }
  }
  // Do NOT report the raw state: resume() settles asynchronously, so the first
  // user gesture always read back 'suspended' and was treated as a failure —
  // the "Enable sounds" prompt never cleared and the alarm stayed silent after
  // a reload until a SECOND tap. A gesture was given, so it is unlocked.
  return true;
}
export function isBlocked() {
  const ctx = getCtx();
  if (!ctx) return true;
  return ctx.state === 'suspended';
}

export function testSound() { return playOnce(); }