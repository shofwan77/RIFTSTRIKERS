import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Audio3 } from './audio.js';
import * as Progress from './progress.js';
import * as Arcade from './arcade.js';
import { PROLOGUE, CHARACTERS, VOICE_STYLE } from './voice-dialogues.js';
import { waitForGamePackage, downloadRest } from './package-loader.js';
import { createFX, speedLines, makeCharFx, findLimbs, makeMote, fxTex, makeBackdrop } from './fx.js';

// ========================================
// ORIENTATION LOCK & FULLSCREEN LANDSCAPE
// ========================================
function lockLandscape() {
  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (e) {}
}

function enterFullscreenLandscape() {
  lockLandscape();
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().then(lockLandscape).catch(() => {});
    }
  } catch (e) {}
}

window.addEventListener('DOMContentLoaded', lockLandscape);
window.addEventListener('orientationchange', lockLandscape);
document.addEventListener('contextmenu', e => e.preventDefault());

// ========================================
// STATE & PENGATURAN RINGAN (HP & LAPTOP)
// ========================================
function setState(state) {
  document.body.classList.remove('state-lobby', 'state-prematch', 'state-fight', 'state-loading');
  document.body.classList.add('state-' + state);
}

const isCoarseTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const settings = {
  bgm: (localStorage.getItem('rift_bgm') ?? '1') === '1',
  fx: (localStorage.getItem('rift_fx') ?? '1') === '1',
  vibrate: (localStorage.getItem('rift_vibrate') ?? '1') === '1',
  showHelp: (localStorage.getItem('rift_showhelp') ?? '1') === '1',
  autoArena: (localStorage.getItem('rift_autoarena') ?? '1') === '1',
  musicVol: Number(localStorage.getItem('rift_musicvol') ?? 60),
  sfxVol: Number(localStorage.getItem('rift_sfxvol') ?? 80),
  announcer: (localStorage.getItem('rift_announcer') ?? '1') === '1',
  difficulty: localStorage.getItem('rift_difficulty') || 'normal',
  quality: localStorage.getItem('rift_quality') || (isCoarseTouch ? 'low' : 'normal')
};

function applyHelpVisibility() {
  document.body.classList.toggle('hide-help', !settings.showHelp);
}
applyHelpVisibility();

function applyAudioSettings() {
  Audio3.set({
    music: settings.bgm ? settings.musicVol / 100 : 0,
    sfx: settings.sfxVol / 100,
    announcer: settings.announcer
  });
}
applyAudioSettings();

function vibrateHP(pattern) {
  if (!settings.vibrate) return;
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch (e) {}
}

function getPixelRatioCap() {
  if (settings.quality === 'high' && !isCoarseTouch) return 1.35;
  if (settings.quality === 'low' || isCoarseTouch) return 1.0;
  return 1.15;
}

// ========================================
// ROSTER & 3 ARENA HDR + TEKSTUR TANAH (.FBX, .HDR & GAMBAR)
// ========================================
const ROSTER = {
  ch25: { name: 'STRIKER 25', file: 'assets/characters/Ch25_nonPBR.fbx', hp: 490, speed: 3.6, bg: '#10202a', note: 'Kokoh di jarak dekat.' },
  eve: { name: 'EVE', file: 'assets/characters/Eve_By_J_Gonzales.fbx', hp: 440, speed: 4.2, bg: '#1a1030', note: 'Cepat dan tajam.' },
  warrok: { name: 'WARROK', arcadeOnly: true, file: 'assets/characters/Warrok_W_Kurniawan.fbx', hp: 560, speed: 3.0, bg: '#1c1208', note: 'Besar dan berat.' },
  mutant: { name: 'MUTANT', arcadeOnly: true, file: 'assets/characters/Mutant.fbx', hp: 540, speed: 3.5, bg: '#0e1a10', note: 'Buas.' },
  knight: { name: 'KNIGHT', arcadeOnly: true, file: 'assets/characters/Knight_D_Pelegrini.fbx', hp: 520, speed: 3.2, bg: '#1a1a22', note: 'Ksatria baja.' },
  ch24:       { name: 'STRIKER 24', file: 'assets/characters/ch24_nonpbr.fbx',          hp: 460, speed: 3.8, bg: '#0d1629', note: 'Serba pas. Enak buat yang baru main.' },
  kachujin:   { name: 'KACHUJIN',   file: 'assets/characters/kachujingrosales.fbx',     hp: 420, speed: 4.4, bg: '#240b14', note: 'Paling gesit, tapi gampang tumbang.' },
  ch06: { name: 'STRIKER 06', file: 'assets/characters/Ch06_nonPBR.fbx', hp: 520, speed: 3.4, bg: '#241608', note: 'Kuat dan tahan, jalannya santai.' },
  nightshade: { name: 'NIGHTSHADE', file: 'assets/characters/nightshadejfriedrich.fbx', hp: 440, speed: 4.2, bg: '#150b24', note: 'Cepat dan licin. Jangan sampai kepojok.' },
  vampire:    { arcadeOnly: true, name: 'VAMPIRE',    file: 'assets/characters/vampirealusth.fbx',        hp: 480, speed: 3.9, bg: '#26070a', note: 'Tahan banting, larinya juga lumayan.' },
  medea: { name: 'MEDEA', file: 'assets/characters/Medea_By_M__Arrebola.fbx', hp: 430, speed: 4.1, bg: '#1d0b28', note: 'Lincah dan licik.' },
  maw: { arcadeOnly: true, name: 'MAW', file: 'assets/characters/Maw_J_Laygo.fbx', hp: 560, speed: 3.0, bg: '#10210f', note: 'Paling tebal, paling lambat.' },
  maria: { name: 'MARIA', file: 'assets/characters/Maria_J_J_Ong.fbx', hp: 460, speed: 4.0, bg: '#2a1208', note: 'Seimbang dan cekatan.' },
  ganfaul: { name: 'GANFAUL', file: 'assets/characters/Ganfaul_M_Aure.fbx', hp: 500, speed: 3.6, bg: '#0b1a26', note: 'Petarung berat yang stabil.' }
};

const FIGHTER_COLOR = { ch06: 0xf5a623, ch25: 0xd9c21f, medea: 0xd63fa8, maw: 0x7ab52e, maria: 0xff7a2f, ganfaul: 0x3fc7c0, ch24: 0x2f8fe8, kachujin: 0xe8361f, nightshade: 0x8b4fd6, vampire: 0x2fae5a };

const ARENAS = {
  lava: {
    name: 'KAWAH LAVA', desc: 'Batu sempit, kanan kiri lahar.',
    model: { file: 'assets/arenas/low_poly_lava_fighting_arenastage.glb', scale: 60, center: [0, 0.0727, 0], rot: 0.785 },
    hdr: 'env/arena_lava.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/37765986_orange_and_black_cracked_pattern_texture.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x1a0806, fog: 0x1a0806, fogNear: 70, fogFar: 260,
    hemiSky: 0xffaa77, hemiGround: 0x441a0a,
    mainColor: 0xffaa55, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  scifiStage: {
    name: 'NEBULA', desc: 'Stasiun antariksa. Dingin, sepi.',
    model: { file: 'assets/arenas/low_poly_sci-fi_fighting_stage.glb', scale: 30, center: [0, 0.1017, 0], rot: 0 },
    hdr: 'env/arena_sci.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/Concrete034_1K-JPG_Color.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x150a28, fog: 0x150a28, fogNear: 70, fogFar: 260,
    hemiSky: 0xc9a8ff, hemiGround: 0x141a24,
    mainColor: 0xddeeff, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  oldStage: {
    name: 'PADEPOKAN', desc: 'Ada gong, karpet, dan panji merah.',
    model: { file: 'assets/arenas/old_fighting_stage.glb', scale: 70, center: [0, 0.0119, 0], rot: 0 },
    hdr: 'env/arena_klasik.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/pexels-ian-panelo-7501533.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x1d1626, fog: 0x1d1626, fogNear: 70, fogFar: 260,
    hemiSky: 0xeeddcc, hemiGround: 0x2a2016,
    mainColor: 0xfff0dd, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  colosseum: {
    name: 'KOLOSEUM', desc: 'Pasir, tiang batu, matahari terik.',
    model: { file: 'assets/arenas/previz-lowpoly_colosseum_with_concept_textures..glb', scale: 0.004, center: [0, 0, 0], rot: 0 },
    hdr: 'env/arena_klasik.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/pexels-ian-panelo-7501533.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x87a9cf, fog: 0x87a9cf, fogNear: 70, fogFar: 260,
    hemiSky: 0xdde8ff, hemiGround: 0x6a5538,
    mainColor: 0xfff2d0, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  garage: {
    name: 'GARASI', desc: 'Bengkel tua, bau oli.',
    model: { file: 'assets/arenas/nfs_no_limits_garage.glb', scale: 1, center: [0, 0, 0], rot: 0 },
    hdr: 'env/arena_klasik.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/Concrete034_1K-JPG_Color.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x0e0f14, fog: 0x0e0f14, fogNear: 70, fogFar: 260,
    hemiSky: 0xb8c4e0, hemiGround: 0x1c1a20,
    mainColor: 0xe8ecff, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  hardland: {
    name: 'HARDLAND', desc: 'Benteng di tanah kering.',
    model: { file: 'assets/arenas/hardland_arena_-_minigore.glb', scale: 1.05, center: [0.39, 2.84, -3.2], rot: 0 },
    hdr: 'env/arena_klasik.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/pexels-ian-panelo-7501533.jpg',
    arenaRadius: 6.0, camY: 1.55, camDist: 5.7,
    sky: 0x2a1f10, fog: 0x2a1f10, fogNear: 70, fogFar: 260,
    hemiSky: 0xffe0b0, hemiGround: 0x2a2016,
    mainColor: 0xffe2b0, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  },
  teleport: {
    name: 'TELEPORT PAD', desc: 'Pelat besi ngambang. Awas tepinya.',
    model: { file: 'assets/arenas/sci-fi_platform__teleporter_padunity__unreal.glb', scale: 2, center: [12.76, 0.69, 0], rot: 0 },
    hdr: 'env/arena_sci.hdr', envIntensity: 0.7,
    groundTex: 'assets/textures/Concrete034_1K-JPG_Color.jpg',
    arenaRadius: 5.5, camY: 1.55, camDist: 5.7,
    sky: 0x050814, fog: 0x050814, fogNear: 70, fogFar: 260,
    hemiSky: 0x88ccff, hemiGround: 0x141a24,
    mainColor: 0xddeeff, mainIntensity: 1.3,
    floorColor: 0xffffff, roughness: 0.95, metalness: 0.05
  }
};

const ANIM_FILES = {
  idle: 'assets/animations/idle.fbx',
  walk: 'assets/animations/walk.fbx',
  crouch: 'assets/animations/crouchingidle.fbx',
  jab: 'assets/animations/leadjab.fbx',
  cross: 'assets/animations/crosspunch.fbx',
  hook: 'assets/animations/hookpunch.fbx',
  uppercut: 'assets/animations/uppercut.fbx',
  kick: 'assets/animations/roundhousekick.fbx',
  sweep: 'assets/animations/legsweep.fbx',
  frontSweep: 'assets/animations/frontlegsweep.fbx',
  special: 'assets/animations/combopunch.fbx',
  block: 'assets/animations/centerblock.fbx',
  hit: 'assets/animations/hitreaction.fbx',
  ko: 'assets/animations/knockedoutbelakang.fbx',
  flyingBack: 'assets/animations/flyingbackdeath.fbx',
  dodgeF: 'assets/animations/standingdodgeforward.fbx',
  dodgeB: 'assets/animations/standingdodgebackward.fbx',
  dodgeL: 'assets/animations/standingdodgeleft.fbx',
  dodgeR: 'assets/animations/standingdodgeright.fbx',
  walkBack: 'assets/animations/walkingbackwards.fbx',
  getUp: 'assets/animations/standingup.fbx',
  dizzy: 'assets/animations/dizzyidle.fbx',
  headHit: 'assets/animations/headhit.fbx',
  bodyHit: 'assets/animations/hittobody.fbx',
  elbow: 'assets/animations/jabtoelbowpunch.fbx',
  bodyCombo: 'assets/animations/bodyjabcross.fbx',
  sideKick: 'assets/animations/sidekick.fbx',
  mmaKick: 'assets/animations/mmakick.fbx',
  knee: 'assets/animations/kneejabstouppercut.fbx',
  victory: 'assets/animations/Victory.fbx',
  excited: 'assets/animations/Excited.fbx',
  cheering: 'assets/animations/Cheering.fbx'
};

const ONE_SHOT_ANIMS = new Set([
  'jab', 'cross', 'hook', 'uppercut', 'kick', 'sweep', 'frontSweep',
  'special', 'hit', 'headHit', 'bodyHit', 'getUp', 'elbow', 'bodyCombo', 'sideKick', 'mmaKick', 'knee', 'ko', 'flyingBack', 'dodgeF', 'dodgeB', 'dodgeL', 'dodgeR', 'victory', 'excited', 'cheering'
]);

// ========================================
// GLOBAL STATE & LOADER (.FBX, .HDR & TEKSTUR)
// ========================================
let selectedKey = localStorage.getItem('rift_hero') || 'ch24';
if (!ROSTER[selectedKey] || !Progress.isOpen(selectedKey)) selectedKey = 'ch06';
// Arena tambahan: ukuran dan lantai disesuaikan otomatis (fit = lebar arena)
const addArena = (key, name, desc, file, sky, arcadeOnly = false) => {
  ARENAS[key] = { ...ARENAS.hardland, name, desc, arcadeOnly, sky, fog: sky, groundTex: null, model: { file: `assets/arenas/${file}.glb`, fit: 30, rot: 0 } };
};
addArena('dojo', 'DOJO JEPANG', 'Dojo tradisional.', 'stylized_dojo', 0x2a1c14);
addArena('gladiator', 'ARENA GLADIATOR', 'Stadion kecil.', 'gladiators_low_poly_arena_small_version', 0x2a2014);
addArena('rooftop', 'ATAP MALAM', 'Di atas gedung.', 'night_low_poly_skyscraper_rooftop', 0x070b1a);
addArena('ruins', 'RERUNTUHAN KUIL', 'Khusus Arcade.', 'temple_ruins', 0x1c2618, true);
addArena('cave', 'GUA KRISTAL', 'Khusus Arcade.', 'crystal_cave', 0x0c0a26, true);
addArena('beach', 'PANTAI', 'Khusus Arcade.', 'beach_battle_arenastage', 0x6ab8e0, true);
addArena('darkTemple', 'KUIL GELAP', 'Khusus Arcade.', 'low-poly_vrgame_ready_interior_temple_scene', 0x12060a, true);
for (const k of ['scifiStage', 'lava', 'teleport']) ARENAS[k].arcadeOnly = true;
const HEROES = Object.keys(ROSTER).filter(k => !ROSTER[k].arcadeOnly);
const STAGE_KEYS = Object.keys(ARENAS).filter(k => !ARENAS[k].arcadeOnly);
Progress.setArenas(Object.keys(ARENAS));
let selectedArenaKey = ARENAS[localStorage.getItem('rift_arena')] && Progress.isOpen(localStorage.getItem('rift_arena')) ? localStorage.getItem('rift_arena') : 'oldStage';
let playerName = localStorage.getItem('rift_player_name') || 'PLAYER';
let currentMode = 'ai';
let onlineRoom = null;
let isPaused = false;
let isRemoteStart = false;
let isHost = true;
let remoteFighterOverride = null;

const isDesktop = !isCoarseTouch && window.innerWidth >= 900;
const btnLocal2P = document.getElementById('btnLocal2P');
const dockWrap = document.querySelector('.dock-wrap');
if (btnLocal2P && isDesktop) {
  if (dockWrap) dockWrap.appendChild(btnLocal2P);
  btnLocal2P.style.display = 'inline-block';
  btnLocal2P.onclick = () => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads.length < 2) {
      alert(`Main berdua butuh 2 stik, yang kebaca baru ${pads.length}. Colok dua-duanya, pencet satu tombol di tiap stik, terus coba lagi.`);
      return;
    }
    currentMode = 'local2p';
    openPrematch();
  };
}

function togglePause(forceState) {
  if (!document.body.classList.contains('state-fight')) return;
  if (!['fight', 'intro', 'dialog'].includes(gameState) && !isPaused) return;
  isPaused = typeof forceState === 'boolean' ? forceState : !isPaused;
  document.getElementById('pauseOverlay')?.classList.toggle('show', isPaused);
  Audio3.duck(isPaused);
}

document.getElementById('pauseBtn')?.addEventListener('click', () => togglePause());
document.getElementById('resumeBtn')?.addEventListener('click', () => togglePause(false));
document.getElementById('pauseMenuBtn')?.addEventListener('click', () => {
  togglePause(false);
  if (currentMode === 'online' && onlineConn?.open) onlineConn.send({ type: 'leave' });
  backToMenu();
});

function backToMenu() {
  hideDialog();
  Audio3.stopVoice('ann');
  if (player) { removeFighter(player); player = null; }
  if (enemy) { removeFighter(enemy); enemy = null; }
  clearProjectiles();
  fx.clear();
  document.getElementById('overlay').style.display = 'none';
  showMessage('');
  gameState = 'menu';
  currentMode = 'ai';
  setState('lobby');
  Audio3.music('lobby');
}

function removeFighter(f) {
  scene.remove(f.model);
  if (f.shadow) scene.remove(f.shadow);
}

const fbxLoader = new FBXLoader();
const rgbeLoader = new RGBELoader();
const textureLoader = new THREE.TextureLoader();
const fbxCache = {};
const hdriCache = new Map();
const hdriPending = new Map();
const groundTexCache = new Map();
const groundTexPending = new Map();
const animClips = {};
const thumbCache = {};
let animsLoaded = false;

function isHdriEnabled() {
  return true; // HDR dipakai untuk pencahayaan di semua kualitas
}

// ---------- ARENA 3D (.GLB) ----------
const gltfLoader = new GLTFLoader();
const arenaCache = {};

// Gabungkan ratusan mesh kecil (koloseum) supaya ringan di HP
function mergeByMaterial(root) {
  const groups = new Map();
  let count = 0;
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    count++;
    const key = o.material.uuid + Object.keys(o.geometry.attributes).sort().join() + !!o.geometry.index;
    if (!groups.has(key)) groups.set(key, { material: o.material, geos: [] });
    groups.get(key).geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  if (count < 200) return root;
  const out = new THREE.Group();
  for (const { material, geos } of groups.values()) {
    const merged = mergeGeometries(geos);
    if (!merged) return root;
    out.add(new THREE.Mesh(merged, material));
  }
  return out;
}

function loadArenaModel(cfg) {
  const m = cfg.model;
  arenaCache[m.file] ??= gltfLoader.loadAsync(m.file).then(gltf => {
    let root = gltf.scene;
    try { root = mergeByMaterial(root); } catch (e) {}
    let center = m.center, scale = m.scale;
    if (m.fit) {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      // Cari lantai di tengah arena: tembak ke bawah dari bawah atap
      const ray = new THREE.Raycaster(new THREE.Vector3(mid.x, box.min.y + size.y * 0.45, mid.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(root, true)[0];
      center = [mid.x, hit ? hit.point.y : box.min.y, mid.z];
      scale = m.fit / Math.max(size.x, size.z);
    }
    root.position.set(-center[0], -center[1], -center[2]);
    const wrap = new THREE.Group();
    wrap.add(root);
    wrap.scale.setScalar(scale);
    wrap.rotation.y = m.rot;
    return wrap;
  }).catch(err => {
    console.warn('Arena gagal dimuat:', m.file, err);
    delete arenaCache[m.file];
    return null;
  });
  return arenaCache[m.file].then(w => w && w.clone(true));
}

async function loadHDRI(path) {
  if (!path) return null;
  if (hdriCache.has(path)) return hdriCache.get(path);
  if (hdriPending.has(path)) return hdriPending.get(path);

  const loadWithFallback = async (targetPath) => {
    const tex = await rgbeLoader.loadAsync(targetPath);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return tex;
  };

  const req = loadWithFallback(path)
    .catch(async () => {
      if (path !== 'env/arena.hdr') {
        return loadWithFallback('env/arena.hdr');
      }
      return null;
    })
    .then(tex => {
      if (tex) hdriCache.set(path, tex);
      hdriPending.delete(path);
      return tex;
    })
    .catch(() => {
      hdriPending.delete(path);
      return null;
    });

  hdriPending.set(path, req);
  return req;
}

async function applyArenaSkyAndEnv(targetScene, arenaConfig, reqCheck = null) {
  const fallbackColor = new THREE.Color(arenaConfig.sky);
  if (!isHdriEnabled() || !arenaConfig.hdr) {
    targetScene.background = fallbackColor;
    targetScene.environment = null;
    return;
  }

  const hdrTex = await loadHDRI(arenaConfig.hdr);
  if (reqCheck && !reqCheck()) return;

  if (hdrTex && isHdriEnabled()) {
    targetScene.background = fallbackColor;
    targetScene.environment = hdrTex;
    if ('environmentIntensity' in targetScene) {
      targetScene.environmentIntensity = arenaConfig.envIntensity ?? 0.85;
    }
  } else {
    targetScene.background = fallbackColor;
    targetScene.environment = null;
  }
}

// Animasi dibuat untuk tinggi pinggul Kachujin. Model lain satuannya bisa beda
// (ch06 sekitar 8,5x), jadi gerakan pinggulnya diskalakan supaya kaki tetap di lantai.
const REF_HIPS_Y = 114.05;
const fittedClips = new Map();
function fitClip(model, clip) {
  let restY;
  model.traverse(o => { restY ??= o.userData.restY; });
  const ratio = restY / REF_HIPS_Y;
  if (!Number.isFinite(ratio) || ratio <= 0 || Math.abs(ratio - 1) < 0.01) return clip;
  const key = clip.uuid + ratio.toFixed(3);
  if (!fittedClips.has(key)) {
    const copy = clip.clone();
    for (const t of copy.tracks) {
      if (/Hips\.position$/.test(t.name)) for (let i = 0; i < t.values.length; i++) t.values[i] *= ratio;
    }
    fittedClips.set(key, copy);
  }
  return fittedClips.get(key);
}

async function loadFBX(path) {
  if (fbxCache[path]) return fbxCache[path];
  const fbx = await fbxLoader.loadAsync(path);
  // Tiap unduhan Mixamo awalan tulangnya bisa beda (mixamorig9, dll.): samakan biar animasi nyambung
  const bersih = n => n.replace(/^mixamorig\d+/, 'mixamorig');
  fbx.traverse(o => { o.name = bersih(o.name); });
  fbx.animations?.forEach(clip => clip.tracks.forEach(t => { t.name = bersih(t.name); }));
  // Catat tinggi pinggul asli tiap model, sebelum digerakkan animasi
  fbx.traverse(o => { if (o.isBone && /Hips$/.test(o.name)) o.userData.restY ??= o.position.y; });
  fbxCache[path] = fbx;
  return fbx;
}

function normalizeModelHeight(model, targetHeight = 1.85) {
  model.scale.setScalar(1);
  model.position.set(0, 0, 0);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0.0001) {
    model.scale.setScalar(targetHeight / size.y);
    model.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(model, true);
    const center = box2.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box2.min.y;
  }
  model.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
}

function createFallbackDirtTexture(baseHex, speckHex, darkHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 3.5;
    ctx.fillStyle = Math.random() < 0.5 ? speckHex : darkHex;
    ctx.globalAlpha = 0.14 + Math.random() * 0.18;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getFallbackTextureByKey(key) {
  if (key === 'scifiStage') return createFallbackDirtTexture('#202934', '#394758', '#121820');
  if (key === 'oldStage') return createFallbackDirtTexture('#594533', '#7a6149', '#382a1e');
  return createFallbackDirtTexture('#4c3625', '#6e4f37', '#2e1f14');
}

async function loadImageTexture(path, isColor = true) {
  if (!path) return null;
  const cacheKey = `${isColor ? 'c' : 'n'}_${path}`;
  if (groundTexCache.has(cacheKey)) return groundTexCache.get(cacheKey);
  if (groundTexPending.has(cacheKey)) return groundTexPending.get(cacheKey);

  const req = (async () => {
    try {
      const tex = await textureLoader.loadAsync(path);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(8, 8);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      groundTexCache.set(cacheKey, tex);
      return tex;
    } catch (e) {
      return null;
    }
  })().finally(() => {
    groundTexPending.delete(cacheKey);
  });

  groundTexPending.set(cacheKey, req);
  return req;
}

async function loadGroundTexture(arenaConfig) {
  const path = arenaConfig?.groundTex;
  const loaded = await loadImageTexture(path, true);
  if (loaded) return loaded;
  return getFallbackTextureByKey(arenaConfig?.key);
}

async function makeDirtFloor(arenaConfig, radius = 16) {
  const [tex, roughTex, normalTex] = await Promise.all([
    loadGroundTexture(arenaConfig),
    loadImageTexture(arenaConfig?.roughnessTex, false),
    loadImageTexture(arenaConfig?.normalTex, false)
  ]);
  const matOpts = {
    map: tex,
    color: arenaConfig.floorColor ?? 0xffffff,
    roughness: arenaConfig.roughness ?? 0.95,
    metalness: arenaConfig.metalness ?? 0.05
  };
  if (roughTex) matOpts.roughnessMap = roughTex;
  if (normalTex) matOpts.normalMap = normalTex;
  return new THREE.Mesh(
    new THREE.CircleGeometry(radius, 48),
    new THREE.MeshStandardMaterial(matOpts)
  );
}

// ========================================
// LOBBY 3D
// ========================================
const lobbyScene = new THREE.Scene();
lobbyScene.background = new THREE.Color(ARENAS[selectedArenaKey].sky);
const lobbyCamera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
lobbyCamera.position.set(0, 1.5, 4.5);
lobbyCamera.lookAt(0, 1.0, 0);

const lobbyCanvas = document.getElementById('bgCanvas');
const lobbyRenderer = new THREE.WebGLRenderer({ canvas: lobbyCanvas, antialias: !isCoarseTouch });
lobbyRenderer.setSize(innerWidth, innerHeight);
lobbyRenderer.setPixelRatio(Math.min(devicePixelRatio, getPixelRatioCap()));
lobbyRenderer.outputColorSpace = THREE.SRGBColorSpace;

const lHemi = new THREE.HemisphereLight(0xa7c9ff, 0x1a1423, 1.4);
lobbyScene.add(lHemi);
const lKey = new THREE.DirectionalLight(0xffe6cc, 2.0);
lKey.position.set(2, 5, 4);
lobbyScene.add(lKey);

const lobbyFloor = new THREE.Mesh(
  new THREE.CircleGeometry(4.5, 36),
  new THREE.MeshStandardMaterial({
    map: createFallbackDirtTexture('#4c3625', '#6e4f37', '#2e1f14'),
    roughness: 0.95,
    metalness: 0.05
  })
);
lobbyFloor.rotation.x = -Math.PI / 2;
lobbyScene.add(lobbyFloor);

const LOBBY_THEME_KEYS = STAGE_KEYS;
let lobbyThemeIndex = Math.max(0, LOBBY_THEME_KEYS.indexOf(selectedArenaKey));
let lobbyThemeTimer = 0;
const LOBBY_THEME_DURATION = 8.0;
let lobbyThemeReqId = 0;

async function applyLobbyTheme(key) {
  const reqId = ++lobbyThemeReqId;
  const A = { ...ARENAS[key], key };
  document.getElementById('lobbyArenaBadge').textContent = 'Lokasi: ' + A.name;
  lobbyScene.background = new THREE.Color(A.sky);
  lobbyScene.fog = new THREE.Fog(A.fog, 24, 100);
  lHemi.color.set(A.hemiSky);
  lHemi.groundColor.set(A.hemiGround);
  lKey.color.set(A.mainColor);
  lKey.intensity = A.mainIntensity;

  // Menu memakai panorama 2D; arena 3D hanya dimuat saat pertandingan dimulai.
  const panoramaByArena = {
    ruins: 'assets/arcade/arcade_stage1_ruins.jpg',
    cave: 'assets/arcade/arcade_stage2_cave.jpg',
    beach: 'assets/arcade/arcade_stage3_beach.jpg',
    darkTemple: 'assets/arcade/arcade_stage5_darktemple.jpg',
    lava: 'assets/arcade/arena_lava.jpg',
    colosseum: 'assets/arcade/arena_colosseum.jpg',
    garage: 'assets/arcade/arena_garage.jpg',
    hardland: 'assets/arcade/arena_hardland.jpg',
    oldStage: 'assets/arcade/arena_oldStage.jpg',
    scifiStage: 'assets/arcade/arena_scifiStage.jpg',
    teleport: 'assets/arcade/arena_teleport.jpg'
  };
  const panorama = panoramaByArena[key];
  if (panorama) {
    try {
      const texture = await new THREE.TextureLoader().loadAsync(panorama);
      if (reqId !== lobbyThemeReqId) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      if (lobbyScene.background?.isTexture) lobbyScene.background.dispose();
      lobbyScene.background = texture;
    } catch (err) { lobbyScene.background = new THREE.Color(A.sky); }
  } else lobbyScene.background = new THREE.Color(A.sky);
  if (reqId !== lobbyThemeReqId) return;
  if (lobbyArena) { lobbyScene.remove(lobbyArena); lobbyArena = null; }
  lobbyFloor.visible = false;
}
let lobbyArena = null;

function updateLobbyTheme(dt) {
  if (!settings.autoArena) return;
  lobbyThemeTimer += dt;
  if (lobbyThemeTimer >= LOBBY_THEME_DURATION) {
    lobbyThemeTimer = 0;
    // Latar lobby cuma dari arena yang sudah terbuka
    do lobbyThemeIndex = (lobbyThemeIndex + 1) % LOBBY_THEME_KEYS.length;
    while (!Progress.isOpen(LOBBY_THEME_KEYS[lobbyThemeIndex]));
    applyLobbyTheme(LOBBY_THEME_KEYS[lobbyThemeIndex]);
  }
}

const lobbyBackdrop = makeBackdrop(2.5);
lobbyBackdrop.group.position.set(0, 1.25, -1.2);
lobbyScene.add(lobbyBackdrop.group);
const lobbyFootShadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.58, 40),
  new THREE.MeshBasicMaterial({ color: 0x05070b, transparent: true, opacity: 0.42, depthWrite: false })
);
lobbyFootShadow.rotation.x = -Math.PI / 2;
lobbyFootShadow.position.set(0, 0.018, 0);
lobbyFootShadow.scale.set(1.25, 0.62, 1);
lobbyScene.add(lobbyFootShadow);

let currentLobbyMesh = null;
let lobbyMixer = null;
let heroReqId = 0;

async function showHero3D(key) {
  const reqId = ++heroReqId;
  const data = ROSTER[key];
  lobbyBackdrop.color(FIGHTER_COLOR[key]);
  document.getElementById('lobbyHeroName').textContent = data.name;
  document.getElementById('lobbyHeroStat').textContent = `Darah ${data.hp} · Lari ${data.speed}`;
  if (currentLobbyMesh) { lobbyScene.remove(currentLobbyMesh); currentLobbyMesh = null; }
  lobbyFootShadow.visible = false;
  lobbyMixer = null;
  try {
    const src = await loadFBX(data.file);
    if (reqId !== heroReqId) return;
    const fbx = SkeletonUtils.clone(src);
    normalizeModelHeight(fbx, 1.85);
    lobbyScene.add(fbx);
    currentLobbyMesh = fbx;
    lobbyFootShadow.visible = true;
    if (animClips.idle) {
      lobbyMixer = new THREE.AnimationMixer(fbx);
      lobbyMixer.clipAction(fitClip(fbx, animClips.idle)).play();
    }
  } catch (e) {}
}

const lobbyClock = new THREE.Clock();
function animateLobby() {
  requestAnimationFrame(animateLobby);
  const dt = Math.min(lobbyClock.getDelta(), 0.05);
  if (!document.body.classList.contains('state-lobby')) return;
  if (lobbyMixer) lobbyMixer.update(dt);
  if (currentLobbyMesh) currentLobbyMesh.rotation.y = Math.sin(performance.now() * 0.0007) * 0.2;
  updateLobbyTheme(dt);
  lobbyRenderer.render(lobbyScene, lobbyCamera);
}

// ========================================
// PREVIEW & UI LOBBY / ONLINE / SETTINGS
// ========================================
let fighterPreviewRenderer, fighterPreviewScene, fighterPreviewCamera, fighterPreviewMesh, fighterPreviewMixer;
let arenaPreviewRenderer, arenaPreviewScene, arenaPreviewCamera, arenaPreviewGroup;
const previewBackdrop = makeBackdrop(2.7);
previewBackdrop.group.position.set(0, 1.15, -0.9);
const previewClock = new THREE.Clock();

function initFighterPreview() {
  const canvas = document.getElementById('previewCanvas');
  if (fighterPreviewRenderer || !canvas) return;
  fighterPreviewRenderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  fighterPreviewRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.0));
  fighterPreviewScene = new THREE.Scene();
  fighterPreviewScene.background = new THREE.Color('#0d1629');
  fighterPreviewCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  fighterPreviewCamera.position.set(0, 1.4, 3.6);
  fighterPreviewCamera.lookAt(0, 1.0, 0);
  fighterPreviewScene.add(new THREE.HemisphereLight(0xa7c9ff, 0x1a1423, 1.5));
  const dl = new THREE.DirectionalLight(0xffe6cc, 2.0);
  dl.position.set(2, 5, 4);
  fighterPreviewScene.add(dl);
  fighterPreviewScene.add(previewBackdrop.group);
}

async function showFighterPreview(key) {
  const data = ROSTER[key];
  previewBackdrop.color(FIGHTER_COLOR[key]);
  document.getElementById('previewFighterName').textContent = data.name;
  document.getElementById('previewFighterStat').textContent = `Darah ${data.hp} · Lari ${data.speed}`;
  if (fighterPreviewScene) {
    const arenaCfg = ARENAS[selectedArenaKey];
    if (arenaCfg && isHdriEnabled()) {
      const hdrTex = await loadHDRI(arenaCfg.hdr);
      fighterPreviewScene.environment = hdrTex;
    } else {
      fighterPreviewScene.environment = null;
    }
    fighterPreviewScene.background = new THREE.Color(data.bg || '#0d1629');
  }
  if (fighterPreviewMesh) { fighterPreviewScene.remove(fighterPreviewMesh); fighterPreviewMesh = null; }
  fighterPreviewMixer = null;
  try {
    const src = await loadFBX(data.file);
    const fbx = SkeletonUtils.clone(src);
    normalizeModelHeight(fbx, 1.85);
    fighterPreviewScene.add(fbx);
    fighterPreviewMesh = fbx;
    if (animClips.idle) {
      fighterPreviewMixer = new THREE.AnimationMixer(fbx);
      fighterPreviewMixer.clipAction(fitClip(fbx, animClips.idle)).play();
    }
  } catch (e) {}
}

function initArenaPreview() {
  const canvas = document.getElementById('previewCanvasArena');
  if (arenaPreviewRenderer || !canvas) return;
  arenaPreviewRenderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  arenaPreviewRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.0));
  arenaPreviewScene = new THREE.Scene();
  arenaPreviewCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  arenaPreviewCamera.position.set(0, 2.2, 6.5);
  arenaPreviewCamera.lookAt(0, 1.0, 0);
}

async function buildArenaPreview(key) {
  const A = { ...ARENAS[key], key };
  const reqId = ++previewReqId;
  if (arenaPreviewGroup) arenaPreviewScene.remove(arenaPreviewGroup);
  arenaPreviewGroup = new THREE.Group();
  arenaPreviewScene.add(arenaPreviewGroup);
  arenaPreviewScene.background = new THREE.Color(A.sky);
  arenaPreviewGroup.add(new THREE.HemisphereLight(A.hemiSky, A.hemiGround, 1.5));
  const dl = new THREE.DirectionalLight(A.mainColor, A.mainIntensity);
  dl.position.set(-3, 8, 5);
  arenaPreviewGroup.add(dl);

  const group = arenaPreviewGroup;
  await applyArenaSkyAndEnv(arenaPreviewScene, A, () => reqId === previewReqId);

  let stage = await loadArenaModel(A);
  if (!stage) {
    stage = await makeDirtFloor(A, 6.5);
    stage.rotation.x = -Math.PI / 2;
  }
  if (reqId === previewReqId) group.add(stage);
}
let previewReqId = 0;

async function refreshActiveQualityVisuals() {
  await applyArenaSkyAndEnv(lobbyScene, ARENAS[LOBBY_THEME_KEYS[lobbyThemeIndex]]);
  if (arenaPreviewScene) {
    await applyArenaSkyAndEnv(arenaPreviewScene, ARENAS[selectedArenaKey]);
  }
  if (fighterPreviewScene) {
    const hdrTex = isHdriEnabled() ? await loadHDRI(ARENAS[selectedArenaKey]?.hdr) : null;
    fighterPreviewScene.environment = hdrTex;
  }
  if (arenaGroup) {
    await applyArenaSkyAndEnv(scene, ARENAS[selectedArenaKey]);
  }
}

function animatePreviews() {
  requestAnimationFrame(animatePreviews);
  const dt = Math.min(previewClock.getDelta(), 0.05);
  if (!document.body.classList.contains('state-prematch')) return;
  if (fighterPreviewMixer) fighterPreviewMixer.update(dt);
  if (fighterPreviewRenderer && fighterPreviewScene) {
    const c = fighterPreviewRenderer.domElement;
    if (c.clientWidth > 0 && c.clientHeight > 0) {
      fighterPreviewRenderer.setSize(c.clientWidth, c.clientHeight, false);
      fighterPreviewCamera.aspect = c.clientWidth / c.clientHeight;
      fighterPreviewCamera.updateProjectionMatrix();
    }
    if (fighterPreviewMesh) fighterPreviewMesh.rotation.y = Math.sin(performance.now() * 0.0008) * 0.3;
    fighterPreviewRenderer.render(fighterPreviewScene, fighterPreviewCamera);
  }
  if (arenaPreviewRenderer && arenaPreviewScene) {
    const c = arenaPreviewRenderer.domElement;
    if (c.clientWidth > 0 && c.clientHeight > 0) {
      arenaPreviewRenderer.setSize(c.clientWidth, c.clientHeight, false);
      arenaPreviewCamera.aspect = c.clientWidth / c.clientHeight;
      arenaPreviewCamera.updateProjectionMatrix();
    }
    if (arenaPreviewGroup) arenaPreviewGroup.rotation.y = Math.sin(performance.now() * 0.0003) * 0.25;
    arenaPreviewRenderer.render(arenaPreviewScene, arenaPreviewCamera);
  }
}

const nameEl = document.getElementById('playerName');
const avatarEl = document.getElementById('avatarLetter');
function applyPlayerName(n) {
  const clean = (n || 'PLAYER').trim().toUpperCase().slice(0, 14) || 'PLAYER';
  if (nameEl) nameEl.textContent = clean;
  if (avatarEl) avatarEl.textContent = clean[0] || 'P';
  playerName = clean;
  localStorage.setItem('rift_player_name', clean);
  const inputEl = document.getElementById('settingName');
  if (inputEl) inputEl.value = clean;
}
applyPlayerName(playerName);

document.getElementById('profileCard')?.addEventListener('click', () => {
  const input = prompt('Mau dipanggil siapa?', nameEl?.textContent || playerName);
  if (input !== null) applyPlayerName(input);
});

const onlinePanel = document.getElementById('onlinePanel');
const guidePanel = document.getElementById('guidePanel');
const settingsPanel = document.getElementById('settingsPanel');

function closeAllPanels() {
  document.getElementById('donatePanel')?.classList.remove('show');
  onlinePanel?.classList.remove('show');
  guidePanel?.classList.remove('show');
  settingsPanel?.classList.remove('show');
}

// ---------- DUKUNG DEVELOPER (isi data di sini) ----------
const DONASI = {
  nomor: '085868028808',
  dompet: 'DANA',
  atasNama: '',                   // inisial sesuai nama akun, contoh: 'A*** B***'
  qr: 'assets/qr.jpg',            // screenshot QR terima saldo; kalau file tidak ada, disembunyikan
  qrApp: 'DANA'                   // aplikasi asal QR tersebut
};

const donatePanel = document.getElementById('donatePanel');
document.getElementById('donateWallet').textContent = DONASI.dompet;
document.getElementById('donateNumber').textContent = DONASI.nomor.replace(/(\d{4})(?=\d)/g, '$1 ');
document.getElementById('donateName').textContent = DONASI.atasNama ? 'a.n. ' + DONASI.atasNama : '';
const qrImg = document.querySelector('#donateQr img');
qrImg.onload = () => { document.getElementById('donateQr').hidden = false; };
qrImg.src = DONASI.qr;
document.querySelector('#donateQr figcaption').textContent = `Scan pakai ${DONASI.qrApp}`;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    // Cadangan untuk HP lama atau halaman tanpa https
    const box = document.createElement('textarea');
    box.value = text;
    box.readOnly = true;
    box.style.cssText = 'position:fixed;opacity:0;user-select:text;-webkit-user-select:text';
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

document.getElementById('btnDonate').addEventListener('click', () => {
  const open = donatePanel.classList.contains('show');
  closeAllPanels();
  document.getElementById('copyStatus').textContent = '';
  if (!open) donatePanel.classList.add('show');
});
document.getElementById('closeDonate').addEventListener('click', () => donatePanel.classList.remove('show'));
document.getElementById('copyNumber').addEventListener('click', async () => {
  const ok = await copyText(DONASI.nomor);
  document.getElementById('copyStatus').textContent = ok ? 'Nomornya udah kesalin. Makasih ya!' : 'Gagal nyalin, ketik manual ya.';
});

document.getElementById('btnOnline')?.addEventListener('click', () => {
  const open = onlinePanel?.classList.contains('show');
  closeAllPanels();
  if (!open) onlinePanel?.classList.add('show');
});
document.getElementById('closeOnline')?.addEventListener('click', () => onlinePanel?.classList.remove('show'));

document.getElementById('btnHowToPlay')?.addEventListener('click', () => {
  const open = guidePanel?.classList.contains('show');
  closeAllPanels();
  if (!open) guidePanel?.classList.add('show');
});
document.getElementById('closeGuide')?.addEventListener('click', () => guidePanel?.classList.remove('show'));

document.getElementById('btnSettings')?.addEventListener('click', () => {
  const open = settingsPanel?.classList.contains('show');
  closeAllPanels();
  if (!open) {
    settingsPanel?.classList.add('show');
    document.getElementById('settingName').value = playerName;
    document.getElementById('settingDifficulty').value = settings.difficulty;
    document.getElementById('settingBgm').checked = settings.bgm;
    document.getElementById('settingFx').checked = settings.fx;
    document.getElementById('settingVibrate').checked = settings.vibrate;
    document.getElementById('settingShowHelp').checked = settings.showHelp;
    document.getElementById('settingAutoArena').checked = settings.autoArena;
    document.getElementById('settingQuality').value = settings.quality;
    document.getElementById('settingMusicVol').value = settings.musicVol;
    document.getElementById('settingSfxVol').value = settings.sfxVol;
    document.getElementById('settingAnnouncer').checked = settings.announcer;
  }
});

document.getElementById('settingMusicVol')?.addEventListener('input', e => {
  if (document.getElementById('settingBgm').checked) Audio3.set({ music: e.target.value / 100 });
});
document.getElementById('settingSfxVol')?.addEventListener('input', e => Audio3.set({ sfx: e.target.value / 100 }));
document.getElementById('settingSfxVol')?.addEventListener('change', () => Audio3.sfx('hit'));

document.getElementById('closeSettings')?.addEventListener('click', () => {
  settingsPanel?.classList.remove('show');
  settings.difficulty = document.getElementById('settingDifficulty').value;
  settings.bgm = document.getElementById('settingBgm').checked;
  settings.fx = document.getElementById('settingFx').checked;
  settings.vibrate = document.getElementById('settingVibrate').checked;
  settings.showHelp = document.getElementById('settingShowHelp').checked;
  settings.autoArena = document.getElementById('settingAutoArena').checked;
  settings.quality = document.getElementById('settingQuality').value;

  settings.musicVol = Number(document.getElementById('settingMusicVol').value);
  settings.sfxVol = Number(document.getElementById('settingSfxVol').value);
  settings.announcer = document.getElementById('settingAnnouncer').checked;
  localStorage.setItem('rift_musicvol', settings.musicVol);
  localStorage.setItem('rift_sfxvol', settings.sfxVol);
  localStorage.setItem('rift_announcer', settings.announcer ? '1' : '0');
  applyAudioSettings();
  localStorage.setItem('rift_difficulty', settings.difficulty);
  localStorage.setItem('rift_bgm', settings.bgm ? '1' : '0');
  localStorage.setItem('rift_fx', settings.fx ? '1' : '0');
  localStorage.setItem('rift_vibrate', settings.vibrate ? '1' : '0');
  localStorage.setItem('rift_showhelp', settings.showHelp ? '1' : '0');
  localStorage.setItem('rift_autoarena', settings.autoArena ? '1' : '0');
  localStorage.setItem('rift_quality', settings.quality);

  applyHelpVisibility();
  const cap = Math.min(devicePixelRatio, getPixelRatioCap());
  lobbyRenderer.setPixelRatio(cap);
  renderer.setPixelRatio(cap);
  refreshActiveQualityVisuals();
  const nm = document.getElementById('settingName').value;
  if (nm) applyPlayerName(nm);
});

// ========================================
// KONEKSI ONLINE (PEERJS) - SINKRON PENUH
// ========================================
let peer = null;
let onlineConn = null;
const onlineStatus = document.getElementById('onlineStatus');

function setupOnlineConn(conn) {
  onlineConn = conn;
  conn.on('data', data => {
    if (!data || !data.type) return;
    if (data.type === 'ready') { peerReady[data.step] = data.on ? data : null; checkReady(); return; }

    if (data.type === 'start_match') {
      if (data.arenaKey && ARENAS[data.arenaKey]) {
        selectedArenaKey = data.arenaKey;
        localStorage.setItem('rift_arena', selectedArenaKey);
      }
      remoteFighterOverride = {
        key: data.heroKey && ROSTER[data.heroKey] ? data.heroKey : 'ch24',
        name: (data.playerName || 'PLAYER 2').toUpperCase()
      };
      currentMode = 'online';
      isRemoteStart = true;
      startFight();
      return;
    }

    if (data.type === 'leave') { backToMenu(); return; }
    if (data.type === 'rematch') {
      if (player && enemy) { document.getElementById('overlay').style.display = 'none'; startMatch(); }
      return;
    }

    if (!enemy || !player) return;

    if (data.type === 'state' && gameState === 'fight') {
      enemy.x = data.x;
      enemy.vx = 0;
      enemy.model.position.y = data.y;
      enemy.hp = Math.min(enemy.hp, data.hp);
      enemy.walk = data.anim === 'walk' ? 1 : 0;
      if (!isHost && typeof data.timer === 'number') timer = data.timer;
      enemy.blocking = data.blocking;
      if (typeof data.superEnergy === 'number') enemy.superEnergy = data.superEnergy;
      enemy.crouching = data.anim === 'crouch';
      updateHealth();
    } else if (data.type === 'attack' && gameState === 'fight') {
      startAttack(enemy, data.attack, true);
    } else if (data.type === 'hit_confirm') {
      const dmgVal = Math.max(0, Number(data.amount) || 0);
      player.hp = Math.max(0, player.hp - dmgVal);
      if (data.blocked) { player.blocking = true; Audio3.sfx('block'); }
      else {
        player.stun = 0.28;
        player.hitAnim = hitAnimFor(enemy.attack);
        player.vx = enemy.facing * 3.2;
        cameraShake = 0.18;
        Audio3.sfx(dmgVal >= 36 ? 'heavy' : 'hit');
        fx.hit(new THREE.Vector3(player.x, 1.35, 0), dmgVal >= 36 ? 'heavy' : 'light', enemy.facing);
      }
      if (!data.blocked && data.launch) { player.airborne = true; player.vy = Number(data.launch); }
      if (!data.blocked && data.splat) { player.stun = 0.9; player.vx = 0; }
      updateHealth();
      if (data.ko || player.hp <= 0) {
        player.hp = 0;
        player.vx = (enemy.facing || 1) * 8.5;
        player.vy = 5.2;
        updateHealth();
        finishByKO(enemy, player);
      }
    } else if (data.type === 'round_next') {
      const nextRound = Number(data.round) || (round + 1);
      if (nextRound !== round && gameState === 'fight') {
        gameState = 'transition';
        showMessage('SERI! SATU LAGI');
        timer = 99;
        playCurtainTransition(`ROUND ${nextRound}`, () => {
          round = nextRound;
          startRoundIntro();
        });
      }
    }
  });

  conn.on('close', () => {
    onlineConn = null;
    if (onlineStatus) onlineStatus.textContent = 'Yah, koneksinya putus';
    document.getElementById('onlineStatusText').textContent = 'Belum konek';
  });
}

function sendOnlineState() {
  if (!onlineConn || !onlineConn.open || !player || gameState !== 'fight') return;
  onlineConn.send({
    type: 'state',
    x: player.model.position.x,
    y: player.model.position.y,
    z: player.model.position.z,
    ry: player.model.rotation.y,
    hp: player.hp,
    blocking: player.blocking,
    superEnergy: player.superEnergy,
    anim: player.currentAnimName,
    timer: isHost ? timer : undefined
  });
}

document.getElementById('hostBtn')?.addEventListener('click', () => {
  const code = 'RS-' + Math.random().toString(36).substring(2, 6).toUpperCase();
  onlineStatus.textContent = 'Lagi bikin ruang...';
  if (peer) peer.destroy();
  isHost = true;
  peer = new Peer(code);
  peer.on('open', id => {
    onlineStatus.textContent = `Kodenya ${id}, kirim ke temanmu`;
    onlineRoom = id;
    currentMode = 'online';
    document.getElementById('onlineStatusText').textContent = 'Ruang ' + id;
  });
  peer.on('error', err => { onlineStatus.textContent = 'Error: ' + err.type; });
  peer.on('connection', conn => {
    setupOnlineConn(conn);
    onlineStatus.textContent = 'Temanmu masuk!';
    setTimeout(() => { closeAllPanels(); openPrematch(); }, 500);
  });
});

document.getElementById('joinBtn')?.addEventListener('click', () => {
  const code = document.getElementById('joinInput').value.trim().toUpperCase();
  if (!code) { onlineStatus.textContent = 'Isi dulu kodenya'; return; }
  onlineStatus.textContent = `Nyambung ke ${code}...`;
  onlineRoom = code;
  isHost = false;
  currentMode = 'online';
  document.getElementById('onlineStatusText').textContent = 'Gabung ' + code;
  if (peer) peer.destroy();
  peer = new Peer();
  peer.on('open', () => {
    const conn = peer.connect(code);
    conn.on('open', () => {
      setupOnlineConn(conn);
      closeAllPanels();
      openPrematch();
    });
  });
  peer.on('error', err => { onlineStatus.textContent = 'Error: ' + err.type; });
});

const stepFighter = document.getElementById('stepFighter');
const stepArena = document.getElementById('stepArena');
const stepDot1 = document.getElementById('stepDot1');
const stepDot2 = document.getElementById('stepDot2');

let sharedThumbRenderer = null;
async function renderThumb(type, key, data, imgEl) {
  const cacheKey = `${type}_${key}`;
  if (thumbCache[cacheKey]) {
    imgEl.src = thumbCache[cacheKey];
    imgEl.style.display = 'block';
    if (imgEl.nextElementSibling) imgEl.nextElementSibling.style.display = 'none';
    return;
  }
  if (isCoarseTouch) return;

  if (!sharedThumbRenderer) {
    sharedThumbRenderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    sharedThumbRenderer.setSize(320, 180);
  }
  const tScene = new THREE.Scene();
  tScene.background = new THREE.Color(type === 'fighter' ? (data.bg || '#111827') : (data.sky || '#111827'));
  tScene.add(new THREE.HemisphereLight(0xffffff, 0x222233, 1.8));
  const dl = new THREE.DirectionalLight(0xffffff, 2.0);
  dl.position.set(2, 4, 4);
  tScene.add(dl);
  const tCam = new THREE.PerspectiveCamera(32, 160 / 90, 0.1, 50);

  try {
    if (type === 'fighter') {
      const src = await loadFBX(data.file);
      const fbx = SkeletonUtils.clone(src);
      normalizeModelHeight(fbx, 1.85);
      tScene.add(fbx);
      tCam.position.set(0, 1.45, 2.3);
      tCam.lookAt(0, 1.35, 0);
    } else if (data.hdr && isHdriEnabled()) {
      const hdrTex = await loadHDRI(data.hdr);
      if (hdrTex) {
        tScene.background = hdrTex;
        tScene.environment = hdrTex;
      }
      tScene.background = new THREE.Color(data.sky);
      const stage = await loadArenaModel(data);
      if (stage) tScene.add(stage);
      tCam.far = 400;
      tCam.updateProjectionMatrix();
      tCam.position.set(0, 2.2, 6.5);
      tCam.lookAt(0, 1, 0);
    } else {
      return;
    }
    sharedThumbRenderer.render(tScene, tCam);
    const url = sharedThumbRenderer.domElement.toDataURL('image/jpeg', 0.8);
    thumbCache[cacheKey] = url;
    imgEl.src = url;
    imgEl.style.display = 'block';
    if (imgEl.nextElementSibling) imgEl.nextElementSibling.style.display = 'none';
  } catch (e) {}
}

// Kartu terkunci: tampilkan progres dan harga; ketuk dua kali buat beli
function updateCoins() {
  document.querySelectorAll('.coin-count').forEach(e => e.textContent = '🪙 ' + Progress.coins());
}
// Di layar pilih cuma ikon gembok; syarat & harga ada di Toko
function lockCard(b, key) {
  updateCoins();
  if (Progress.isOpen(key)) return;
  b.classList.add('locked');
  b.insertAdjacentHTML('beforeend', '<span class="pc-lock">🔒</span>');
  b.onclick = openShop;
}

// Kotak dialog Toko: penjelasan, peringatan, atau konfirmasi beli
function shopDialog(html, onYes) {
  const box = document.getElementById('shopDialog');
  box.innerHTML = `<div>${html}<footer>${onYes ? '<button data-no>Batal</button><button data-yes>Ya, beli</button>' : '<button data-no>Oke</button>'}</footer></div>`;
  box.querySelector('[data-no]').onclick = () => box.classList.remove('show');
  const yes = box.querySelector('[data-yes]');
  if (yes) yes.onclick = () => { box.classList.remove('show'); onYes(); };
  box.classList.add('show');
}
document.getElementById('shopInfo').onclick = () => shopDialog(document.getElementById('shopHelp').innerHTML);

function openShop() {
  const list = document.getElementById('shopList');
  const t = Progress.tickets();
  list.innerHTML = `<p class="saldo">Tabungan tiket: Menang ${t.win} · Tamat Normal ${t.normal} · Tamat Susah ${t.hard}</p>`;
  for (const [title, group] of [['Hero', ROSTER], ['Arena', ARENAS]]) {
    list.insertAdjacentHTML('beforeend', `<h3>${title}</h3>`);
    for (const [key, data] of Object.entries(group)) {
      const info = data.arcadeOnly || Progress.isOpen(key) ? null : Progress.lockInfo(key);
      if (!info) continue;
      const row = document.createElement('div');
      row.innerHTML = `<b>${data.name}</b><small>${info.text}</small><span class="pay"></span>`;
      const choices = [{ key: 'coins', label: 'koin', need: info.price, have: Progress.coins() }, ...info.costs];
      for (const c of choices) {
        const btn = row.querySelector('.pay').appendChild(document.createElement('button'));
        btn.textContent = c.key === 'coins' ? `🪙 ${c.need}` : `🎟 ${c.need} ${c.label}`;
        btn.onclick = () => {
          const sisa = c.have - c.need;
          if (sisa < 0) return shopDialog(`<h3>Belum cukup</h3><p>${data.name} butuh ${c.need} ${c.label}. Kamu masih kurang ${-sisa}.</p>`);
          shopDialog(`<h3>Yakin ingin membuka ${data.name}?</h3><p>Dipakai ${c.need} ${c.label}, sisa ${sisa}.</p>`, () => {
            if (!Progress.buy(key, c.key)) return;
            updateCoins(); openShop(); buildFighterList(); buildArenaList();
          });
        };
      }
      list.appendChild(row);
    }
  }
  updateCoins();
  document.getElementById('shop').classList.add('show');
}
document.getElementById('btnShop').onclick = openShop;
document.getElementById('closeShop').onclick = () => document.getElementById('shop').classList.remove('show');

function buildFighterList() {
  const list = document.getElementById('fighterList');
  list.innerHTML = '';
  for (const [key, data] of Object.entries(ROSTER)) {
    if (data.arcadeOnly) continue;
    const b = document.createElement('button');
    b.className = 'pcard' + (key === selectedKey ? ' selected' : '');
    b.innerHTML = `
      <img alt="${data.name}" style="display:none">
      <div class="pc-blank">${data.name[0]}</div>
      <b class="pc-name">${data.name}</b>
      <span class="pc-note">${data.note}</span>
      <span class="pc-stat">Darah<i style="--v:${(data.hp - 340) / 200}"></i></span>
      <span class="pc-stat">Lari<i style="--v:${(data.speed - 2.6) / 1.8}"></i></span>
    `;
    renderThumb('fighter', key, data, b.querySelector('img'));
    b.onclick = () => {
      selectedKey = key;
      localStorage.setItem('rift_hero', key);
      list.querySelectorAll('.pcard').forEach(c => c.classList.remove('selected'));
      b.classList.add('selected');
      showFighterPreview(key);
    };
    lockCard(b, key, buildFighterList);
    list.appendChild(b);
  }
}

function buildArenaList() {
  const list = document.getElementById('arenaList');
  list.innerHTML = '';
  for (const [key, data] of Object.entries(ARENAS)) {
    if (data.arcadeOnly && !Progress.TEST) continue; // mode tes: semua arena tampil
    const b = document.createElement('button');
    b.className = 'pcard' + (key === selectedArenaKey ? ' selected' : '');
    b.innerHTML = `
      <img alt="${data.name}" style="display:none">
      <div class="pc-blank">${data.name[0]}</div>
      <b class="pc-name">${data.name}</b>
      <span class="pc-note">${data.desc}</span>
    `;
    renderThumb('arena', key, data, b.querySelector('img'));
    b.onclick = () => {
      selectedArenaKey = key;
      localStorage.setItem('rift_arena', key);
      list.querySelectorAll('.pcard').forEach(c => c.classList.remove('selected'));
      b.classList.add('selected');
      updateArenaPreview(key);
    };
    lockCard(b, key, buildArenaList);
    list.appendChild(b);
  }
}

function updateArenaPreview(key) {
  const A = ARENAS[key];
  document.getElementById('previewArenaName').textContent = A.name;
  document.getElementById('previewArenaDesc').textContent = A.desc;
  buildArenaPreview(key);
}

function openPrematch() {
  const arc = Arcade.active();
  document.body.classList.toggle('arcade-pick', arc);
  document.getElementById('toArenaStep').textContent = arc ? 'Start Arcade' : 'Lanjut';
  if ((ARENAS[selectedArenaKey].arcadeOnly && !Progress.TEST) || !Progress.isOpen(selectedArenaKey)) selectedArenaKey = 'oldStage';
  if (ROSTER[selectedKey].arcadeOnly || !Progress.isOpen(selectedKey)) selectedKey = 'ch06';
  setState('prematch');
  closeAllPanels();
  stepFighter.style.display = 'flex';
  stepArena.style.display = 'none';
  stepDot1.classList.add('active');
  stepDot2.classList.remove('active');
  buildFighterList();
  initFighterPreview();
  showFighterPreview(selectedKey);
  initArenaPreview();
  updateArenaPreview(selectedArenaKey);
}

document.getElementById('playMatchBtn').onclick = () => {
  enterFullscreenLandscape();
  document.getElementById('levelPick').classList.add('show');
};
document.getElementById('levelPick').onclick = e => {
  const level = e.target.dataset.level;
  if (level === undefined) return;
  document.getElementById('levelPick').classList.remove('show');
  if (!level) return; // tombol Balik
  currentMode = 'ai';
  settings.difficulty = level;
  localStorage.setItem('rift_difficulty', level);
  openPrematch();
};
document.getElementById('backToLobby').onclick = () => setState('lobby');
document.getElementById('toArenaStep').onclick = () => {
  if (Arcade.active()) return Arcade.tower(); // arena Arcade sudah ditentukan per stage
  stepFighter.style.display = 'none';
  stepArena.style.display = 'flex';
  stepDot1.classList.remove('active');
  stepDot2.classList.add('active');
  buildArenaList();
  updateArenaPreview(selectedArenaKey);
};
document.getElementById('backToFighter').onclick = () => {
  stepArena.style.display = 'none';
  stepFighter.style.display = 'flex';
  stepDot1.classList.add('active');
  stepDot2.classList.remove('active');
};

// ========================================
// SCENE TARUNG 3D & ARENA HDR + TEKSTUR TANAH
// ========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color('#090d17');
scene.fog = new THREE.Fog('#090d17', 24, 85);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 400);
const renderer = new THREE.WebGLRenderer({ antialias: !isCoarseTouch, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, getPixelRatioCap()));
renderer.shadowMap.enabled = settings.quality === 'high' && !isCoarseTouch;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('fightLayer').appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xa7c9ff, 0x271b1a, 1.35);
scene.add(hemiLight);
const mainLight = new THREE.DirectionalLight(0xffe6cc, 2.1);
mainLight.position.set(-4, 12, 7);
scene.add(mainLight);
const rimLight = new THREE.DirectionalLight(0x66ccff, 1.6);
rimLight.position.set(5, 4, -6);
scene.add(rimLight);

let arenaGroup = null;
const atmoParticles = [];

function buildAtmosphereParticles() {
  for (const p of atmoParticles) {
    scene.remove(p);
    p.material.dispose();
  }
  atmoParticles.length = 0;

  const count = isCoarseTouch ? 14 : 30;
  const color = ['scifiStage', 'teleport', 'garage'].includes(selectedArenaKey) ? 0xa9c4d6 : 0xe89a4a;
  for (let i = 0; i < count; i++) {
    const m = makeMote(color);
    m.position.set((Math.random() - 0.5) * 16, Math.random() * 5, (Math.random() - 0.5) * 6);
    m.userData.vy = 0.3 + Math.random() * 0.6;
    m.userData.vx = (Math.random() - 0.5) * 0.3;
    scene.add(m);
    atmoParticles.push(m);
  }
}

function updateAtmosphere(dt) {
  for (const p of atmoParticles) {
    p.position.y += p.userData.vy * dt;
    p.position.x += p.userData.vx * dt;
    if (p.position.y > 5.5) p.position.y = 0.2;
    if (p.position.x > 8) p.position.x = -8;
    if (p.position.x < -8) p.position.x = 8;
  }
}

async function buildArenaVisuals() {
  if (arenaGroup) {
    scene.remove(arenaGroup);
    arenaGroup.traverse(o => {
      if (!o.userData?.owned) return;
      o.geometry?.dispose?.();
      if (Array.isArray(o.material)) o.material.forEach(m => m.dispose?.());
      else o.material?.dispose?.();
    });
  }
  const A = { ...ARENAS[selectedArenaKey], key: selectedArenaKey };
  arenaGroup = new THREE.Group();
  scene.add(arenaGroup);
  scene.background = new THREE.Color(A.sky);
  scene.fog.color.set(A.fog);
  scene.fog.near = A.fogNear;
  scene.fog.far = A.fogFar;
  hemiLight.color.set(A.hemiSky);
  hemiLight.groundColor.set(A.hemiGround);
  mainLight.color.set(A.mainColor);
  mainLight.intensity = A.mainIntensity;

  await applyArenaSkyAndEnv(scene, A);

  const group = arenaGroup;
  const stage = await loadArenaModel(A);
  if (stage) group.add(stage);
  else {
    const floor = await makeDirtFloor(A, 18);
    floor.rotation.x = -Math.PI / 2;
    floor.userData.owned = true;
    group.add(floor);
  }

  buildAtmosphereParticles();
}

// ========================================
// EFEK 3D (HIT-SPARK, PROYEKTIL, SHOCKWAVE) & COMBO
// ========================================
const projectiles3D = [];
const fx = createFX(scene, { touch: isCoarseTouch, enabled: () => settings.fx });
// Tekstur dimuat dari awal supaya pukulan pertama tidak kosong
['smoke_01', 'smoke_04', 'smoke_07', 'dirt_02', 'scorch_01', 'scratch_01'].forEach(fxTex);

function spawnFireball3D(attacker, isSuper = false) {
  const dir = Math.sign(attacker.facing || 1);
  const art = fx.projectile(isSuper, dir);
  art.group.position.set(attacker.x + dir * 0.9, attacker.model.position.y + 1.15, 0);
  scene.add(art.group);
  projectiles3D.push({
    mesh: art.group,
    art,
    owner: attacker,
    dir,
    speed: isSuper ? 11.5 : 8.5,
    damage: isSuper ? 110 : 42,
    isSuper,
    life: 2.0
  });
}

function removeProjectile(pr) {
  scene.remove(pr.mesh);
  pr.art.dispose();
}

function clearProjectiles() {
  projectiles3D.forEach(removeProjectile);
  projectiles3D.length = 0;
}

function updateProjectiles3D(dt) {
  for (let i = projectiles3D.length - 1; i >= 0; i--) {
    const pr = projectiles3D[i];
    pr.life -= dt;
    pr.mesh.position.x += pr.dir * pr.speed * dt;
    pr.art.update(dt);

    const target = pr.owner === player ? enemy : player;
    if (target && !target.dead && gameState === 'fight') {
      const dx = Math.abs(target.x - pr.mesh.position.x);
      const dy = Math.abs((target.model.position.y + 1.0) - pr.mesh.position.y);
      if (dx < 0.85 && dy < 1.15) {
        damage(pr.owner, target, pr.damage, pr.isSuper);
        removeProjectile(pr);
        projectiles3D.splice(i, 1);
        continue;
      }
    }
    if (pr.life <= 0 || Math.abs(pr.mesh.position.x) > 10) {
      removeProjectile(pr);
      projectiles3D.splice(i, 1);
    }
  }
}

// Tulisan bunyi ala komik yang muncul di tempat kena
function floatingText(pos, text, color = '#ffe45e', size = 24) {
  if (!settings.fx) return;
  camera.updateMatrixWorld();
  const v = pos.clone().add(new THREE.Vector3(0, 0.45, 0)).project(camera);
  if (v.z > 1 || v.z < -1) return;
  const x = (v.x + 1) / 2 * innerWidth + (Math.random() - 0.5) * 60;
  const y = (1 - v.y) / 2 * innerHeight;
  if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return;
  const el = document.createElement('div');
  el.className = 'onoma';
  el.textContent = text;
  el.style.cssText = `left:${x}px;top:${y}px;font-size:${size * 1.5}px;color:${color};--tilt:${(Math.random() - 0.5) * 24}deg`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 600);
}

const bigComboEl = document.getElementById('bigCombo');
let bigComboTimer = 0;

function showBigCombo(count) {
  if (count < 2 || !bigComboEl) return;
  bigComboEl.textContent = count + '×';
  let color = '#ffe45e', label = '';
  if (count >= 10) { color = '#ff3355'; label = 'SADIS!'; }
  else if (count >= 7) { color = '#ff8844'; label = 'GILA!'; }
  else if (count >= 5) { color = '#00f0ff'; label = 'MANTAP!'; }
  bigComboEl.style.color = color;
  bigComboEl.classList.add('show');
  bigComboEl.classList.remove('shake');
  void bigComboEl.offsetWidth;
  bigComboEl.classList.add('shake');
  bigComboTimer = 1.0;
  if (label) floatingText(new THREE.Vector3(0, 2.4, 0), label, color, 34);
}

function updateBigCombo(dt) {
  if (bigComboTimer > 0) {
    bigComboTimer -= dt;
    if (bigComboTimer <= 0) bigComboEl?.classList.remove('show');
  }
}

// ========================================
// WEB AUDIO API & TRANSISI
// ========================================
function ensureAudio() { Audio3.unlock(); }

const curtainEl = document.getElementById('curtain');
const curtainText = document.getElementById('curtainText');
function playCurtainTransition(label, onMid) {
  if (!curtainEl) { if (onMid) onMid(); return; }
  curtainText.textContent = label;
  curtainEl.classList.add('closed');
  setTimeout(() => curtainEl.classList.add('show-text'), 360);
  setTimeout(() => { if (onMid) onMid(); }, 680);
  setTimeout(() => curtainEl.classList.remove('show-text'), 1150);
  setTimeout(() => curtainEl.classList.remove('closed'), 1350);
}

// ========================================
// PETARUNG .FBX, ANIMATIONMIXER & COMBAT
// ========================================
let player = null;
let enemy = null;
let loopStarted = false;

function makeFighter(sceneObj, x, data, displayName) {
  const model = SkeletonUtils.clone(sceneObj);
  normalizeModelHeight(model, 1.85);
  model.position.set(x, 0, 0);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (Array.isArray(o.material)) o.material = o.material.map(m => m.clone());
    else if (o.material) o.material = o.material.clone();
  });
  const fighter = {
    model, x, y: 0, facing: x < 0 ? 1 : -1,
    hp: data.hp, maxHp: data.hp, speed: data.speed,
    superEnergy: 0, maxSuper: 100,
    name: displayName || data.name,
    attack: null, attackTime: 0, cooldown: 0, stun: 0,
    blocking: false, crouching: false, dodging: 0, dodgeAnim: 'dodgeF',
    invincible: 0, aiTimer: 0, walk: 0,
    dead: false, startX: x, attackHit: false,
    vx: 0, vy: 0, vz: 0,
    mixer: null, actions: {}, currentAction: null, currentAnimName: ''
  };
  scene.add(model);
  fighter.shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
  );
  fighter.shadow.rotation.x = -Math.PI / 2;
  fighter.shadow.position.set(x, 0.02, 0);
  scene.add(fighter.shadow);
  return fighter;
}

const IN_PLACE = new Set(['walkBack', 'getUp', 'dizzy', 'headHit', 'bodyHit', 'elbow', 'bodyCombo', 'sideKick', 'mmaKick', 'knee']);
function lockRootMotion(clip) {
  for (const t of clip.tracks) {
    if (!/Hips\.position$/.test(t.name)) continue;
    const v = t.values;
    for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
  }
}

function setupMixer(f) {
  f.mixer = new THREE.AnimationMixer(f.model);
  f.actions = {};
  f.currentAction = null;
  f.currentAnimName = '';
  for (const [name, clip] of Object.entries(animClips)) {
    const action = f.mixer.clipAction(fitClip(f.model, clip));
    if (ONE_SHOT_ANIMS.has(name)) {
      action.setLoop(THREE.LoopOnce);
      action.clampWhenFinished = (name === 'ko' || name === 'flyingBack');
    }
    f.actions[name] = action;
  }
  playAnim(f, 'idle', 0);
}

const ANIM_TARGET = { hit: 0.3, headHit: 0.3, bodyHit: 0.3, getUp: 0.6, knee: 0.9, dodgeF: 0.34, dodgeB: 0.34, dodgeL: 0.34, dodgeR: 0.34 };

function playAnim(f, name, fadeTime = 0.14) {
  if (name === 'super') name = f.rageUsed && f.actions?.knee ? 'knee' : 'special';
  if (!f.actions?.[name] && name === 'victory') name = f.actions?.cheering ? 'cheering' : 'special';
  if (!f.actions?.[name] || f.currentAnimName === name) return;
  const next = f.actions[name];
  const want = attacks[name]?.duration ?? ANIM_TARGET[name];
  const speed = want ? THREE.MathUtils.clamp(next.getClip().duration / want, 0.8, 3) : 1;
  next.reset().setEffectiveTimeScale(speed).fadeIn(fadeTime).play();
  if (f.currentAction !== next) f.currentAction?.fadeOut(fadeTime);
  f.currentAction = next;
  f.currentAnimName = name;
}

const attacks = {
  jab:        { damage: 22, duration: 0.34, range: 2.45 },
  cross:      { damage: 30, duration: 0.42, range: 2.65 },
  hook:       { damage: 38, duration: 0.50, range: 2.55 },
  uppercut:   { damage: 46, duration: 0.56, range: 2.40 },
  kick:       { damage: 42, duration: 0.58, range: 2.95 },
  sweep:      { damage: 36, duration: 0.55, range: 2.80 },
  frontSweep: { damage: 40, duration: 0.56, range: 2.85 },
  special:    { damage: 42, duration: 0.65, range: 3.10 },
  elbow:      { damage: 40, duration: 0.55, range: 2.45 },
  bodyCombo:  { damage: 44, duration: 0.65, range: 2.55 },
  sideKick:   { damage: 48, duration: 0.62, range: 3.05 },
  mmaKick:    { damage: 52, duration: 0.70, range: 2.85 },
  super:      { damage: 120, duration: 0.95, range: 4.20 }
};

let gameState = 'menu';
// Skor ronde untuk kedua petarung; dipakai HUD dan logika hasil pertandingan.
let wins = [0, 0];
let round = 1;
let timer = 99;
let cameraShake = 0;
let globalSlow = 0;
let hitStop = 0, posed = false;

// Percikan di titik kena
function spark(pos, big) {
  const v = pos.clone().project(camera), el = document.createElement('div');
  el.className = big ? 'spark big' : 'spark';
  el.style.left = (v.x + 1) * 50 + '%';
  el.style.top = (1 - v.y) * 50 + '%';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 260);
}

// Bar Drive: 6 kotak, menghindar makan 1, isi lagi pelan-pelan
const driveBars = [...document.querySelectorAll('#hud .side')].map(side => {
  const d = side.appendChild(document.createElement('div'));
  d.className = 'drive';
  for (let i = 0; i < 6; i++) d.appendChild(document.createElement('i'));
  return d;
});
const winDots = [...document.querySelectorAll('#hud .side')].map(side => {
  const d = side.appendChild(document.createElement('div'));
  d.className = 'wins';
  d.append(document.createElement('i'), document.createElement('i'));
  return d;
});
function updateDrive(dt) {
  winDots.forEach((d, n) => [...d.children].forEach((c, i) => c.classList.toggle('on', i < wins[n])));
  [player, enemy].forEach((f, n) => {
    if (!f) return;
    if (gameState === 'fight') f.drive = Math.min(6, (f.drive ?? 6) + dt * 0.45);
    [...driveBars[n].children].forEach((c, i) => c.classList.toggle('on', i < Math.floor(f.drive ?? 6)));
  });
}
let combo = 0;
let comboTime = 0;
let comboScaling = 1.0;
let comboChainWindow = 0;
let hitstop = 0;
let introTime = 0;
let endTime = 0;
let matchWinner = null;
let matchReason = '';

let cine = 0;
let cineFighter = null;

function canRage(f) {
  return !!f && !f.rageUsed && f.hp > 0 && f.hp / f.maxHp < 0.25;
}

function hitAnimFor(move) {
  if (['jab', 'cross', 'hook', 'elbow', 'uppercut'].includes(move)) return 'headHit';
  if (['kick', 'sideKick', 'mmaKick', 'bodyCombo'].includes(move)) return 'bodyHit';
  return 'hit';
}

// Teriakan dibatasi supaya tidak berisik
// Balasan saat kena pukulan keras, dibatasi 12 detik sekali
let lastReply = 0;
function reply(f) {
  const lang = localStorage.getItem('rift_voice_lang') || 'id';
  const list = CHARACTERS[f.key]?.[lang]?.reply;
  const now = performance.now();
  if (!list || now - lastReply < 12000 || Math.random() > 0.5) return;
  lastReply = now;
  Audio3.speakText(list[Math.floor(Math.random() * list.length)], { lang: lang === 'id' ? 'id-ID' : 'en-US', ...VOICE_STYLE[f.key], voiceKey: f.key });
}

function shout(f, line) {
  const now = performance.now();
  if (now - (f.lastShout || 0) < 2500) return;
  f.lastShout = now;
  if (Math.random() < 0.6) Audio3.voice(f.key + '_' + line);
  else Audio3.bark(f.key, line);
}

// ---------- PERCAKAPAN SEBELUM BERTARUNG ----------
const DIALOG = {
 "vs_bigvegas_ch24": [
  [
   "bigvegas",
   "Hei bocah, yakin mau lawan aku? Badanmu kurus begitu."
  ],
  [
   "ch24",
   "Badan besar belum tentu cepat, Om. Coba tangkap aku."
  ]
 ],
 "vs_bigvegas_kachujin": [
  [
   "bigvegas",
   "Nona, pedangmu simpan saja. Ini urusan tinju."
  ],
  [
   "kachujin",
   "Tanpa pedang pun, aku masih bisa membuatmu berlutut."
  ]
 ],
 "vs_bigvegas_nightshade": [
  [
   "bigvegas",
   "Keluar dari bayangan! Aku tidak suka main petak umpet."
  ],
  [
   "nightshade",
   "Kamu tidak akan lihat pukulanku datang, raksasa."
  ]
 ],
 "vs_bigvegas_vampire": [
  [
   "bigvegas",
   "Kamu pucat sekali. Sudah makan belum?"
  ],
  [
   "vampire",
   "Belum. Dan kamu kelihatannya cukup mengenyangkan."
  ]
 ],
 "vs_ch24_kachujin": [
  [
   "ch24",
   "Akhirnya ketemu juga. Kali ini aku tidak akan kalah."
  ],
  [
   "kachujin",
   "Terakhir kali kamu juga bilang begitu."
  ]
 ],
 "vs_ch24_nightshade": [
  [
   "ch24",
   "Aku sudah hafal semua trikmu."
  ],
  [
   "nightshade",
   "Semua? Kamu baru lihat separuhnya."
  ]
 ],
 "vs_ch24_vampire": [
  [
   "ch24",
   "Katanya kamu abadi. Ayo kita buktikan."
  ],
  [
   "vampire",
   "Anak muda, aku sudah bertarung sebelum kakekmu lahir."
  ]
 ],
 "vs_kachujin_nightshade": [
  [
   "kachujin",
   "Orang yang bersembunyi biasanya takut kalah."
  ],
  [
   "nightshade",
   "Dan orang yang banyak bicara biasanya kalah duluan."
  ]
 ],
 "vs_kachujin_vampire": [
  [
   "kachujin",
   "Desaku hilang gara-gara makhluk sepertimu."
  ],
  [
   "vampire",
   "Dendam, ya? Darah yang marah rasanya lebih manis."
  ]
 ],
 "vs_nightshade_vampire": [
  [
   "nightshade",
   "Malam ini milikku, bukan milikmu."
  ],
  [
   "vampire",
   "Malam tidak pernah punya dua penguasa."
  ]
 ]
};
let talk = null;

function startDialog() {
  const lang = localStorage.getItem('rift_voice_lang') || 'id';
  const makeLine = key => {
    const data = CHARACTERS[key]?.[lang] || CHARACTERS[key]?.en;
    const lines = data?.intro || [];
    return { who: key, text: lines[Math.floor(Math.random() * lines.length)] || 'Prepare yourself!', file: `character_${key}` };
  };
  const lines = [makeLine(player.key), makeLine(enemy.key)];
  gameState = 'dialog';
  // Pertahankan animasi pemanasan selama dua baris pre-fight dibacakan.
  playAnim(player, 'excited', 0.12);
  playAnim(enemy, 'excited', 0.12);
  talk = { lines, i: -1, t: 99, lang };
  Audio3.duck(true);
  nextLine();
}

function nextLine() {
  if (!talk) return;
  const line = talk.lines[++talk.i];
  if (!line) return endDialog();
  const current = talk, index = talk.i;
  talk.t = 12; // batas aman; normalnya lanjut begitu suara selesai
  talk.speaker = line.who === player.key ? player : enemy;
  document.getElementById('subName').textContent = ROSTER[line.who].name;
  document.getElementById('subText').textContent = line.text;
  document.getElementById('subtitle').className = talk.speaker === player ? 'show' : 'show right';
  const style = VOICE_STYLE[line.who] || {};
  Audio3.speakText(line.text, { lang: talk.lang === 'id' ? 'id-ID' : 'en-US', ...style, voiceKey: line.who }).then(() => { if (talk === current && talk.i === index) talk.t = 0; });
}

function hideDialog() {
  talk = null;
  document.getElementById('subtitle').className = '';
  Audio3.stopVoice('char');
  Audio3.stopSpeech();
  Audio3.duck(false);
}

function endDialog() {
  hideDialog();
  startRoundIntro();
}

document.getElementById('subtitle')?.addEventListener('click', () => { if (talk) endDialog(); });
addEventListener('keydown', e => { if (e.code === 'Enter' && talk && !isPaused) endDialog(); });

function addSuper(f, pts) {
  if (!f) return;
  f.superEnergy = Math.min(f.maxSuper, Math.max(0, f.superEnergy + pts));
}

function startAttack(f, type, isFromRemote = false) {
  if (!f || gameState !== 'fight' || isPaused) return;
  const canCancel = (f === player && comboChainWindow > 0 && type !== 'super');
  if (f.dead || f.stun > 0 || (f.attack && !(canCancel && f.attackHit))) return;
  if (f.cooldown > 0 && !canCancel) return;
  if (f.cooldown > 0 && canCancel) { f.cooldown = 0; comboChainWindow = 0; }
  f.currentAnimName = '';

  if (f === player && (type === 'special' || type === 'super') && currentMode !== 'local2p') Progress.addSpecial();
  if (type === 'super') {
    const rage = canRage(f);
    if (f.superEnergy < f.maxSuper && !rage) return;
    if (rage) f.rageUsed = true;
    else f.superEnergy = 0;
    if (currentMode !== 'online') { cine = 0.8; cineFighter = f; playAnim(f, 'special', 0.05); }
    f.invincible = 0.45;
    f.attack = 'super';
    f.attackTime = 0;
    f.attackHit = false;
    f.cooldown = attacks.super.duration + 0.08;
    f.vx = f.facing * 5.2;
    spawnFireball3D(f, true);
    showMessage(rage ? 'NEKAT!' : 'PAMUNGKAS!');
    setTimeout(() => { if (gameState === 'fight') showMessage(''); }, 800);
    speedLines('#bfeeff', 500);
    fx.darken(1.2);
    fx.splash(new THREE.Vector3(f.x, 1.25, 0), FIGHTER_COLOR[f.key] || 0x2f8fe8, 3.6);
    Audio3.sfx('super');
    Audio3.voice(f.key + (rage ? '_rage' : '_special'));
    cameraShake = 0.35;
    if (currentMode === 'online' && !isFromRemote && f === player && onlineConn?.open) {
      onlineConn.send({ type: 'attack', attack: 'super' });
    }
    return;
  }

  if (type === 'special') {
    f.attack = 'special';
    f.attackTime = 0;
    f.attackHit = false;
    f.cooldown = attacks.special.duration + 0.08;
    spawnFireball3D(f, false);
    Audio3.sfx('fire');
    shout(f, 'special');
    if (currentMode === 'online' && !isFromRemote && f === player && onlineConn?.open) {
      onlineConn.send({ type: 'attack', attack: 'special' });
    }
    return;
  }

  if (f.crouching && (type === 'jab' || type === 'cross' || type === 'hook')) type = 'uppercut';

  if (f.crouching && type === 'kick') {
    type = Math.random() < 0.5 ? 'sweep' : 'frontSweep';
  }

  if (!isFromRemote && !f.crouching) {
    if (f.dirX > 0.5 && (type === 'jab' || type === 'cross')) type = 'elbow';
    else if (f.dirX < -0.5 && (type === 'jab' || type === 'cross')) type = 'bodyCombo';
    else if (f.dirX > 0.5 && type === 'kick') type = 'sideKick';
    else if (f.dirX < -0.5 && type === 'kick') type = 'mmaKick';
  }

  f.attack = type;
  f.attackTime = 0;
  f.attackHit = false;
  f.cooldown = attacks[type].duration + 0.08;
  const push = (type === 'kick' || type === 'hook' || type === 'sweep') ? 3.8 : 2.4;
  f.vx = f.facing * push;
  if (type === 'kick' || type === 'uppercut') f.vy = 3.2;

  if (['kick', 'sweep', 'frontSweep', 'sideKick', 'mmaKick'].includes(type)) {
    Audio3.sfx('kick');
  } else {
    Audio3.sfx('punch');
  }

  if (['elbow', 'sideKick', 'mmaKick', 'uppercut'].includes(type)) shout(f, 'shout');

  if (currentMode === 'online' && !isFromRemote && f === player && onlineConn?.open) {
    onlineConn.send({ type: 'attack', attack: type });
  }
}

function damage(attacker, target, amount, isFinisher = false) {
  if (!target || target.invincible > 0 || target.dead || gameState !== 'fight') return;
  if (currentMode === 'online' && attacker === enemy && target === player) return;

  const blocked = target.blocking && !isFinisher;
  let finalDamage = amount;
  if (blocked) finalDamage *= 0.15;
  const counter = !blocked && !!target.attack;
  if (counter) finalDamage *= 1.2;
  const move = attacker.attack;
  let launch = 0;
  let splat = false;
  if (attacker === player && !blocked) {
    stats.hits++;
    stats.maxCombo = Math.max(stats.maxCombo, combo + 1);
    finalDamage *= comboScaling;
    comboScaling = Math.max(0.35, comboScaling * 0.88);
  }
  target.hp = Math.max(0, target.hp - finalDamage);

  addSuper(attacker, blocked ? 5 : (isFinisher ? 0 : 14));
  addSuper(target, blocked ? 8 : 16);
  sf6Hit(attacker, target, blocked, counter, finalDamage);

  const pos = target.model.position.clone();
  pos.y = 1.35;
  const kind = blocked ? 'block' : (isFinisher ? 'super' : (finalDamage >= 30 ? 'heavy' : 'light'));
  fx.hit(pos, kind, attacker.facing);
  const paint = FIGHTER_COLOR[attacker.key] || 0xf5a623;
  if (kind === 'heavy' || kind === 'super') fx.splash(pos, paint, kind === 'super' ? 4.2 : 2.6);
  else if (counter) fx.splash(pos, paint, 2.6);
  if (counter) globalSlow = 0.22;
  if (kind === 'block') floatingText(pos, 'TAK!', '#d6f0ff', 16);
  else if (kind === 'super') { speedLines(); floatingText(pos, 'DUAAR!', '#8fe4ff', 34); fx.mark(target.model.position, 'scorch_01', 2.2); }
  else if (kind === 'heavy') floatingText(pos, ['BUK!', 'DUAK!', 'JDAK!'][Math.random() * 3 | 0], '#ffb020', 26);
  Audio3.sfx(blocked ? 'block' : (isFinisher || finalDamage >= 36 ? 'heavy' : 'hit'));
  cameraShake = blocked ? 0.06 : (isFinisher ? 0.34 : 0.18);
  hitstop = blocked ? 0.035 : (isFinisher ? 0.14 : (finalDamage >= 30 ? 0.09 : 0.055));

  if (target === player) {
    vibrateHP(isFinisher || finalDamage >= 30 ? [55, 30, 80] : 30);
  }

  if (!blocked) {
    target.stun = 0.28;
    target.hitAnim = hitAnimFor(move);
    if (finalDamage >= 30 && target.hp > 0) reply(target);
    globalSlow = Math.max(globalSlow, isFinisher ? 0.08 : 0.03);
    if (settings.fx) {
      hitStop = isFinisher ? 0.14 : 0.06;
      cameraShake = Math.max(cameraShake, isFinisher ? 0.3 : 0.08);
      spark(pos, isFinisher);
    }
    target.vx = attacker.facing * (isFinisher ? 6.5 : 3.2);
    target.attack = null;

    // Launcher: uppercut melempar lawan, pukulan berikutnya menahannya di udara
    if (target.airborne) {
      target.juggle++;
      if (target.juggle <= 6) launch = Math.max(1.8, 4.2 - target.juggle * 0.4);
      target.vx = attacker.facing * 1.6;
    } else if (move === 'uppercut' || (counter && move === 'kick')) {
      target.juggle = 0;
      launch = 7;
      target.vx = attacker.facing * 1.2;
    }
    if (launch) { target.airborne = true; target.getUp = false; target.vy = launch; }

    // Wall splat: serangan berat di tepi arena
    const edge = Math.min(ARENAS[selectedArenaKey]?.arenaRadius || 6.5, 6.2) - 0.4;
    const heavy = isFinisher || ['hook', 'kick', 'sideKick', 'mmaKick', 'elbow'].includes(move);
    if (heavy && !target.airborne && !target.splatted && target.x * attacker.facing >= edge) {
      splat = true;
      target.splatted = true;
      target.stun = 0.9;
      target.vx = 0;
      finalDamage += 20;
      target.hp = Math.max(0, target.hp - 20);
      showCall('NABRAK!');
      cameraShake = 0.4;
    } else if (counter) showCall('KEBACA!');
    else if (launch >= 7) showCall('TERBANG!');
    if (attacker === player) {
      combo++;
      comboTime = 1.4;
      comboChainWindow = 0.42;
      document.getElementById('combo').textContent = combo > 1 ? combo + '× beruntun' : '';
      showBigCombo(combo);
    }
  }
  updateHealth();

  const isKO = target.hp <= 0;
  if (currentMode === 'online' && attacker === player && target === enemy && onlineConn?.open) {
    onlineConn.send({
      type: 'hit_confirm',
      amount: finalDamage,
      blocked,
      ko: isKO,
      launch,
      splat
    });
  }

  if (isKO) {
    target.vx = attacker.facing * 8.5;
    target.vy = 5.2;
    finishByKO(attacker, target);
    fx.slam(target.model.position, true);
    fx.splash(pos, FIGHTER_COLOR[attacker.key] || 0xe2231a, 4.5);
    speedLines('#fff', 420);
    floatingText(pos, 'K.O.!', '#ff3355', 42);
  }
}

// ========================================
// MULTI-TOUCH D-PAD / JOYSTICK & 4 TOMBOL SF
// ========================================
const input = { x: 0, y: 0 };
const joy = document.getElementById('joy');
const knob = document.getElementById('knob');
let joyTouchId = null;

function joyFromTouch(clientX, clientY) {
  if (!joy || !knob) return;
  const r = joy.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const max = r.width * 0.34;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > max) { dx = dx / d * max; dy = dy / d * max; }
  input.x = dx / max;
  input.y = dy / max;
  knob.style.transform = `translate(${dx}px,${dy}px)`;
}

function resetJoyTouch() {
  joyTouchId = null;
  input.x = 0;
  input.y = 0;
  if (knob) knob.style.transform = 'translate(0px,0px)';
}

joy?.addEventListener('touchstart', e => {
  e.preventDefault();
  ensureAudio();
  if (joyTouchId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    joyFromTouch(t.clientX, t.clientY);
  }
}, { passive: false });

joy?.addEventListener('touchmove', e => {
  e.preventDefault();
  if (joyTouchId === null) return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier === joyTouchId) {
      joyFromTouch(t.clientX, t.clientY);
      break;
    }
  }
}, { passive: false });

function onJoyEnd(e) {
  if (joyTouchId === null) return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === joyTouchId) {
      resetJoyTouch();
      break;
    }
  }
}
joy?.addEventListener('touchend', onJoyEnd, { passive: false });
joy?.addEventListener('touchcancel', onJoyEnd, { passive: false });

document.querySelectorAll('[data-sf]').forEach(btn => {
  const sfType = btn.dataset.sf;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    ensureAudio();
    if (isPaused) return;
    btn.classList.add('active-press');
    if (sfType === 'punch') {
      const chain = ['jab', 'cross', 'hook', 'uppercut'];
      startAttack(player, chain[Math.min(combo, 99) % chain.length]);
    } else if (sfType === 'dodge') {
      dodge(player);
    } else {
      startAttack(player, sfType);
    }
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
    btn.addEventListener(ev, () => btn.classList.remove('active-press'));
  }
});

const keys = {};
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
  if (isPaused) return;
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyF' || e.code === 'KeyJ') startAttack(player, 'jab');
  if (e.code === 'KeyG') startAttack(player, 'cross');
  if (e.code === 'KeyH') startAttack(player, 'hook');
  if (e.code === 'KeyB' || e.code === 'KeyK') startAttack(player, 'kick');
  if (e.code === 'KeyR' || e.code === 'KeyL') startAttack(player, 'special');
  if (e.code === 'KeyU') startAttack(player, 'super');
  if (e.code === 'Space') dodge(player);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function getMoveAxis() {
  let x = input.x;
  let y = input.y;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1;
  if (keys.KeyS || keys.ArrowDown) y += 1;

  const pads = getPads();
  // Stik 1 = Player 1 (di Lokal 2P, stik 2 = Player 2)
  const pad = pads[0];
  if (pad) {
    const dz = 0.22;
    if (Math.abs(pad.axes[0] || 0) > dz) x += pad.axes[0];
    if (Math.abs(pad.axes[1] || 0) > dz) y += pad.axes[1];
  }

  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  if (player) player.dirX = x * player.facing;
  if (pad) {
    if (justPressed(pad, 0)) startAttack(player, 'jab');
    if (justPressed(pad, 1)) startAttack(player, 'kick');
    if (justPressed(pad, 2)) startAttack(player, 'special');
    if (justPressed(pad, 3)) dodge(player);
    if (justPressed(pad, 5)) startAttack(player, 'super');
  }

  if (player && gameState === 'fight' && player.stun <= 0 && !player.dead && !player.attack) {
    const movingAway = Math.abs(x) > 0.25 && (x * player.facing < -0.2);
    player.blocking = movingAway || !!keys.KeyC;
    player.crouching = y > 0.45;
    if (y < -0.55 && player.model.position.y <= 0.01 && player.vy <= 0) {
      player.vy = 6.4;
      fx.dust(player.model.position, 3, 0.6);
      Audio3.sfx('jump');
    }
  } else if (player) {
    player.blocking = false;
    player.crouching = false;
  }

  return { x, y };
}

function dodge(f) {
  if (!f || f.cooldown > 0 || f.stun > 0 || gameState !== 'fight' || isPaused) return;
  if ((f.drive ?? 6) < 1) return;
  f.drive = (f.drive ?? 6) - 1;
  f.dodging = 0.34;
  f.invincible = 0.24;
  f.cooldown = 0.5;
  f.dodgeAnim = 'dodgeB';
  f.vx = -f.facing * 5.5;
  fx.dust(f.model.position, 4, 0.7);
  Audio3.sfx('dodge');
}

function getPads() {
  return navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
}

const padHeld = {};
function justPressed(pad, i) {
  const k = pad.index + ':' + i;
  const now = !!pad.buttons[i]?.pressed;
  const was = padHeld[k];
  padHeld[k] = now;
  return now && !was;
}

function updateGamepadP2(dt) {
  if (!enemy || enemy.dead || enemy.stun > 0 || gameState !== 'fight') return;
  const pads = getPads();
  const pad = pads[1];
  if (!pad) return;
  const dz = 0.22;
  const gx = Math.abs(pad.axes[0] || 0) > dz ? pad.axes[0] : 0;
  const gy = Math.abs(pad.axes[1] || 0) > dz ? pad.axes[1] : 0;
  enemy.blocking = !enemy.attack && gx * enemy.facing < -0.2;
  enemy.crouching = gy > 0.45;
  enemy.dirX = gx * enemy.facing;
  if (gy < -0.55 && enemy.model.position.y <= 0.01 && enemy.vy <= 0) enemy.vy = 6.4;
  if (enemy.dodging <= 0 && !enemy.attack) {
    enemy.x += gx * enemy.speed * (enemy.blocking ? 0.35 : 1) * dt;
  }
  if (justPressed(pad, 0)) startAttack(enemy, 'jab');
  if (justPressed(pad, 1)) startAttack(enemy, 'kick');
  if (justPressed(pad, 2)) startAttack(enemy, 'special');
  if (justPressed(pad, 3)) dodge(enemy);
  if (justPressed(pad, 5)) startAttack(enemy, 'super');
}

// Tiap tingkat beda cara mikirnya, bukan cuma beda angka kecepatan
const AI_LEVELS = {
  // jeda antar serangan, peluang nangkis/menghindar/menghukum, laju jalan, kombo maksimal
  easy:   { wait: [0.55, 1.0], block: 0.3,  dodge: 0.08, punish: 0.25, move: 0.8,  combo: 2, attack: 0.85, superUse: 0.6, moves: ['jab', 'cross', 'hook', 'kick', 'sweep', 'uppercut'] },
  normal: { wait: [0.15, 0.4], block: 0.75, dodge: 0.3,  punish: 0.85, move: 1.15, combo: 4, attack: 1,    superUse: 1,   moves: ['jab', 'cross', 'hook', 'kick', 'sweep', 'uppercut'] },
  hard:   { wait: [0.05, 0.16], block: 0.92, dodge: 0.5,  punish: 1,    move: 1.45, combo: 6, attack: 1,    superUse: 1,   moves: ['jab', 'cross', 'hook', 'kick', 'sweep', 'uppercut'] }
};

// Arcade Mudah dan Sedang dibuat sedikit lebih menantang; Latihan tidak berubah
const AI_ARCADE = {
  easy:   { ...AI_LEVELS.easy,   wait: [0.35, 0.75], block: 0.45, dodge: 0.14, punish: 0.45, move: 0.95, combo: 3, attack: 0.92 },
  normal: { ...AI_LEVELS.normal, wait: [0.1, 0.3],   block: 0.83, dodge: 0.38, punish: 0.93, move: 1.28, combo: 5 },
  hard: AI_LEVELS.hard
};

function updateAI(dt) {
  if (!enemy || gameState !== 'fight' || enemy.stun > 0 || enemy.dead) { if (enemy) enemy.chain = 0; return; }
  const ai = (Arcade.active() ? AI_ARCADE[Arcade.level()] : AI_LEVELS[settings.difficulty]) || AI_LEVELS.normal;
  const dx = player.x - enemy.x;
  const dist = Math.abs(dx);
  const dir = dist > 0.01 ? Math.sign(dx) : 0;
  enemy.aiTimer -= dt;
  const inRange = ai.moves.filter(m => attacks[m] && attacks[m].range > dist);
  const hit = () => startAttack(enemy, inRange[Math.random() * inRange.length | 0]);

  // Sekali tiap serangan pemain: putuskan mau nangkis, menghindar, atau diam
  if (!player.attack) {
    // Pemain baru selesai menyerang: hukum balik
    if (enemy.saw && !enemy.attack && inRange.length && Math.random() < ai.punish) { hit(); enemy.chain = ai.combo - 1; }
    enemy.saw = false;
    enemy.guard = false;
  } else if (!enemy.saw) {
    enemy.saw = true;
    enemy.guard = Math.random() < ai.block;
    if (dist < 2.6 && Math.random() < ai.dodge) dodge(enemy);
  }

  if (!enemy.attack) {
    enemy.blocking = !!enemy.guard && dist <= 2.25;
    if (dist > 1.9) enemy.x += dir * enemy.speed * 0.75 * ai.move * dt;
    else if (dist < 1.0) enemy.x -= dir * enemy.speed * 0.42 * ai.move * dt;
    // Lanjutkan kombo
    if (enemy.chain > 0 && inRange.length && !enemy.blocking) { enemy.chain--; hit(); }
  }

  if (enemy.aiTimer <= 0 && !enemy.attack && !enemy.blocking) {
    enemy.aiTimer = ai.wait[0] + Math.random() * (ai.wait[1] - ai.wait[0]);
    if (Math.random() > ai.attack) return;
    if ((enemy.superEnergy >= enemy.maxSuper || canRage(enemy)) && dist < 3.8 && Math.random() < ai.superUse) {
      startAttack(enemy, 'super');
    } else if (inRange.length) {
      hit();
      enemy.chain = Math.random() * ai.combo | 0;
    } else if (dist > 2.8 && Math.random() < 0.45) {
      startAttack(enemy, 'special');
    }
  }
}

function animateFighter(f, dt) {
  if (!f.mixer) return;
  f.mixer.update(dt);
  if (f.dead) { playAnim(f, f.actions.flyingBack ? 'flyingBack' : 'ko', 0.12); return; }
  if (f.airborne) { playAnim(f, f.actions.flyingBack ? 'flyingBack' : 'ko', 0.08); return; }
  if (f.stun > 0) {
    let n = f.splatted && f.actions.dizzy ? 'dizzy' : (f.getUp && f.actions.getUp ? 'getUp' : (f.hitAnim || 'hit'));
    playAnim(f, f.actions[n] ? n : 'hit', 0.08);
    return;
  }
  f.getUp = false;
  if (f.dodging > 0) { playAnim(f, f.dodgeAnim || 'dodgeB', 0.06); return; }
  if (f.attack) {
    const a = attacks[f.attack];
    f.attackTime += dt;
    const p = Math.min(1, f.attackTime / a.duration);
    playAnim(f, f.attack, 0.08);
    if (f.attack !== 'special' && f.attack !== 'super' && p > 0.25 && p < 0.75 && !f.attackHit) {
      const target = f === player ? enemy : player;
      const distance = Math.abs(target.x - f.x);
      const yDiff = Math.abs(target.model.position.y - f.model.position.y);
      if (distance < a.range && yDiff < (target.airborne ? 2.6 : 1.2)) {
        const inFront = (target.x - f.x) * f.facing > -0.25;
        if (inFront) { f.attackHit = true; damage(f, target, a.damage, f.attack === 'super'); }
      }
    }
    if (f.attackTime >= a.duration) f.attack = null;
    return;
  }
  const foe = f === player ? enemy : player;
  if (f.blocking && !foe.attack && f.walk > 0.1 && f.actions.walkBack) playAnim(f, 'walkBack', 0.14);
  else if (f.blocking) playAnim(f, 'block', 0.1);
  else if (f.crouching) playAnim(f, 'crouch', 0.12);
  else if (f.walk > 0.1) playAnim(f, 'walk', 0.14);
  else playAnim(f, 'idle', 0.18);
}

// ========================================
// LOGIKA RONDE (K.O. LANGSUNG TAMAT / SERI LANJUT / RONDE 3 CEK HP)
// ========================================
function updateHealth() {
  if (!player || !enemy) return;
  document.getElementById('php').style.width = Math.max(0, (player.hp / player.maxHp) * 100) + '%';
  document.getElementById('ehp').style.width = Math.max(0, (enemy.hp / enemy.maxHp) * 100) + '%';

  const s1 = Math.round((player.superEnergy / player.maxSuper) * 100);
  const s2 = Math.round((enemy.superEnergy / enemy.maxSuper) * 100);
  const p1Bar = document.getElementById('p1SuperBar');
  const p2Bar = document.getElementById('p2SuperBar');
  const sfSuperBtn = document.getElementById('sfBtnSUPER');
  if (p1Bar) {
    p1Bar.style.width = s1 + '%';
    p1Bar.classList.toggle('ready', s1 >= 100);
  }
  if (p2Bar) {
    p2Bar.style.width = s2 + '%';
    p2Bar.classList.toggle('ready', s2 >= 100);
  }
  document.getElementById('p1SuperPct').textContent = s1 + '%';
  document.getElementById('p2SuperPct').textContent = s2 + '%';
  if (s1 >= 100 && sfSuperBtn && !sfSuperBtn.classList.contains('ready') && gameState === 'fight') Audio3.sfx('ready');
  sfSuperBtn?.classList.toggle('ready', s1 >= 100 || canRage(player));
  // Jejak damage (bar putih menyusul) & peringatan darah sekarat
  document.getElementById('phpGhost').style.width = document.getElementById('php').style.width;
  document.getElementById('ehpGhost').style.width = document.getElementById('ehp').style.width;
  document.getElementById('php').classList.toggle('low', player.hp / player.maxHp < 0.25);
  document.getElementById('ehp').classList.toggle('low', enemy.hp / enemy.maxHp < 0.25);
}

function showCall(text) {
  showMessage(text);
  setTimeout(() => {
    if (document.getElementById('message').textContent === text) showMessage('');
  }, 650);
}

function showMessage(text) { document.getElementById('message').textContent = text; }

function startMatch(withDialog = false) {
  isPaused = false;
  document.getElementById('pauseOverlay')?.classList.remove('show');
  round = 1;
  matchWinner = null;
  matchReason = '';
  clearProjectiles();
  stats.hits = 0; stats.maxCombo = 0;
  Audio3.duck(false);
  Audio3.stopMusic();
  if (withDialog && currentMode !== 'online') {
    for (const f of [player, enemy]) { f.x = f.startX; f.model.position.set(f.x, 0, 0); f.hp = f.maxHp; f.dead = false; playAnim(f, 'idle', 0); }
    updateHealth();
    document.getElementById('round').textContent = 'ROUND 1';
    document.getElementById('timer').textContent = '99';
    showMessage('');
    startDialog();
  } else startRoundIntro();
}

function startRoundIntro() {
  timer = 99;
  clearProjectiles();
  for (const f of [player, enemy]) {
    f.hp = f.maxHp;
    f.dead = false;
    f.attack = null; f.attackTime = 0; f.cooldown = 0; f.stun = 0;
    f.blocking = false; f.crouching = false; f.dodging = 0; f.invincible = 0;
    f.vx = 0; f.vy = 0; f.vz = 0;
    f.airborne = false; f.getUp = false; f.dirX = 0; f.hitAnim = 'hit'; f.juggle = 0; f.splatted = false; f.rageUsed = false;
    f.x = f.startX;
    f.model.position.set(f.startX, 0, 0);
    f.model.rotation.set(0, 0, 0);
    playAnim(f, 'excited', 0.12);
  }
  combo = 0; comboScaling = 1.0; comboChainWindow = 0; hitstop = 0; cine = 0;
  fx.clear();
  updateHealth();
  document.getElementById('combo').textContent = '';
  bigComboEl?.classList.remove('show');
  document.getElementById('round').textContent = 'ROUND ' + round;
  document.getElementById('timer').textContent = '99';
  if (Arcade.active()) { timer = 60; document.getElementById('timer').textContent = '60'; }
  gameState = 'intro';
  introTime = 3.4;
  document.body.classList.add('round-monochrome');
  setTimeout(() => document.body.classList.remove('round-monochrome'), 1000);
  posed = false;
  matchWinner = null;
  if (round === 1) wins = [0, 0];
  if (player) player.drive = 6;
  if (enemy) enemy.drive = 6;
  showMessage(round === 3 ? 'FINAL ROUND' : 'ROUND ' + round);
  Audio3.sfx('bell');
  Audio3.say('round' + round);
}

function finishByKO(winner, loser) {
  if (gameState !== 'fight') return;
  gameState = 'ko_end';
  endTime = 1.9;
  loser.dead = true;
  matchWinner = winner;
  wins[winner === player ? 0 : 1]++;
  matchReason = `K.O. di ronde ${round}`;
  showMessage('K.O.!');
  Audio3.sfx('ko');
  Audio3.say('ko');
  setTimeout(() => { if (gameState === 'ko_end') Audio3.voice(loser.key + '_lose'); }, 800);
  cameraShake = 0.42;
  globalSlow = 2.4;
}

function getHpRatio(f) {
  return f.maxHp > 0 ? f.hp / f.maxHp : 0;
}

function finishByTime() {
  if (gameState !== 'fight') return;
  Audio3.sfx('bell');
  const r1 = getHpRatio(player);
  const r2 = getHpRatio(enemy);
  const isDraw = Math.abs(r1 - r2) < 0.001;

  if (!isDraw) {
    gameState = 'decision_end';
    endTime = 1.8;
    matchWinner = r1 > r2 ? player : enemy;
    matchReason = `Menang tipis di sisa darah, ronde ${round}`;
    showMessage('WAKTU HABIS');
    return;
  }

  if (round < 3) {
    const nextR = round + 1;
    if (currentMode === 'online' && onlineConn?.open) {
      onlineConn.send({ type: 'round_next', round: nextR });
    }
    gameState = 'transition';
    showMessage('SERI! SATU LAGI');
    playCurtainTransition(`ROUND ${nextR}`, () => { round = nextR; startRoundIntro(); });
  } else {
    gameState = 'decision_end';
    endTime = 1.8;
    if (player.hp >= enemy.hp) {
      matchWinner = player;
      matchReason = `Tiga ronde seri, diputus dari darah: ${Math.ceil(player.hp)} lawan ${Math.ceil(enemy.hp)}`;
    } else {
      matchWinner = enemy;
      matchReason = `Tiga ronde seri, diputus dari darah: ${Math.ceil(enemy.hp)} lawan ${Math.ceil(player.hp)}`;
    }
    showMessage('WAKTU HABIS');
  }
}

function showResultScreen() {
  gameState = 'finished';
  Audio3.stopMusic();
  const isWin = matchWinner === player;
  document.getElementById('overlay').style.display = 'flex';
  document.getElementById('result').textContent = isWin ? 'KAMU MENANG!' : (matchWinner ? matchWinner.name + ' MENANG' : 'SELESAI');
  const WIN_SUB = {
    ch06: 'Latihan lagi sana!', medea: 'Sudah kuduga.', maw: 'Masih lapar.', maria: 'Lain kali lebih cepat.', ganfaul: 'Berdiri kalau berani.', ch24: 'Sudah kubilang, aku lebih cepat.',
    kachujin: 'Pelajaran selesai.', nightshade: 'Mimpi indah.', vampire: 'Terima kasih atas jamuannya.'
  };
  const voiceLang = localStorage.getItem('rift_voice_lang') || 'id';
  const victory = CHARACTERS[matchWinner?.key]?.[voiceLang]?.victory;
  document.getElementById('score').textContent =
    matchReason + (matchWinner ? `. ${ROSTER[matchWinner.key].name}: “${victory || WIN_SUB[matchWinner.key]}”` : '');
  if (Arcade.active()) {
    // Layar Arcade mengambil alih panel hasil biasa
    setTimeout(() => {
      if (!Arcade.active() || gameState !== 'finished') return;
      document.getElementById('overlay').style.display = 'none';
      Arcade.result(isWin, { highHp: player.hp >= player.maxHp * 0.75, straight: wins[1] === 0, superFinish: player.attack === 'super' || player.attack === 'special' });
    }, 2000);
  }
  updateCoins();
  document.getElementById('statHits').textContent = stats.hits;
  document.getElementById('statCombo').textContent = stats.maxCombo;
  document.getElementById('statHp').textContent = Math.ceil(player.hp);
  Audio3.stopMusic();
  Audio3.sfx(isWin ? 'win' : 'lose');
  Audio3.say(isWin ? 'youwin' : 'youlose');
  const champ = matchWinner;
  if (champ) setTimeout(() => {
    if (gameState !== 'finished') return;
    if (victory) Audio3.speakText(victory, { lang: voiceLang === 'id' ? 'id-ID' : 'en-US', ...VOICE_STYLE[champ.key], voiceKey: champ.key });
    else Audio3.voice(champ.key + '_win');
  }, 1500);
}
const stats = { hits: 0, maxCombo: 0 };

const clock = new THREE.Clock();

function update(dt) {
  if (!player || !enemy) return;
  if (gameState === 'dialog' && talk) {
    talk.t -= dt;
    const pad = getPads()[0];
    if (pad && justPressed(pad, 0)) endDialog();
    else if (talk.t <= 0) nextLine();
  }
  if (gameState === 'intro') {
    introTime -= dt;
    if (introTime < 0.75 && introTime > 0 && document.getElementById('message').textContent !== 'FIGHT!') {
      showMessage('FIGHT!');
      Audio3.say('fight');
    }
    if (introTime <= 0) { gameState = 'fight'; showMessage(''); }
  }
  if (gameState === 'fight') {
    timer -= dt;
    document.getElementById('timer').textContent = String(Math.max(0, Math.ceil(timer)));
    if (timer <= 0 && (currentMode !== 'online' || isHost || !onlineConn?.open)) finishByTime();
    if (comboChainWindow > 0) {
      comboChainWindow -= dt;
      if (comboChainWindow <= 0) comboScaling = 1.0;
    }

    const enemyPrevX = enemy.x;
    const { x } = getMoveAxis();
    if (player.stun <= 0 && !player.dead && player.dodging <= 0) {
      const spdMult = player.blocking ? 0.35 : (player.crouching ? 0.25 : 1.0);
      player.x += x * player.speed * spdMult * dt;
    }
    player.walk = THREE.MathUtils.lerp(player.walk, Math.abs(x), dt * 9);

    if (currentMode === 'online' && onlineConn) sendOnlineState();
    else if (currentMode === 'local2p') updateGamepadP2(dt);
    else updateAI(dt);

    const dx = player.x - enemy.x;
    const dist = Math.abs(dx);
    if (currentMode !== 'online') {
      const moved = Math.abs(enemy.x - enemyPrevX) > 0.005;
      enemy.walk = THREE.MathUtils.lerp(enemy.walk, moved ? 1 : 0, Math.min(1, dt * 12));
    }
    if (dist < 0.85 && dist > 0.001) {
      const pushDir = Math.sign(dx);
      player.x += pushDir * 0.6 * dt;
      enemy.x -= pushDir * 0.6 * dt;
    }

    updateProjectiles3D(dt);
  }

  const maxR = Math.min(ARENAS[selectedArenaKey]?.arenaRadius || 6.5, 6.2);
  for (const f of [player, enemy]) {
    f.cooldown = Math.max(0, f.cooldown - dt);
    f.stun = Math.max(0, f.stun - dt);
    f.dodging = Math.max(0, f.dodging - dt);
    f.invincible = Math.max(0, f.invincible - dt);

    f.x += f.vx * dt;
    f.model.position.y += f.vy * dt;
    if (f.model.position.y > 0) f.vy -= 16 * dt;
    else { f.model.position.y = 0; f.vy = 0; }

    if (f.airborne) {
      if (f.model.position.y <= 0 && f.vy <= 0) {
        f.airborne = false;
        f.stun = 0.6;
        f.invincible = 0.8;
        f.getUp = true;
        fx.slam(f.model.position);
      } else f.stun = Math.max(f.stun, 0.2);
    } else if (f.stun <= 0) f.splatted = false;

    f.vx *= Math.max(0, 1 - dt * 6);
    f.x = Math.max(-maxR, Math.min(maxR, f.x));
    f.model.position.x = f.x;
    f.model.position.z = 0;

    animateFighter(f, dt);
    f.shadow.position.x = f.x;
    f.shadow.scale.setScalar(Math.max(0.5, 1 - f.model.position.y * 0.25));
  }

  for (const f of [player, enemy]) {
    const target = f === player ? enemy : player;
    f.facing = target.x >= f.x ? 1 : -1;
    f.model.rotation.y = f.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  if (gameState === 'ko_end' || gameState === 'decision_end') {
    endTime -= dt;
    if (endTime <= 0) {
      if (gameState === 'decision_end') wins[matchWinner === player ? 0 : 1]++;
      if (Math.max(...wins) >= 2 || round >= 3) showResultScreen();
      else {
        gameState = 'transition';
        const next = round + 1;
        playCurtainTransition(`ROUND ${next}`, () => { round = next; startRoundIntro(); });
      }
    }
  }

  if (comboTime > 0) {
    comboTime -= dt;
    if (comboTime <= 0) { combo = 0; document.getElementById('combo').textContent = ''; }
  }
  updateBigCombo(dt);
  updateHealth();
}

// ========================================
// KAMERA 2.5D SIDE-SCROLLING & SHAKE
// ========================================
const camState = { pos: new THREE.Vector3(0, 1.55, 6.2), target: new THREE.Vector3(0, 1.0, 0) };

function updateCamera(dt) {
  if (!player || !enemy) return;
  const A = ARENAS[selectedArenaKey] || {};
  const midX = (player.x + enemy.x) / 2;
  const dist = Math.abs(player.x - enemy.x);

  const camHeight = A.camY ?? 1.55;
  let camDistance = Math.max((A.camDist ?? 5.6) + Math.min(2.2, dist * 0.14), (dist / 2 + 0.8) / (0.344 * camera.aspect));
  let camX = midX;
  // Sorot dekat: pembuka (P1 lalu lawan) dan pemenang
  let close = null;
  if (gameState === 'intro' && introTime > 1.0) close = introTime > 2.2 ? player : enemy;
  else if (matchWinner && (gameState === 'finished' || gameState === 'ko_end' || gameState === 'decision_end')) {
    // Selama slow motion sorot yang tumbang, sesudahnya pemenang berpose
    const slow = gameState === 'ko_end' && globalSlow > 0;
    close = slow ? (matchWinner === player ? enemy : player) : matchWinner;
    if (!slow && !posed) { posed = true; playAnim(matchWinner, 'victory', 0.22); }
  }
  if (gameState === 'intro') {
    const k = Math.max(0, introTime - 0.5);
    camDistance += k * 1.6;
    camX += k * 2.2;
  } else if (gameState === 'dialog' && talk?.speaker) {
    camDistance -= 1.6;
    camX = talk.speaker.x;
  } else if (gameState === 'ko_end') {
    camDistance -= 1.3;
  }
  if (close) { camX = close.x + close.facing * 0.9; camDistance = 2.7; }
  const targetPos = new THREE.Vector3(camX, close ? 1.35 : camHeight, camDistance);
  const lookAt = new THREE.Vector3(close ? close.x : midX, close ? 1.2 : 1.0, 0);

  camState.pos.lerp(targetPos, Math.min(1, dt * 6.0));
  camState.target.lerp(lookAt, Math.min(1, dt * 7.0));
  camera.position.copy(camState.pos);
  camera.lookAt(camState.target);

  if (cameraShake > 0 && settings.fx) {
    camera.position.x += (Math.random() - 0.5) * cameraShake;
    camera.position.y += (Math.random() - 0.5) * cameraShake;
  }
  cameraShake = Math.max(0, cameraShake - dt * 1.1);
}

function animate() {
  requestAnimationFrame(animate);
  if (isPaused) { renderer.render(scene, camera); return; }
  let dt = Math.min(clock.getDelta(), 0.04);
  if (cine > 0 && cineFighter) {
    cine -= dt;
    cineFighter.mixer.update(dt * 0.6);
    fx.update(dt * 0.6);
    const k = Math.max(0, cine / 0.8);
    camera.position.set(cineFighter.x + cineFighter.facing * (1.2 + k), 1.35, 2.6 + k);
    camera.lookAt(cineFighter.x, 1.25, 0);
    updateAtmosphere(dt * 0.2);
    renderer.render(scene, camera);
    return;
  }
  if (hitstop > 0) {
    hitstop -= dt;
    fx.update(dt);
    updateAtmosphere(dt);
    updateCamera(dt);
    renderer.render(scene, camera);
    return;
  }
  if (globalSlow > 0) { globalSlow -= dt; dt *= 0.35; }
  fx.update(dt);
  if (hitStop > 0) { hitStop -= dt; renderer.render(scene, camera); return; }
  updateDrive(dt);
  updateAtmosphere(dt);
  update(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ========================================
// START FIGHT, BGM & BOOT
// ========================================
async function startFight() {
  enterFullscreenLandscape();
  const loadText = document.getElementById('loadText');
  if (player) removeFighter(player);
  if (enemy) removeFighter(enemy);
  clearProjectiles();
  setState('loading');

  if (currentMode === 'online' && !isRemoteStart && onlineConn?.open) {
    onlineConn.send({
      type: 'start_match',
      heroKey: selectedKey,
      arenaKey: selectedArenaKey,
      playerName
    });
  }
  isRemoteStart = false;

  // Lawan acak dari semua hero, termasuk yang belum kamu buka
  const otherKeys = HEROES.filter(k => k !== selectedKey && Progress.isOpen(k)); // Latihan: hero terbuka saja
  const eKey = currentMode === 'online' && remoteFighterOverride?.key
    ? remoteFighterOverride.key
    : currentMode === 'local2p' ? p2Key
    : Arcade.active() ? Arcade.foe()
    : otherKeys[Math.floor(Math.random() * otherKeys.length)];
  const eDisplayName = currentMode === 'online' && remoteFighterOverride?.name
    ? remoteFighterOverride.name
    : ROSTER[eKey].name;
  remoteFighterOverride = null;

  const pData = ROSTER[selectedKey], eData = ROSTER[eKey];
  showVersus(pData, eData, eDisplayName);
  const vsStart = performance.now();

  try {
    loadText.textContent = `Manggil ${pData.name}...`;
    const pFbx = await loadFBX(pData.file);
    loadText.textContent = `Manggil ${eData.name}...`;
    const eFbx = await loadFBX(eData.file);

    if (!animsLoaded) {
      const entries = Object.entries(ANIM_FILES);
      let done = 0;
      await Promise.all(entries.map(async ([key, path]) => {
        try {
          const fbx = await loadFBX(path);
          if (fbx.animations?.[0]) {
            const clip = fbx.animations[0];
            clip.name = key;
            if (IN_PLACE.has(key)) lockRootMotion(clip);
            animClips[key] = clip;
          }
        } catch (err) { console.warn('Animasi gagal dimuat:', path); }
        loadText.textContent = `Latihan jurus ${++done}/${entries.length}...`;
      }));
      animsLoaded = true;
    }

    loadText.textContent = `Nyiapin ${ARENAS[selectedArenaKey].name}...`;
    await buildArenaVisuals();

    const pDisplay = playerName ? playerName.toUpperCase() : pData.name;
    const side = currentMode === 'online' && !isHost ? 2.0 : -2.0;
    player = makeFighter(pFbx, side, pData, pDisplay);
    enemy = makeFighter(eFbx, -side, eData, eDisplayName);

    document.getElementById('pname').textContent = pDisplay;
    document.getElementById('ename').textContent =
      eDisplayName + (currentMode === 'online' ? ' (P2)' : currentMode === 'local2p' ? ' (P2 STIK)' : ' (CPU)');

    setupMixer(player);
    setupMixer(enemy);

    player.key = selectedKey;
    enemy.key = eKey;
    Audio3.preload([player.key, enemy.key].flatMap(k => ['special', 'rage', 'shout', 'win', 'lose'].map(l => `${k}_${l}`)));
    await new Promise(r => setTimeout(r, Math.max(0, 4500 - (performance.now() - vsStart))));
    setState('fight');
    startMatch(true);
    if (!loopStarted) { loopStarted = true; animate(); }
  } catch (err) {
    console.error(err);
    loadText.textContent = 'Modelnya gagal dimuat. Buka lewat local server ya.';
  }
}

document.getElementById('startFightBtn').onclick = startFight;
document.getElementById('restart').onclick = () => {
  document.getElementById('overlay').style.display = 'none';
  if (currentMode === 'online' && onlineConn?.open) onlineConn.send({ type: 'rematch' });
  startMatch();
};
document.getElementById('changeChar').onclick = () => {
  if (currentMode === 'online' && onlineConn?.open) onlineConn.send({ type: 'leave' });
  backToMenu();
};

// Musik baru bisa bunyi setelah sentuhan pertama (aturan browser)
Audio3.music('lobby');
addEventListener('pointerdown', () => Audio3.unlock());
addEventListener('keydown', () => Audio3.unlock());
document.addEventListener('click', e => { if (e.target.closest('button')) Audio3.sfx('ui'); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { Audio3.stopMusic(true); togglePause(true); }
  else Audio3.unlock();
});

addEventListener('resize', () => {
  const cap = Math.min(devicePixelRatio, getPixelRatioCap());
  lobbyCamera.aspect = innerWidth / innerHeight;
  lobbyCamera.updateProjectionMatrix();
  lobbyRenderer.setSize(innerWidth, innerHeight);
  lobbyRenderer.setPixelRatio(cap);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(cap);
});

(async function boot() {
  setState('lobby');
  applyLobbyTheme(LOBBY_THEME_KEYS[lobbyThemeIndex]);
  try {
    const fbx = await loadFBX('assets/animations/idle.fbx');
    if (fbx.animations?.[0]) {
      const clip = fbx.animations[0];
      clip.name = 'idle';
      animClips.idle = clip;
    }
  } catch (e) {}
  showHero3D(selectedKey);
  animateLobby();
  animatePreviews();
})();
// ======== FULLSCREEN, SIAP BERSAMA (ONLINE) & PILIH 2 STIK ========
if (isCoarseTouch) document.body.classList.add('touch');
const tapStart = document.getElementById('tapStart');
tapStart.addEventListener('click', () => { if (!tapStart.classList.contains('ready')) return; document.body.classList.add('started'); tapStart.remove(); });
addEventListener('click', () => enterFullscreenLandscape(), true);
addEventListener('keydown', e => { if (e.code !== 'Escape' && tapStart.isConnected) tapStart.click(); });

var peerReady = { fighter: null, arena: null };
var myReady = { fighter: false, arena: false };
var p2Key = HEROES[1], p2Ok = false, p1Ok = false, cur1 = 0, cur2 = 1;
const nextBtn = document.getElementById('toArenaStep');
const fightBtn = document.getElementById('startFightBtn');
const goArena = nextBtn.onclick;
const backFighter = document.getElementById('backToFighter').onclick;
const currentStep = () => stepArena.style.display === 'none' ? 'fighter' : 'arena';
function waitText(t) { document.querySelectorAll('.wait-msg').forEach(e => e.textContent = t); }

function setReady(step, on) {
  myReady[step] = on;
  onlineConn?.send({ type: 'ready', step, on, heroKey: selectedKey, playerName });
  document.body.classList.toggle('locked', on);
  checkReady();
}
function checkReady() {
  if (currentMode !== 'online') return;
  const s = currentStep();
  waitText(myReady[s] ? (peerReady[s] ? '' : 'Nunggu lawan...') : (peerReady[s] ? 'Lawan udah siap nih' : ''));
  if (!myReady[s] || !peerReady[s]) return;
  if (s === 'fighter') {
    document.body.classList.remove('locked'); waitText(''); goArena();
    if (!isHost) waitText('Arena host yang pilih. Pencet kalau udah siap.');
  } else if (isHost) {
    const p = peerReady.fighter;
    remoteFighterOverride = { key: ROSTER[p.heroKey] ? p.heroKey : 'ch24', name: (p.playerName || 'PLAYER 2').toUpperCase() };
    resetReady(); startFight();
  } else resetReady();
}
function resetReady() {
  Object.assign(peerReady, { fighter: null, arena: null });
  Object.assign(myReady, { fighter: false, arena: false });
  document.body.classList.remove('locked'); waitText('');
}
nextBtn.onclick = () => {
  if (currentMode === 'online') return setReady('fighter', true);
  if (currentMode === 'local2p' && !(p1Ok && p2Ok)) return waitText('Dua-duanya pilih dulu, tekan A');
  goArena();
};
fightBtn.onclick = () => currentMode === 'online' ? setReady('arena', true) : startFight();
document.getElementById('backToLobby').addEventListener('click', () => { if (currentMode === 'online') setReady('fighter', false); });
document.getElementById('backToFighter').onclick = () => {
  if (currentMode === 'online') { setReady('fighter', false); setReady('arena', false); }
  p1Ok = p2Ok = false; backFighter(); mark();
};

const cards = id => [...document.querySelectorAll(`#${id} .pcard`)];
function mark() {
  if (currentMode !== 'local2p') return;
  cards('fighterList').forEach((c, i) => {
    c.classList.toggle('p1', i === cur1); c.classList.toggle('p2', i === cur2);
  });
  waitText(`P1 ${p1Ok ? 'oke' : 'lagi milih (A)'}     P2 ${p2Ok ? 'oke' : 'lagi milih (A)'}${p1Ok && p2Ok ? '     P1 tekan A buat lanjut' : ''}`);
}
const openBase = openPrematch;
openPrematch = function () {
  openBase(); p1Ok = p2Ok = false;
  if (currentMode !== 'local2p') { waitText(''); return; }
  const keysR = HEROES;
  cur1 = Math.max(0, keysR.indexOf(selectedKey)); cur2 = (cur1 + 1) % keysR.length;
  p2Key = keysR[cur2]; mark();
};

const axisHeld = {};
function move(pad) {
  const x = Math.round(pad.axes[0] || 0) || (pad.buttons[15]?.pressed ? 1 : pad.buttons[14]?.pressed ? -1 : 0);
  const y = Math.round(pad.axes[1] || 0) || (pad.buttons[13]?.pressed ? 1 : pad.buttons[12]?.pressed ? -1 : 0);
  const v = x || y * 3, old = axisHeld[pad.index];
  axisHeld[pad.index] = v;
  return v !== old ? v : 0;
}
function padMenu() {
  requestAnimationFrame(padMenu);
  if (currentMode !== 'local2p' || !document.body.classList.contains('state-prematch')) return;
  const [a, b] = getPads();
  if (!a || !b) return;
  if (currentStep() === 'fighter') {
    const list = cards('fighterList'), keysR = HEROES, n = list.length;
    [a, b].forEach((pad, p) => {
      const d = move(pad), ok = p ? p2Ok : p1Ok;
      if (d && !ok) {
        if (p) { cur2 = (cur2 + d + n * 3) % n; p2Key = keysR[cur2]; showFighterPreview(p2Key); }
        else { cur1 = (cur1 + d + n * 3) % n; list[cur1].click(); }
        mark();
      }
      if (justPressed(pad, 0)) {
        if (!ok) { p ? p2Ok = true : p1Ok = true; Audio3.sfx('ready'); mark(); }
        else if (!p && p2Ok) { goArena(); waitText('P1 pilih arena. A mulai, B balik.'); }
      }
      if (justPressed(pad, 1)) { p ? p2Ok = false : p1Ok = false; mark(); }
    });
  } else {
    const list = cards('arenaList'), d = move(a);
    if (d) list[(STAGE_KEYS.indexOf(selectedArenaKey) + d + list.length * 3) % list.length].click();
    if (justPressed(a, 0)) startFight();
    if (justPressed(a, 1)) document.getElementById('backToFighter').click();
  }
}
padMenu();

// ======== LAYAR LOADING ========
function showVersus(p, e, eName) {
  document.querySelector('#vsLeft b').textContent = p.name;
  document.querySelector('#vsRight b').textContent = eName;
  const key = d => Object.keys(ROSTER).find(k => ROSTER[k] === d);
  fightKeys = [key(p), key(e)];
  startVsScene([key(p), key(e)]).catch(err => console.warn('Adegan VS gagal', err));
  const A = ARENAS[selectedArenaKey];
  document.getElementById('vsArena').textContent = A.name;
  const tips = ['Mundur buat nangkis', 'Bar biru penuh? Pencet SUPER', 'Darah sekarat masih bisa ngelawan, coba SUPER', 'Hindari dulu, baru balas'];
  document.getElementById('vsTip').textContent = tips[Math.floor(Math.random() * tips.length)];
}

// Loading awal: tunggu gambar siap, tampil minimal 5 detik
(async function bootScreen() {
  const art = new Image();
  art.src = 'assets/splash.jpg';
  await Promise.all([art.decode().catch(() => {}), waitForGamePackage().catch(() => {})]);
  tapStart.classList.add('ready');
  // Sisa aset diunduh di belakang, Arcade dikunci sampai lengkap
  downloadRest().catch(() => {});
})();

// ======== ADEGAN VS 3D + EFEK ========
var VS_STYLE = {
  ch06: ['hook', 0.45, 0xffb52e], ch24: ['uppercut', 0.5, 0x2fa8ff], kachujin: ['kick', 0.42, 0xff3347],
  nightshade: ['cross', 0.45, 0xa64dff], vampire: ['special', 0.3, 0x3dff6e]
};
var vsRenderer;
async function startVsScene(keys) {
  const canvas = document.getElementById('vsCanvas');
  vsRenderer ??= new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  vsRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  vsRenderer.clear();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(1, 3, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x222244, 1.6), sun);
  const actors = await Promise.all(keys.map(async (k, i) => {
    const [anim, at, color] = VS_STYLE[k] || VS_STYLE.ch24, side = i ? 1 : -1;
    const model = SkeletonUtils.clone(await loadFBX(ROSTER[k].file));
    normalizeModelHeight(model, 1.85);
    const root = new THREE.Group();
    root.add(model); root.position.x = side * 1.05; root.rotation.y = -side * 0.6; scene.add(root);
    const clip = (await loadFBX(ANIM_FILES[anim]).catch(() => null))?.animations?.[0];
    const mixer = new THREE.AnimationMixer(model);
    if (clip) mixer.clipAction(fitClip(model, clip)).play();
    let hips;
    model.traverse(o => { if (o.isBone && /Hips$/.test(o.name)) hips ??= o; });
    const back = makeBackdrop(2.6);
    back.color(FIGHTER_COLOR[k] || FIGHTER_COLOR.ch24);
    back.group.position.set(side * 1.05, 1.15, -0.9);
    scene.add(back.group);
    const rig = makeCharFx(FIGHTER_COLOR[k] || FIGHTER_COLOR.ch24, findLimbs(model));
    scene.add(rig.group);
    return { side, mixer, hips, home: hips?.position.clone(), rig, root, time: (clip?.duration || 1) * at };
  }));
  const v = new THREE.Vector3(), start = performance.now();
  (function draw() {
    if (!document.body.classList.contains('state-loading')) return;
    requestAnimationFrame(draw);
    const t = (performance.now() - start) / 1000, w = canvas.clientWidth, h = canvas.clientHeight;
    vsRenderer.setSize(w, h, false);
    cam.aspect = w / h; cam.position.set(0, 1.2, Math.max(4.3, 6 / cam.aspect)); cam.lookAt(0, 1.02, 0); cam.updateProjectionMatrix();
    for (const a of actors) {
      a.mixer.setTime(a.time + Math.sin(t * 2) * 0.04);
      if (a.hips) { a.hips.position.x = a.home.x; a.hips.position.z = a.home.z; }
      scene.updateMatrixWorld();
      a.rig.update(t);
    }
    vsRenderer.render(scene, cam);
  })();
}

// ======== EFEK KARAKTER ========
var fightKeys = [];

var liveFx = [];
(function fightFx(now = 0) {
  requestAnimationFrame(fightFx);
  const on = document.body.classList.contains('state-fight');
  [player, enemy].forEach((f, i) => {
    let live = liveFx[i];
    if (live && (live.model !== f?.model || !on)) { scene.remove(live.rig.group); live = liveFx[i] = null; }
    if (!on || !f?.model) return;
    if (!live) {
      live = liveFx[i] = { model: f.model, rig: makeCharFx(FIGHTER_COLOR[fightKeys[i]] || FIGHTER_COLOR.ch24, findLimbs(f.model)) };
      scene.add(live.rig.group);
    }
    live.rig.group.visible = !f.dead;
    if (!isPaused) live.rig.update(now / 1000, { attack: f.attack });
  });
})();

// Menu depan: asap tipis dan bara yang naik pelan
(function lobbyFx() {
  const c = document.getElementById('fxLobby'), g = c.getContext('2d');
  (function frame(now = 0) {
    requestAnimationFrame(frame);
    if (!document.body.classList.contains('state-lobby')) return;
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) { c.width = c.clientWidth; c.height = c.clientHeight; }
    const W = c.width, H = c.height, t = now / 1000, smoke = fxTex('smoke_07').image;
    g.clearRect(0, 0, W, H);
    if (smoke?.width) {
      g.globalAlpha = 0.1;
      for (let i = 0; i < 5; i++) g.drawImage(smoke, ((i * 0.27 + t * 0.012) % 1.4 - 0.35) * W, H * 0.62, W * 0.4, H * 0.5);
    }
    g.fillStyle = '#ffa23c';
    for (let i = 0; i < 18; i++) {
      const life = (t * (0.05 + (i % 3) * 0.02) + i * 0.173) % 1;
      const x = ((i * 0.618) % 1) * W + Math.sin(t + i) * 18, y = H * (1.02 - life), r = 1.5 + (i % 4);
      g.globalAlpha = (1 - life) * 0.8;
      g.beginPath();
      g.moveTo(x, y - r * 1.8); g.lineTo(x + r, y); g.lineTo(x - r * 0.3, y + r); g.lineTo(x - r, y - r * 0.4);
      g.fill();
    }
    g.globalAlpha = 1;
  })();
})();

// ======== PUKULAN ALA SF6: cipratan cat, debu, COUNTER HIT ========
function sf6Hit(attacker, target, blocked, counter, power) {
  if (!settings.fx) return;
  const at = target.model.position, dir = attacker.facing || 1;
  const puff = (tex, color, y, size, vx, vy, add) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fxTex(tex), color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.set(at.x, at.y + y, at.z + 0.4);
    s.material.rotation = Math.random() * 6.3;
    scene.add(s);
    const start = performance.now();
    (function step() {
      const k = (performance.now() - start) / 420;
      if (k >= 1) { scene.remove(s); s.material.dispose(); return; }
      requestAnimationFrame(step);
      s.position.set(at.x + vx * k, at.y + y + vy * k, at.z + 0.4);
      s.scale.setScalar(size * (0.5 + k));
      s.material.opacity = 1 - k * k;
    })();
  };
  if (blocked) { puff('circle_02', 0x6fd8ff, 1.2, 0.8, 0, 0, true); return; }
  const heavy = power > 35 || counter;
  const colors = attacker === player ? [0xff2f7d, 0xffb000] : [0x2f8bff, 0x35ffd0];
  for (let i = 0; i < (heavy ? 6 : 3); i++) puff('smoke_07', colors[i % 2], 1.25, heavy ? 0.8 : 0.5, dir * Math.random() * 1.3, (Math.random() - 0.4) * 0.9, true);
  puff('flare_01', 0xffffff, 1.25, heavy ? 1.5 : 0.9, 0, 0, true);
  puff('smoke_04', 0xc9b89a, 0.12, heavy ? 1.1 : 0.7, dir * 0.5, 0.15, false);
  if (counter) {
    document.getElementById('sfCounter')?.remove();
    const label = document.createElement('div');
    label.id = 'sfCounter';
    label.textContent = 'COUNTER HIT';
    label.style[attacker === player ? 'left' : 'right'] = '3%';
    document.body.appendChild(label);
    setTimeout(() => label.remove(), 950);
  }
}

function showArcadePrologue(done) {
  const lang = localStorage.getItem('rift_voice_lang') || 'id';
  let index = 0, stopped = false;
  const overlay = document.createElement('div');
  overlay.id = 'arcadePrologue';
  overlay.innerHTML = `<div class="prologue-panel"><div class="prologue-kicker">RIFT STRIKERS · ARCADE</div><h1>THE TOWER</h1><p id="prologueLine"></p><div class="prologue-progress"><i id="prologueProgress"></i></div><div class="prologue-actions"><button id="prologueLang">${lang === 'id' ? 'BAHASA: INDONESIA' : 'LANGUAGE: ENGLISH'}</button><button id="prologueSkip">SKIP</button></div></div>`;
  document.body.appendChild(overlay);
  const lineEl = overlay.querySelector('#prologueLine');
  const progress = overlay.querySelector('#prologueProgress');
  let activeLang = lang;
  const finish = () => { if (stopped) return; stopped = true; Audio3.stopSpeech(); overlay.remove(); done?.(); };
  const speak = () => {
    if (stopped) return;
    const lines = PROLOGUE[activeLang];
    lineEl.textContent = lines[index];
    progress.style.width = `${((index + 1) / lines.length) * 100}%`;
    Audio3.speakText(lines[index], { lang: activeLang === 'id' ? 'id-ID' : 'en-US', pitch: 0.78, rate: 0.9 }).then(() => {
      if (stopped) return;
      if (index < 2) { index++; speak(); } else finish();
    });
  };
  overlay.querySelector('#prologueSkip').onclick = finish;
  overlay.querySelector('#prologueLang').onclick = () => {
    activeLang = activeLang === 'id' ? 'en' : 'id';
    localStorage.setItem('rift_voice_lang', activeLang);
    index = 0;
    overlay.querySelector('#prologueLang').textContent = activeLang === 'id' ? 'BAHASA: INDONESIA' : 'LANGUAGE: ENGLISH';
    Audio3.stopSpeech(); speak();
  };
  speak();
}

Arcade.init({
  thumb: (k, img) => renderThumb('fighter', k, ROSTER[k], img),
  hero: () => selectedKey,
  name: k => (ROSTER[k] || ARENAS[k]).name,
  arena: k => ARENAS[k].name,
  coins: () => updateCoins(),
  menu: () => backToMenu(),
  prologue: done => showArcadePrologue(done),
  fight: arena => { currentMode = 'ai'; selectedArenaKey = arena; startFight(); }
});
document.getElementById('btnArcade').onclick = () => {
  enterFullscreenLandscape();
  Arcade.cancel();
  currentMode = 'ai';
  Arcade.start('normal');
  openPrematch();
  setLevel('normal');
};
function setLevel(level) {
  Arcade.setDiff(level);
  document.querySelectorAll('#arcadeLevels button').forEach(b => b.classList.toggle('on', b.dataset.level === level));
}
document.getElementById('arcadeLevels').onclick = e => { if (e.target.dataset.level) setLevel(e.target.dataset.level); };
for (const id of ['playMatchBtn', 'btnOnline', 'btnLocal2P', 'backToLobby', 'changeChar', 'pauseMenuBtn']) {
  document.getElementById(id)?.addEventListener('click', () => { Arcade.cancel(); });
}
updateCoins();