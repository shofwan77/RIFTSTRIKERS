const PKG_DONE_KEY = 'rift_pkg_downloaded_v1';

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

export async function waitForGamePackage(onProgress) {
  const tapStart = document.getElementById('tapStart');
  const waitEl = tapStart?.querySelector('.wait');
  const barEl = tapStart?.querySelector('.boot-bar');

  const noteEl = tapStart?.querySelector('.first-note');

  if (localStorage.getItem(PKG_DONE_KEY) === '1') {
    noteEl?.remove();
    if (barEl) {
      barEl.style.animation = 'none';
      barEl.style.backgroundSize = '100% 100%';
    }
    if (waitEl) waitEl.textContent = 'Game package ready';
    return;
  }

  const urls = collectGamePackageUrls();
  let done = 0;

  const updateUI = (current, total) => {
    const pct = total ? Math.round((current / total) * 100) : 100;
    if (barEl) {
      barEl.style.animation = 'none';
      barEl.style.backgroundSize = `${pct}% 100%`;
    }
    if (waitEl) {
      waitEl.textContent = `Mengunduh file game... ${pct}% (${current}/${total})`;
    }
    onProgress?.(current, total, pct);
  };

  updateUI(0, urls.length);

  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    if (reg?.active) {
      const complete = await new Promise((resolve) => {
        let timer;
        // Menyerah hanya kalau 2 menit tidak ada kemajuan sama sekali
        const restartTimer = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            navigator.serviceWorker.removeEventListener('message', onMsg);
            resolve(false);
          }, 120000);
        };
        const onMsg = (event) => {
          const d = event.data;
          if (!d) return;
          if (d.type === 'PREFETCH_PROGRESS') {
            restartTimer();
            updateUI(d.done, d.total);
          } else if (d.type === 'PREFETCH_DONE') {
            navigator.serviceWorker.removeEventListener('message', onMsg);
            clearTimeout(timer);
            updateUI(d.total, d.total);
            resolve(true);
          }
        };
        navigator.serviceWorker.addEventListener('message', onMsg);
        reg.active.postMessage({ type: 'PREFETCH_URLS', urls });
        restartTimer();
      });
      if (complete) localStorage.setItem(PKG_DONE_KEY, '1');
      return;
    }
  }

  for (const url of urls) {
    try {
      await fetch(url);
    } catch (e) {}
    done++;
    updateUI(done, urls.length);
  }
  localStorage.setItem(PKG_DONE_KEY, '1');
}