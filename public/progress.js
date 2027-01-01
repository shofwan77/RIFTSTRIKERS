// Koin & buka kunci. Latihan tidak menambah apa pun.
const KEY = 'rift_save_v3';
const FREE = ['ch06', 'ch24', 'oldStage', 'garage'];
// Harga: koin, atau salah satu tiket (win = menang, normal/hard = tamat Arcade)
const RULES = {
  ch25: { price: 800, win: 15 }, kachujin: { price: 1500, win: 30 }, eve: { price: 2500, normal: 6, hard: 3 },
  maria: { price: 3800, win: 50 }, nightshade: { price: 5500, win: 75 }, medea: { price: 7500, normal: 12, hard: 5 },
  ganfaul: { price: 10000, win: 120, hard: 8 }, dojo: { price: 1000, win: 20 }, hardland: { price: 2000, win: 40 },
  gladiator: { price: 3200, normal: 10, hard: 5 }, rooftop: { price: 4800, win: 70 }, colosseum: { price: 6500, win: 100 }
};
export const TICKETS = { win: 'Menang', normal: 'Tamat Normal', hard: 'Tamat Susah' };
const save = { coins: 0, wins: 0, runs: 0, hardRuns: 0, open: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
// Pemain lama: riwayat menang dan tamat diubah jadi tabungan tiket
save.tickets ||= { win: save.wins, normal: Math.max(0, save.runs - save.hardRuns), hard: save.hardRuns };
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

export const setArenas = () => {};
export const addSpecial = () => {};
export const coins = () => save.coins;
export const runs = () => save.runs;
// Alamat diakhiri ?tes = semua terbuka sementara, progres asli tidak berubah
export const TEST = new URLSearchParams(location.search).has('tes');
export const isOpen = k => TEST || FREE.includes(k) || save.open.includes(k);

export const tickets = () => ({ ...save.tickets });

export function lockInfo(k) {
  const { price, ...need } = RULES[k];
  const costs = Object.entries(need).map(([key, n]) => ({ key, label: TICKETS[key], need: n, have: save.tickets[key] }));
  return { price, costs, text: costs.map(c => `${c.label} ${c.have}/${c.need}`).join(' atau ') };
}

// pay: 'coins', 'win', 'normal', atau 'hard'
export function buy(k, pay = 'coins') {
  if (isOpen(k)) return false;
  const cost = RULES[k][pay === 'coins' ? 'price' : pay];
  const have = pay === 'coins' ? save.coins : save.tickets[pay];
  if (!cost || have < cost) return false;
  if (pay === 'coins') save.coins -= cost; else save.tickets[pay] -= cost;
  save.open.push(k);
  store();
  return true;
}

export function earn(coins, win) {
  save.coins += coins;
  if (win) { save.wins++; save.tickets.win++; }
  store();
}

export function finishRun(coins, diff) {
  save.coins += coins;
  save.runs++;
  if (diff === 'hard') save.hardRuns++;
  if (diff !== 'easy') save.tickets[diff]++;
  store();
}