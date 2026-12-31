// ========================================
// AUDIO: musik & efek suara dibuat langsung pakai Web Audio (tanpa file mp3)
// ========================================
import { PROLOGUE, CHARACTERS } from './voice-dialogues.js';

// Teks dialog -> file MP3 buatan buat_suara.py
const DIALOG_FILES = new Map();
for (const lang of ['en', 'id']) {
  PROLOGUE[lang].forEach((t, i) => DIALOG_FILES.set(t, `dialog/${lang}/narator_${i}`));
  for (const [who, data] of Object.entries(CHARACTERS)) {
    const d = data[lang];
    for (const kind of ['intro', 'reply']) d[kind].forEach((t, i) => DIALOG_FILES.set(t, `dialog/${lang}/${who}_${kind}${i}`));
    DIALOG_FILES.set(d.victory, `dialog/${lang}/${who}_victory`);
  }
}
let speech = 0; // naik tiap ada ucapan baru / distop

let ctx = null, master, musicBus, sfxBus, noiseBuf;
const vol = { music: 0.6, sfx: 0.8, announcer: true };
let timer = null, track = null, wanted = null, step = 0, nextTime = 0, ducked = false;

function init() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) { return false; }
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(comp);
  musicBus = ctx.createGain(); musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  return true;
}

function applyVolumes() {
  if (!ctx) return;
  musicBus.gain.value = vol.music * (ducked ? 0.25 : 1) * 0.55;
  sfxBus.gain.value = vol.sfx;
  if (song) song.volume = Math.min(1, vol.music * (ducked ? 0.25 : 1));
}

const hz = n => 440 * Math.pow(2, (n - 69) / 12);

function tone(bus, t, freq, dur, type, level, endFreq, cutoff) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff;
    o.connect(f); f.connect(g);
  } else o.connect(g);
  g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(bus, t, dur, level, filterType, freq, endFreq) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = filterType;
  f.frequency.setValueAtTime(freq, t);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

// ---------- MUSIK ----------
// Tiap lagu: tempo, 4 akor (root MIDI), pola 16 langkah, melodi 32 langkah (0 = diam)
const TRACKS = {
  lobby: {
    bpm: 102, roots: [45, 41, 48, 43], minor: [1, 0, 0, 0],
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x..x..x.x..x..x.',
    lead: [69,0,0,72,0,0,76,0, 74,0,72,0,69,0,0,0, 72,0,0,76,0,0,79,0, 76,0,74,0,71,0,0,0],
    wave: 'triangle', arp: true
  },
  lava: {
    bpm: 148, roots: [40, 40, 43, 38], minor: [1, 1, 0, 0],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx', bass: 'xx.xxx.xxx.xxx.x',
    lead: [64,0,64,0,67,0,69,0, 71,0,0,69,67,0,64,0, 64,0,64,0,67,0,69,0, 72,0,71,0,69,0,67,0],
    wave: 'sawtooth'
  },
  scifiStage: {
    bpm: 134, roots: [42, 38, 45, 40], minor: [1, 0, 0, 0],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', bass: '..x...x...x...x.',
    lead: [78,0,73,0,69,0,73,0, 76,0,73,0,69,0,0,0, 81,0,76,0,73,0,76,0, 80,0,76,0,71,0,0,0],
    wave: 'square', arp: true
  },
  oldStage: {
    bpm: 124, roots: [43, 39, 46, 41], minor: [1, 0, 0, 0],
    kick: 'x.....x.x.......', snare: '....x.......x.x.', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.....x.x...x...',
    lead: [67,0,0,0,70,0,72,0, 74,0,0,0,72,0,70,0, 67,0,0,0,70,0,74,0, 72,0,70,0,69,0,65,0],
    wave: 'triangle'
  }
};

function playStep(tr, s, t) {
  const i = s % 16;
  const bar = Math.floor(s / 16) % 8;
  const root = tr.roots[bar % 4];
  const minor = tr.minor[bar % 4];
  const sixteenth = 60 / tr.bpm / 4;

  if (tr.kick[i] === 'x') tone(musicBus, t, 140, 0.16, 'sine', 0.9, 42);
  if (tr.snare[i] === 'x') {
    noise(musicBus, t, 0.13, 0.34, 'highpass', 1400);
    tone(musicBus, t, 200, 0.08, 'triangle', 0.22, 110);
  }
  if (tr.hat[i] === 'x') noise(musicBus, t, 0.035, 0.13, 'highpass', 7500);
  if (tr.bass[i] === 'x') tone(musicBus, t, hz(root - 12), sixteenth * 1.5, 'sawtooth', 0.32, null, 520);

  // Pad akor di awal bar
  if (i === 0) {
    for (const iv of [12, minor ? 15 : 16, 19]) {
      tone(musicBus, t, hz(root + iv), sixteenth * 15, 'sawtooth', 0.045, null, 1100);
    }
  }
  // Arpeggio halus
  if (tr.arp && i % 2 === 0) {
    const notes = [24, minor ? 27 : 28, 31, 36];
    tone(musicBus, t, hz(root + notes[(i / 2) % 4]), sixteenth * 1.2, 'square', 0.035, null, 2400);
  }
  // Melodi masuk di 4 bar kedua supaya lagunya ada dinamika
  if (bar >= 4) {
    const n = tr.lead[s % 32];
    if (n) tone(musicBus, t, hz(n), sixteenth * 2.4, tr.wave, 0.13, null, 3200);
  }
  if (bar === 7 && i >= 12) noise(musicBus, t, 0.08, 0.2, 'bandpass', 900 + (i - 12) * 500);
}

function schedule() {
  if (!track || ctx.state !== 'running') return;
  const alias = { colosseum: 'oldStage', hardland: 'oldStage', garage: 'lava', teleport: 'scifiStage' };
  const tr = TRACKS[alias[track] || track] || TRACKS.scifiStage;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + 0.18) {
    playStep(tr, step, nextTime);
    nextTime += 60 / tr.bpm / 4;
    step++;
  }
}

// Lagu asli: taruh MP3 di assets/music/<nama>.mp3; kalau tidak ada, pakai musik sintesis
let song = null;
const BARKS = {
  attack: ['Hiyah!', 'Rasakan ini!', 'Hah!', 'Terima nih!', 'Jangan kabur!', 'Makan tuh!'],
  other: ['Ayo!', 'Belum selesai!', 'Cuma segitu?', 'Sini maju!']
};
const voiceCache = {}, playing = {}, latest = {};
function loadVoice(name) {
  voiceCache[name] ??= fetch(`assets/voices/${name}.mp3?v=2`)
    .then(r => r.ok ? r.arrayBuffer() : null)
    .then(a => a && ctx.decodeAudioData(a))
    .catch(() => null);
  return voiceCache[name];
}

export const Audio3 = {
  unlock() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (wanted && !track) this.music(wanted);
  },
  set(opts) { Object.assign(vol, opts); applyVolumes(); },
  music(name) {
    wanted = name;
    if (!ctx || track === name) return;
    this.stopMusic(true);
    track = name; step = 0; nextTime = ctx.currentTime + 0.08;
    const files = { lava: 'kawahlava', scifiStage: 'nebula', oldStage: 'padepokan', garage: 'garasi', teleport: 'teleport_pad' };
    const lobby = ['lobby', 'lobby1', 'lobby2'];
    const file = name === 'lobby' ? lobby[Math.floor(Math.random() * 3)] : files[name] || name;
    const a = new Audio(`assets/mussic/${file}.mp3`);
    song = a; a.loop = true; applyVolumes();
    a.play().catch(() => { if (song === a) { song = null; timer ??= setInterval(schedule, 40); } });
  },
  // Pakai MP3 kalau ada, kalau tidak pakai suara bawaan browser
  async speakText(text, opts = {}) {
    if (!vol.announcer || !text) return 0;
    this.stopSpeech();
    const ticket = speech, file = DIALOG_FILES.get(text);
    const buf = file && ctx ? await loadVoice(file) : null;
    // Sudah diganti ucapan lain: jangan lanjutkan yang lama
    if (ticket !== speech) return new Promise(() => {});
    if (!buf || ctx.state !== 'running') return this.browserSpeech(text, opts);
    return new Promise(resolve => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(sfxBus);
      src.onended = () => { if (ticket === speech) resolve(buf.duration); };
      playing.speech = src;
      src.start();
    });
  },
  browserSpeech(text, { lang = 'en-US', pitch = 1, rate = 1, volume = 1, voiceKey = '', voiceGender = '', voiceIndex = 0 } = {}) {
    if (!vol.announcer || !window.speechSynthesis || !text) return Promise.resolve(0);
    const synth = window.speechSynthesis;
    synth.cancel();
    return new Promise(resolve => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.pitch = Math.max(0.1, Math.min(2, pitch));
      u.rate = Math.max(0.5, Math.min(2, rate));
      u.volume = Math.max(0, Math.min(1, volume * vol.sfx));

      // Pilih voice berdasarkan bahasa, gender jika metadata provider menyediakannya,
      // lalu slot deterministik per karakter agar timbre tidak selalu sama.
      const all = synth.getVoices();
      const base = lang.slice(0, 2).toLowerCase();
      const exact = all.filter(v => (v.lang || '').toLowerCase() === lang.toLowerCase());
      const sameLanguage = all.filter(v => (v.lang || '').toLowerCase().startsWith(base));
      const pool = exact.length ? exact : sameLanguage;
      if (pool.length) {
        const genderWords = voiceGender === 'female'
          ? /female|woman|zira|samantha|victoria|karen|susan|hazel|aria|jenny|sara|google.*female/i
          : voiceGender === 'male'
            ? /\bmale\b|\bman\b|david|mark|guy|daniel|alex|george|james|ryan/i
            : null;
        const tagged = genderWords ? pool.filter(v => genderWords.test(v.name || '')) : [];
        const candidates = tagged.length ? tagged : pool;
        const stableKey = voiceKey || 'narrator';
        const keyHash = [...stableKey].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
        const slot = (Math.max(0, voiceIndex) + keyHash) % candidates.length;
        // Utamakan voice lokal untuk respons lebih konsisten/offline bila tersedia.
        const local = candidates.filter(v => v.localService);
        const source = local.length > 1 ? local : candidates;
        u.voice = source[slot % source.length];
      }
      const started = performance.now();
      let settled = false;
      const done = value => { if (!settled) { settled = true; resolve(value); } };
      u.onend = () => done((performance.now() - started) / 1000);
      u.onerror = () => done(0);
      // Resume helps Chromium installations that leave speech synthesis paused.
      if (synth.paused) synth.resume();
      synth.speak(u);
    });
  },
  stopSpeech() { speech++; this.stopVoice('speech'); window.speechSynthesis?.cancel(); },
  bark(key, type) {
    if (!vol.announcer || !window.speechSynthesis) return;
    const list = BARKS[type === 'shout' ? 'attack' : 'other'];
    const u = new SpeechSynthesisUtterance(list[Math.floor(Math.random() * list.length)]);
    const seed = [...key].reduce((n, c) => n + c.charCodeAt(0), 0);
    u.lang = 'id-ID'; u.pitch = 0.5 + (seed % 6) * 0.22; u.rate = 1.05 + Math.random() * 0.3; u.volume = vol.sfx;
    speechSynthesis.speak(u);
  },
  stopMusic(keepWanted) {
    if (timer) clearInterval(timer);
    timer = null; track = null;
    song?.pause(); song = null;
    if (!keepWanted) wanted = null;
  },
  duck(on) { ducked = on; applyVolumes(); },
  sfx(name) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, b = sfxBus;
    const j = 0.88 + Math.random() * 0.24; // tiap pukulan sedikit beda
    switch (name) {
      case 'punch': noise(b, t, 0.09, 0.25, 'bandpass', 1600 * j, 500); break;
      case 'kick': noise(b, t, 0.16, 0.3, 'bandpass', 500 * j, 1800); break;
      // "plak" kulit di depan, "buk" badan di belakang
      case 'hit': tone(b, t, 90 * j, 0.18, 'sine', 0.8, 35); noise(b, t, 0.025, 0.8, 'highpass', 2200 * j); noise(b, t, 0.11, 0.65, 'lowpass', 2400 * j, 300); tone(b, t, 165 * j, 0.14, 'sine', 0.7, 50); break;
      case 'heavy': tone(b, t, 62 * j, 0.45, 'sine', 1, 24); noise(b, t, 0.03, 0.9, 'highpass', 1800 * j); noise(b, t, 0.24, 0.85, 'lowpass', 3200 * j, 180); tone(b, t, 120 * j, 0.3, 'sine', 0.95, 34); tone(b, t + 0.012, 310 * j, 0.07, 'square', 0.2, 90); noise(b, t + 0.07, 0.12, 0.2, 'bandpass', 700, 250); break;
      case 'block': tone(b, t, 240 * j, 0.09, 'triangle', 0.5, 130); noise(b, t, 0.05, 0.4, 'bandpass', 1300 * j); break;
      case 'fire': noise(b, t, 0.45, 0.45, 'bandpass', 300, 2400); tone(b, t, 180, 0.35, 'sawtooth', 0.2, 520, 1800); break;
      case 'super': tone(b, t, 80, 0.9, 'sawtooth', 0.4, 640, 2600); noise(b, t, 0.9, 0.4, 'bandpass', 200, 5000); tone(b, t + 0.35, 55, 0.6, 'sine', 0.8, 30); break;
      case 'jump': tone(b, t, 220, 0.14, 'triangle', 0.18, 520); break;
      case 'dodge': noise(b, t, 0.18, 0.22, 'highpass', 900, 3500); break;
      case 'ko': tone(b, t, 90, 1.3, 'sine', 1, 28); noise(b, t, 0.7, 0.8, 'lowpass', 4000, 100); break;
      case 'bell': for (const d of [0, 0.18]) { tone(b, t + d, 988, 0.6, 'sine', 0.3); tone(b, t + d, 1480, 0.4, 'sine', 0.12); } break;
      case 'ready': tone(b, t, 660, 0.1, 'square', 0.14); tone(b, t + 0.09, 990, 0.2, 'square', 0.14); break;
      case 'ui': tone(b, t, 520, 0.06, 'square', 0.1, 780); break;
      case 'win': [60, 64, 67, 72, 67, 72].forEach((n, i) => tone(b, t + i * 0.13, hz(n), i === 5 ? 0.9 : 0.16, 'square', 0.2, null, 3000)); break;
      case 'lose': [67, 63, 60, 55].forEach((n, i) => tone(b, t + i * 0.22, hz(n), i === 3 ? 0.9 : 0.26, 'triangle', 0.3)); break;
    }
  },
  // Putar file di assets/voices/<nama>.mp3; hasilnya durasi (detik), 0 kalau tidak ada
  async voice(name, channel = 'char') {
    if (!vol.announcer || !vol.sfx || !ctx) return 0;
    const ticket = latest[channel] = (latest[channel] || 0) + 1;
    const buf = await loadVoice(name);
    if (!buf || ticket !== latest[channel] || ctx.state !== 'running') return 0;
    this.stopVoice(channel);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = 1.15;
    if (channel !== 'ann') src.playbackRate.value = 0.93 + Math.random() * 0.14;
    src.connect(g); g.connect(sfxBus); src.start();
    playing[channel] = src;
    return buf.duration;
  },
  stopVoice(channel) {
    try { playing[channel]?.stop(); } catch (e) {}
    playing[channel] = null;
  },
  preload(names) { if (ctx) names.forEach(loadVoice); },
  say(line) { this.voice('ann_' + line, 'ann'); }
};