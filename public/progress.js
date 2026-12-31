// Koin & buka kunci. Latihan tidak menambah apa pun.
const KEY = 'rift_save_v3';
const FREE = ['ch06', 'ch24', 'oldStage', 'garage'];
// [koin, menang, arcade tamat, arcade Susah tamat]
const RULES = {
  ch25: [800, 15], kachujin: [1500, 30], eve: [2500, 0, 3], maria: [3800, 50], nightshade: [5500, 75],
  medea: [7500, 0, 8], ganfaul: [10000, 120, 0, 2],
  dojo: [1000, 20], hardland: [2000, 40], gladiator: [3200, 0, 4], rooftop: [4800, 70], colosseum: [6500, 100]
};
const save = { coins: 0, wins: 0, runs: 0, hardRuns: 0, open: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

export const setArenas = () => {};
export const addSpecial = () => {};
export const coins = () => save.coins;
export const runs = () => save.runs;
// Alamat diakhiri ?tes = semua terbuka sementara, progres asli tidak berubah
export const TEST = new URLSearchParams(location.search).has('tes');
export const isOpen = k => TEST || FREE.includes(k) || save.open.includes(k);

export function lockInfo(k) {
  const [price, w, r, h] = RULES[k];
  const text = [w && `Menang ${Math.min(save.wins, w)}/${w}`, r && `Tamat Arcade ${Math.min(save.runs, r)}/${r}`,
    h && `Tamat Arcade Susah ${Math.min(save.hardRuns, h)}/${h}`].filter(Boolean).join(' atau ');
  return { price, text, met: (w && save.wins >= w) || (r && save.runs >= r) || (h && save.hardRuns >= h) };
}

export function buy(k) {
  const { price } = lockInfo(k);
  if (isOpen(k) || save.coins < price) return false;
  save.coins -= price;
  save.open.push(k);
  store();
  return true;
}

// Buka semua yang syaratnya sudah terpenuhi
function unlock() {
  const fresh = Object.keys(RULES).filter(k => !isOpen(k) && lockInfo(k).met);
  save.open.push(...fresh);
  store();
  return fresh;
}

export function earn(coins, win) {
  save.coins += coins;
  if (win) save.wins++;
  return unlock();
}

export function finishRun(coins, hard) {
  save.coins += coins;
  save.runs++;
  if (hard) save.hardRuns++;
  return unlock();
}