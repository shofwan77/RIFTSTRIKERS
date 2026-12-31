// Menu gaya Persona 5 + setelan bertab
const $ = id => document.getElementById(id);
function cutout(el, text) {
  el.textContent = '';
  el.setAttribute('aria-label', text);
  [...text].forEach((ch, i) => {
    const s = document.createElement('i');
    s.textContent = ch === ' ' ? '\u00a0' : ch;
    s.style.setProperty('--r', `${[-7, 5, -3, 8, -5, 3][i % 6]}deg`);
    if (ch !== ' ' && i % 5 === 0) s.className = 'box';
    el.appendChild(s);
  });
}
const nav = document.createElement('nav');
nav.id = 'p5Menu';
for (const [id, label] of [['playMatchBtn', 'Latihan'], ['btnArcade', 'Arcade'], ['btnOnline', 'Online'], ['btnShop', 'Toko'], ['btnLocal2P', 'Pakai Stik'], ['btnSettings', 'Setelan'], ['btnDonate', 'Dukung Shofwan']]) {
  const b = $(id);
  if (!b) continue;
  b.className = 'p5-item';
  cutout(b, label);
  nav.appendChild(b);
}
document.querySelector('#lobbyUI .bottom-bar').replaceChildren(nav);

const panel = $('settingsPanel'), close = $('closeSettings');
const tabs = document.createElement('div'), pages = document.createElement('div');
tabs.className = 'p5-tabs';
// Bahasa dialog (kunci yang sama dengan tombol bahasa di prolog Arcade)
const langRow = document.createElement('label');
langRow.className = 'fp-row';
langRow.innerHTML = '<span>Bahasa suara</span><select id="settingVoiceLang"><option value="id">Indonesia</option><option value="en">English</option></select>';
panel.insertBefore(langRow, close);
const langSelect = langRow.querySelector('select');
const syncLang = () => { langSelect.value = localStorage.getItem('rift_voice_lang') === 'en' ? 'en' : 'id'; };
langSelect.onchange = () => localStorage.setItem('rift_voice_lang', langSelect.value);
$('btnSettings').addEventListener('click', syncLang); // bisa saja diubah dari prolog
syncLang();
const row = id => $(id).closest('.fp-row');
const groups = {
  Suara: ['settingBgm', 'settingMusicVol', 'settingSfxVol', 'settingAnnouncer', 'settingVoiceLang'].map(row),
  Grafis: ['settingQuality', 'settingFx', 'settingAutoArena'].map(row),
  Permainan: ['settingName', 'settingDifficulty', 'settingVibrate', 'settingShowHelp'].map(row),
  'Cara Main': [...$('guidePanel').querySelectorAll('.guide-grid, .fp-controls-info'), panel.querySelector('.fp-controls-info')]
};
Object.entries(groups).forEach(([name, nodes], i) => {
  const tab = document.createElement('button'), page = document.createElement('section');
  tab.textContent = name;
  page.append(...nodes);
  tab.onclick = () => {
    [...tabs.children].forEach(t => t.classList.toggle('on', t === tab));
    [...pages.children].forEach(p => p.hidden = p !== page);
  };
  tab.classList.toggle('on', !i);
  page.hidden = !!i;
  tabs.appendChild(tab);
  pages.appendChild(page);
});
panel.insertBefore(tabs, close);
panel.insertBefore(pages, close);
$('btnHowToPlay')?.remove();

// Menu: selalu ada satu yang tersorot, bisa digeser pakai panah
const items = [...nav.children];
const pick = b => items.forEach(x => x.classList.toggle('sel', x === b));
items.forEach(b => ['pointerenter', 'focus'].forEach(ev => b.addEventListener(ev, () => pick(b))));
pick(items[0]);
addEventListener('keydown', e => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step || !document.body.classList.contains('state-lobby') || e.target.matches('input,select')) return;
  const list = items.filter(b => b.offsetParent);
  const i = list.indexOf(nav.querySelector('.sel'));
  list[(i + step + list.length) % list.length]?.focus();
});
close.textContent = 'OK';

// ===== Tampilan tarung ala SF6 =====
const watch = (id, fn) => new MutationObserver(() => fn($(id).textContent)).observe($(id), { childList: true, characterData: true, subtree: true });
const make = id => document.body.appendChild(Object.assign(document.createElement('div'), { id }));

const hits = make('sfHits');
watch('combo', t => {
  const n = parseInt(t, 10);
  hits.innerHTML = n > 1 ? `<b>${n}</b>HITS` : '';
});

for (const p of ['p1', 'p2']) {
  const box = $(p + 'SuperBar').closest('.super-box'), lv = document.createElement('strong');
  lv.textContent = '0';
  box.appendChild(lv);
  watch(p + 'SuperPct', t => {
    const n = parseInt(t, 10) || 0;
    lv.textContent = n >= 100 ? 'CA' : Math.floor(n / 34);
  });
}

watch('message', t => $('message').classList.toggle('ko', t.startsWith('K.O')));

const wins = make('sfWins');
let winsTimer;
watch('result', t => {
  if (!t.includes('MENANG')) return;
  const name = t === 'KAMU MENANG!' ? $('pname').textContent : t.replace(' MENANG', '');
  wins.replaceChildren(name, document.createElement('br'), 'WINS');
  wins.classList.add('show');
  clearTimeout(winsTimer);
  winsTimer = setTimeout(() => wins.classList.remove('show'), 1800);
});

// Sapuan merah saat pindah menu
const wipe = make('p5Wipe');
addEventListener('click', e => {
  if (!e.target.closest('#p5Menu button, .p5-tabs button, #closeSettings, .fp-close')) return;
  wipe.classList.remove('go');
  void wipe.offsetWidth;
  wipe.classList.add('go');
}, true);

// Judul ikut langkah: karakter atau arena
new MutationObserver(() => {
  $('pickTitle').textContent = $('stepArena').style.display === 'none' ? 'Pilih Karakter' : 'Pilih Arena';
}).observe($('stepArena'), { attributeFilter: ['style'] });

// ===== Semua menu bisa pakai stik (laptop/PC) =====
const LAYERS = ['#shopDialog', '#shop', '#levelPick', '#arcadeScreen', '#pauseOverlay', '.floating-panel', '#overlay', '#tapStart', '#prematchScreen', '#lobbyLayer'];
const shown = el => el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
let focusEl = null, layerNow = null, prev = [];

function read() {
  const on = [];
  for (const p of navigator.getGamepads()) {
    if (!p) continue;
    const b = i => p.buttons[i]?.pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    [ax < -0.5 || b(14), ax > 0.5 || b(15), ay < -0.5 || b(12), ay > 0.5 || b(13), b(0), b(1)].forEach((v, i) => { on[i] ||= v; });
  }
  return on;
}
function setFocus(el) {
  focusEl?.classList.remove('padfocus');
  focusEl = el;
  if (!el) return;
  el.classList.add('padfocus');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function nearest(list, dx, dy) {
  const mid = el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [x, y] = mid(focusEl);
  let best = null, score = Infinity;
  for (const el of list) {
    const [a, b] = mid(el), along = (a - x) * dx + (b - y) * dy;
    if (el === focusEl || along <= 4) continue;
    const s = along + 3 * Math.abs((a - x) * dy - (b - y) * dx);
    if (s < score) { score = s; best = el; }
  }
  return best;
}
function adjust(el, d) {
  if (el.type === 'range') el.value = +el.value + d * 10;
  else if (el.tagName === 'SELECT') el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d));
  else return false;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}
function padNav() {
  requestAnimationFrame(padNav);
  const on = read(), hit = i => on[i] && !prev[i];
  const layer = LAYERS.flatMap(q => [...document.querySelectorAll(q)]).find(shown);
  // Layar pilih dua pemain sudah punya kendali stik sendiri
  const twoPlayer = layer?.id === 'prematchScreen' && $('stepFighter').querySelector('.pcard.p2');
  const skip = !layer || twoPlayer || (layer.id === 'lobbyLayer' && !document.body.classList.contains('state-lobby')) || (layer.id === 'prematchScreen' && !document.body.classList.contains('state-prematch'));
  if (skip) { setFocus(null); layerNow = null; prev = on; return; }
  const list = [...(layer.id === 'tapStart' ? [layer] : layer.querySelectorAll('button, input, select'))].filter(el => shown(el) && !el.disabled && el.type !== 'text');
  // Layar baru: tahan tombol yang masih kepencet dari layar sebelumnya
  const fresh = layer !== layerNow;
  layerNow = layer;
  if (on.some(Boolean) || focusEl) {
    if (!list.includes(focusEl)) setFocus(list[0]);
  }
  if (!fresh && focusEl) {
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy], i) => {
      if (!hit(i) || (dx && adjust(focusEl, dx))) return;
      const next = nearest(list, dx, dy);
      if (next) setFocus(next);
    });
    if (hit(4)) focusEl.classList.contains('target') ? focusEl.dispatchEvent(new PointerEvent('pointerdown')) : focusEl.click();
    if (hit(5)) layer.querySelector('[data-no], [data-level=""], #closeShop, .fp-close, #closeSettings, .btn-back, [data-a="quit"], [data-a="menu"], #resumeBtn')?.click();
  }
  prev = on;
}
if (!matchMedia('(hover: none) and (pointer: coarse)').matches) padNav();