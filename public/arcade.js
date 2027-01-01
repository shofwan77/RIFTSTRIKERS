// Mode Arcade: menara 6 stage
import * as Progress from './progress.js';

const STAGES = [
  { arena: 'ruins', img: 'arcade_stage1_ruins', level: 0, score: 10000, coins: 50, bonus: 20, pool: ['ch06', 'ch24'] },
  { arena: 'cave', img: 'arcade_stage2_cave', level: 0, score: 12000, coins: 60, bonus: 20, pool: ['knight', 'warrok'] },
  { game: true, arena: 'beach', img: 'arcade_stage3_beach', score: 15000 },
  { arena: 'scifiStage', img: 'arena_scifiStage', level: 1, score: 18000, coins: 80, bonus: 30, pool: ['nightshade', 'mutant'] },
  { arena: 'darkTemple', img: 'arcade_stage5_darktemple', level: 1, score: 20000, coins: 90, bonus: 30, pool: ['vampire'] },
  { arena: 'lava', img: 'arena_lava', level: 2, score: 35000, coins: 150, bonus: 50, pool: ['maw'] }
];
const DIFF = { easy: [-1, 0.6, 'Mudah'], normal: [0, 1, 'Sedang'], hard: [1, 1.8, 'Susah'] };
let api, run = null, clock = null;

const box = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'arcadeScreen' }));
const best = () => Number(localStorage.getItem('rift_highscore')) || 0;
const stop = () => { clearInterval(clock); clock = null; };

function show(html, actions = {}) {
  stop();
  box.innerHTML = html;
  box.style.backgroundImage = '';
  box.className = 'show';
  for (const [id, fn] of Object.entries(actions)) box.querySelector(`[data-a="${id}"]`).onclick = fn;
}
const hide = () => { stop(); box.className = ''; };

export const init = a => { api = a; };
export const active = () => !!run;
export const level = () => ['easy', 'normal', 'hard'][Math.max(0, Math.min(2, STAGES[run.i].level + DIFF[run.diff][0]))];
export const foe = () => run.foes[run.i];
// Lawan diacak sekali per run, dan bukan hero sendiri
function pickFoes() {
  run.foes ||= STAGES.map(s => {
    if (s.game) return null;
    const pool = s.pool.filter(k => k !== api.hero());
    return pool[Math.floor(Math.random() * pool.length)] || 'vampire';
  });
}
const arenaOf = i => STAGES[i].arena;
export const cancel = () => { run = null; hide(); };
// Progres disimpan per tingkat kesulitan: kalah di stage 2 = lanjut dari stage 2
const saveKey = diff => `rift_arcade_run_${diff}`;
const load = diff => {
  let s;
  try { s = JSON.parse(localStorage.getItem(saveKey(diff))); } catch (e) {}
  return { diff, i: 0, score: 0, ...(s && STAGES[s.i] ? s : {}) };
};
const persist = () => {
  const { diff, i, score, foes, prologueSeen } = run;
  try { localStorage.setItem(saveKey(diff), JSON.stringify({ i, score, foes, prologueSeen })); } catch (e) {}
};
export const start = diff => { run = load(diff); };
export const setDiff = diff => { if (run && run.diff !== diff) run = load(diff); };
// Potret diambil dari gambar ending; knight, warrok, mutant belum punya, jadi pakai gambar mini
const NO_ENDING = ['knight', 'warrok', 'mutant'];
const face = (k, cls = '') => NO_ENDING.includes(k)
  ? `<div class="face ${cls}" data-face="${k}"><img alt=""></div>`
  : `<div class="face ${cls}"><img src="assets/arcade/ending_${k}.jpg" alt=""></div>`;
const loadFaces = () => box.querySelectorAll('[data-face]').forEach(d => api.thumb(d.dataset.face, d.firstChild));
const art = name => `url(assets/arcade/${name}.jpg)`;

function versus(arena) {
  const me = api.hero(), them = foe();
  show(`<div class="vs">${face(me)}<strong>VS</strong>${face(them)}</div><h2>${api.name(me)} vs ${api.name(them)}</h2>`);
  loadFaces();
  clock = setTimeout(() => { hide(); api.fight(arena); }, 2500);
}
const quit = () => { cancel(); api.menu(); };

export function tower() {
  if (run && run.i === 0 && !run.prologueSeen && api.prologue) {
    run.prologueSeen = true;
    api.prologue(() => tower());
    return;
  }
  pickFoes();
  persist();
  const s = STAGES[run.i], arena = arenaOf(run.i);
  const steps = STAGES.map((t, i) => {
    const name = i > run.i ? '?' : t.game ? 'BONUS' : api.name(run.foes[i]);
    return `<div class="step${i === run.i ? ' now' : i < run.i ? ' done' : ''}" style="--i:${i}">${i === run.i ? `<em>KAMU ▼</em>${face(api.hero(), 'me')}` : ''}${i <= run.i && !t.game ? face(run.foes[i]) : ''}<b>${i === 5 ? 'BOS' : i + 1}</b><span>${name}</span>${i < run.i ? '<s>CLEAR</s>' : ''}<u>${i < run.i ? '✔ SELESAI' : i === run.i ? '▶ SEKARANG' : '🔒 TERKUNCI'}</u></div>`;
  }).join('');
  show(`<h2>Menara Arcade · ${DIFF[run.diff][2]}</h2><p>${api.arena(arena)} · Skor ${run.score} · Rekor ${best()}</p>
    <div class="duel">${face(api.hero())}<div><small>Stage ${run.i + 1} dari ${STAGES.length}</small><strong>${s.game ? 'BONUS: Hancurkan target' : `${api.name(api.hero())} VS ${api.name(run.foes[run.i])}`}</strong><small>Hadiah stage: ${Math.round((s.game ? 60 : s.coins) * DIFF[run.diff][1])} koin${s.game ? ' (maks.)' : ' + bonus'}</small></div>${s.game ? '' : face(run.foes[run.i])}</div>
    <div class="tower">${steps}</div><footer><button data-a="quit">Menu</button><button data-a="go">${s.game ? 'Mulai bonus' : 'Lawan!'}</button></footer>`,
    { quit, go: () => { if (s.game) return bonusGame(); versus(arena); } });
  box.dataset.arena = arena;
  // Panorama arena kalau gambarnya ada; tanpa gambar tetap gradasi warna
  box.style.backgroundImage = `linear-gradient(#0008,#000c), ${art(s.img)}, linear-gradient(160deg,#2a0f4a,#07040d)`;
  loadFaces();
  // Lompat dari kotak sebelumnya
  if (run.i > 0 && run.shown !== run.i) {
    const all = box.querySelectorAll('.step'), a = all[run.i - 1].getBoundingClientRect(), b = all[run.i].getBoundingClientRect();
    const x = a.x - b.x, y = a.y - b.y;
    all[run.i].querySelector('.face')?.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x / 2}px,${y / 2 - 90}px) scale(1.3)`, filter: 'drop-shadow(0 0 14px #ffd21f)' }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' });
  }
  run.shown = run.i;
}

function bonusGame() {
  let time = 15, hit = 0;
  show('<div class="bonus"><h2>⚡ BONUS STAGE ⚡</h2><p>Hancurkan 12 target sebelum waktu habis!</p><p id="gameInfo">⏱ 15 detik · 🎯 0 / 12</p><div class="meter"><i></i></div><div id="field"></div></div>');
  const field = box.querySelector('#field'), info = box.querySelector('#gameInfo'), meter = box.querySelector('.meter i');
  const text = () => { info.textContent = `⏱ ${time} detik · 🎯 ${hit} / 12`; meter.style.width = `${hit / 12 * 100}%`; };
  const end = () => stageWon(hit * 5, 0, Math.round(STAGES[2].score * hit / 12), `${hit} target hancur`);
  const spawn = () => {
    const t = document.createElement('button');
    t.className = 'target';
    t.style.left = Math.random() * 90 + '%';
    t.style.top = Math.random() * 80 + '%';
    t.onpointerdown = () => { t.remove(); hit++; text(); if (hit >= 12) end(); else spawn(); };
    field.appendChild(t);
  };
  spawn(); spawn();
  clock = setInterval(() => { time--; text(); if (time <= 0) end(); }, 1000);
}

// Dipanggil setelah pertandingan selesai
export function result(win, { highHp, straight, superFinish }) {
  if (!win) return askContinue();
  const s = STAGES[run.i];
  const extra = Math.min(s.bonus, (highHp ? 15 : 0) + (straight ? 10 : 0) + (superFinish ? 5 : 0));
  const score = s.score + (highHp ? 3000 : 0) + (straight ? 2000 : 0) + (superFinish ? 5000 : 0);
  stageWon(s.coins + extra, 1, score, `Bonus performa +${extra}`);
}

function stageWon(coins, win, score, note) {
  const mult = DIFF[run.diff][1], got = Math.round(coins * mult), pts = Math.round(score * mult);
  run.score += pts;
  Progress.earn(got, win);
  api.coins();
  const last = run.i === STAGES.length - 1;
  if (!last) { run.i++; persist(); }
  show(`<h2>Stage beres!</h2><p>${note}</p><p>+${got} koin · +${pts} skor${win ? ' · +1 tiket Menang' : ''}</p>
    <footer><button data-a="go">Lanjut</button></footer>`, { go: () => { if (last) return ending(); tower(); } });
}

function askContinue() {
  let n = 10;
  show(`<h2>Continue?</h2><p class="count">10</p><footer><button data-a="no">Tidak</button><button data-a="yes">Ya</button></footer>`,
    { no: quit, yes: () => { run.score = 0; tower(); } });
  clock = setInterval(() => { box.querySelector('.count').textContent = --n; if (n <= 0) quit(); }, 1000);
}

const diff_note = d => d === 'easy' ? '' : ` · +1 tiket Tamat ${d === 'hard' ? 'Susah' : 'Normal'}`;

function ending() {
  const mult = DIFF[run.diff][1], first = Progress.runs() === 0;
  const got = Math.round((250 + (first ? 250 : 0)) * mult);
  const total = run.score + Math.round(50000 * mult), record = total > best();
  if (record) localStorage.setItem('rift_highscore', total);
  Progress.finishRun(got, run.diff);
  localStorage.removeItem(saveKey(run.diff));
  api.coins();
  const hero = api.name(api.hero()), diff = run.diff;
  show(`<h2>${hero} Juara!</h2><p>Raksasa di puncak menara tumbang. Nama ${hero} sekarang ditakuti di seluruh arena.</p>
    <p>Skor ${total}${record ? ' · REKOR BARU' : ''} · +${got} koin${diff_note(run.diff)}</p>
    <footer><button data-a="menu">Menu utama</button><button data-a="again">Main lagi</button></footer>`,
    { menu: quit, again: () => { start(diff); tower(); } });
  box.style.backgroundImage = `linear-gradient(#0003,#000d 75%), ${art('ending_' + api.hero())}, linear-gradient(160deg,#2a0f4a,#07040d)`;
}