// Harus sama dengan ASSET_CACHE di sw.js
const ASSET_CACHE = 'rift-strikers-assets-v1';

export function collectGamePackageUrls() {
  const urls = new Set([
    './assets/splash.jpg',
    './assets/icon-192.png',
    './assets/icon-512.png',
    './assets/icon-1024.png',
    './assets/qr.jpg',
    './assets/arcade/arcade_stage1_ruins.jpg',
    './assets/arcade/arcade_stage2_cave.jpg',
    './assets/arcade/arcade_stage3_beach.jpg',
    './assets/arcade/arcade_stage5_darktemple.jpg',
    './assets/arcade/arena_lava.jpg',
    './assets/arcade/arena_scifiStage.jpg',
    './assets/arcade/arena_oldStage.jpg',
    './assets/arcade/arena_colosseum.jpg',
    './assets/arcade/arena_garage.jpg',
    './assets/arcade/arena_hardland.jpg',
    './assets/arcade/arena_teleport.jpg',
    './assets/arcade/ending_ch06.jpg',
    './assets/arcade/ending_maw.jpg',
    './assets/arcade/ending_ch24.jpg',
    './assets/arcade/ending_ch25.jpg',
    './assets/arcade/ending_kachujin.jpg',
    './assets/arcade/ending_eve.jpg',
    './assets/arcade/ending_maria.jpg',
    './assets/arcade/ending_nightshade.jpg',
    './assets/arcade/ending_medea.jpg',
    './assets/arcade/ending_ganfaul.jpg',
    './assets/arcade/ending_vampire.jpg',
    './env/arena_lava.hdr',
    './env/arena_sci.hdr',
    './env/arena_klasik.hdr',
    './assets/textures/37765986_orange_and_black_cracked_pattern_texture.jpg',
    './assets/textures/Concrete034_1K-JPG_Color.jpg',
    './assets/textures/pexels-ian-panelo-7501533.jpg',
    './assets/animations/idle.fbx',
    './assets/animations/walk.fbx',
    './assets/animations/crouchingidle.fbx',
    './assets/animations/leadjab.fbx',
    './assets/animations/crosspunch.fbx',
    './assets/animations/hookpunch.fbx',
    './assets/animations/uppercut.fbx',
    './assets/animations/roundhousekick.fbx',
    './assets/animations/legsweep.fbx',
    './assets/animations/frontlegsweep.fbx',
    './assets/animations/combopunch.fbx',
    './assets/animations/centerblock.fbx',
    './assets/animations/hitreaction.fbx',
    './assets/animations/knockedoutbelakang.fbx',
    './assets/animations/flyingbackdeath.fbx',
    './assets/animations/standingdodgeforward.fbx',
    './assets/animations/standingdodgebackward.fbx',
    './assets/animations/standingdodgeleft.fbx',
    './assets/animations/standingdodgeright.fbx',
    './assets/animations/walkingbackwards.fbx',
    './assets/animations/standingup.fbx',
    './assets/animations/dizzyidle.fbx',
    './assets/animations/headhit.fbx',
    './assets/animations/hittobody.fbx',
    './assets/animations/jabtoelbowpunch.fbx',
    './assets/animations/bodyjabcross.fbx',
    './assets/animations/sidekick.fbx',
    './assets/animations/mmakick.fbx',
    './assets/animations/kneejabstouppercut.fbx',
    './assets/animations/Victory.fbx',
    './assets/animations/Excited.fbx',
    './assets/animations/Cheering.fbx',
    './assets/characters/Ch25_nonPBR.fbx',
    './assets/characters/Eve_By_J_Gonzales.fbx',
    './assets/characters/Knight_D_Pelegrini.fbx',
    './assets/characters/Warrok_W_Kurniawan.fbx',
    './assets/characters/Mutant.fbx',
    './assets/characters/ch24_nonpbr.fbx',
    './assets/characters/kachujingrosales.fbx',
    './assets/characters/Ch06_nonPBR.fbx',
    './assets/characters/nightshadejfriedrich.fbx',
    './assets/characters/vampirealusth.fbx',
    './assets/characters/Medea_By_M__Arrebola.fbx',
    './assets/characters/Maw_J_Laygo.fbx',
    './assets/characters/Maria_J_J_Ong.fbx',
    './assets/characters/Ganfaul_M_Aure.fbx',
    './assets/arenas/low_poly_lava_fighting_arenastage.glb',
    './assets/arenas/low_poly_sci-fi_fighting_stage.glb',
    './assets/arenas/old_fighting_stage.glb',
    './assets/arenas/previz-lowpoly_colosseum_with_concept_textures..glb',
    './assets/arenas/nfs_no_limits_garage.glb',
    './assets/arenas/hardland_arena_-_minigore.glb',
    './assets/arenas/sci-fi_platform__teleporter_padunity__unreal.glb',
    './assets/arenas/stylized_dojo.glb',
    './assets/arenas/gladiators_low_poly_arena_small_version.glb',
    './assets/arenas/night_low_poly_skyscraper_rooftop.glb',
    './assets/arenas/temple_ruins.glb',
    './assets/arenas/crystal_cave.glb',
    './assets/arenas/beach_battle_arenastage.glb',
    './assets/arenas/low-poly_vrgame_ready_interior_temple_scene.glb'
  ]);
  return [...urls];
}

// File wajib sebelum bisa main: 2 hero gratis, 2 arena gratis, semua animasi
const WAJIB = [
  './assets/splash.jpg',
  './assets/characters/Ch06_nonPBR.fbx',
  './assets/characters/ch24_nonpbr.fbx',
  './assets/arenas/old_fighting_stage.glb',
  './assets/arenas/nfs_no_limits_garage.glb',
  './assets/textures/pexels-ian-panelo-7501533.jpg',
  './assets/textures/Concrete034_1K-JPG_Color.jpg',
  './env/arena_klasik.hdr',
  ...collectGamePackageUrls().filter((u) => u.includes('/animations/'))
];

let lengkap = false;

// Unduh 3 file sekaligus. Mengembalikan jumlah file yang gagal.
async function unduh(urls, onProgress) {
  const cache = await caches.open(ASSET_CACHE);
  const antrean = [...urls];
  let beres = 0, gagal = 0;
  onProgress(0, urls.length);
  const pekerja = async () => {
    while (antrean.length) {
      const url = antrean.shift();
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url);
          if (res.ok) await cache.put(url, res);
          else if (res.status !== 404) throw new Error(res.status); // 404: file memang tidak ada
        }
        onProgress(++beres, urls.length);
      } catch (e) {
        gagal++;
      }
    }
  };
  await Promise.all([pekerja(), pekerja(), pekerja()]);
  return gagal;
}

const persen = (a, b) => (b ? Math.floor((a / b) * 100) : 100);

// Dipanggil di awal: menahan layar loading sampai file wajib siap
export async function waitForGamePackage() {
  if (!('caches' in window)) { lengkap = true; return; }
  // Tunggu service worker siap, maksimal 5 detik
  await Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 5000))]);
  const tapStart = document.getElementById('tapStart');
  const waitEl = tapStart?.querySelector('.wait');
  const barEl = tapStart?.querySelector('.boot-bar');
  // Tulisan dan persentase hanya untuk pertama kali; selanjutnya dicek diam-diam
  let pernah = false;
  try { pernah = !!localStorage.getItem('rift_wajib_ok'); } catch (e) {}
  const gagal = await unduh(WAJIB, (a, b) => {
    if (pernah) return;
    if (barEl) {
      barEl.style.animation = 'none';
      barEl.style.backgroundSize = `${persen(a, b)}% 100%`;
    }
    if (waitEl) waitEl.textContent = `Mengunduh file wajib... ${persen(a, b)}% (${a}/${b})`;
  }).catch(() => 1);
  tapStart?.querySelector('.first-note')?.remove();
  if (!gagal) try { localStorage.setItem('rift_wajib_ok', '1'); } catch (e) {}
  if (!pernah && waitEl) waitEl.textContent = 'Menyiapkan game...';
}

// Sisa file diunduh di belakang. Arcade dikunci sampai semuanya lengkap.
export async function downloadRest() {
  if (!('caches' in window)) { lengkap = true; return; }
  const badge = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'dlBadge' }));
  badge.setAttribute('role', 'status');
  badge.innerHTML = '<button type="button" class="dl-chip" aria-expanded="false">⬇ 0%</button><div class="dl-panel" hidden><button type="button" class="dl-x" aria-label="Tutup">×</button><span></span><div><i></i></div><small>Arcade terbuka setelah unduhan selesai</small></div>';
  const teks = badge.querySelector('span'), bar = badge.querySelector('i');
  const chip = badge.querySelector('.dl-chip'), panel = badge.querySelector('.dl-panel');
  const buka = (v) => { panel.hidden = !v; chip.setAttribute('aria-expanded', v); };
  chip.onclick = () => buka(panel.hidden);
  badge.querySelector('.dl-x').onclick = () => buka(false);
  document.getElementById('btnArcade')?.classList.add('locked');

  for (;;) {
    const gagal = await unduh(collectGamePackageUrls(), (a, b) => {
      teks.textContent = `Mengunduh data game ${persen(a, b)}% (${a}/${b})`;
      bar.style.width = `${persen(a, b)}%`;
      chip.textContent = `⬇ ${persen(a, b)}%`;
    }).catch(() => 1);
    if (!gagal) break;
    teks.textContent = 'Unduhan tersendat, dicoba lagi sebentar...';
    await new Promise((r) => setTimeout(r, 10000));
  }
  lengkap = true;
  badge.remove();
  document.getElementById('btnArcade')?.classList.remove('locked');
}

let waktuPesan;
function tampilkanPesan(isi) {
  const el = document.getElementById('dlToast') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'dlToast' }));
  el.setAttribute('role', 'alert');
  el.textContent = isi;
  el.hidden = false;
  clearTimeout(waktuPesan);
  waktuPesan = setTimeout(() => { el.hidden = true; }, 2800);
}

// Cegat klik Arcade (termasuk dari stik) selama unduhan belum lengkap
window.addEventListener('click', (e) => {
  if (lengkap || !e.target.closest?.('#btnArcade')) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  const badge = document.getElementById('dlBadge');
  badge?.animate([{ scale: 1 }, { scale: 1.15 }, { scale: 1 }], { duration: 400 });
  tampilkanPesan('Arcade belum bisa dimainkan. Tunggu sampai semua data game selesai diunduh, ya!');
}, true);