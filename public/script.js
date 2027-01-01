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
import { createFX, speedLines, makeCharFx, findLimbs, makeMote, fxTex, makeBackdrop } from './fx.js';
import { waitForGamePackage, downloadRest } from './package-loader.js';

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
  return true;
}

const gltfLoader = new GLTFLoader();
const arenaCache = {};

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

async function loadFBX(path) {
  if (fbxCache[path]) return fbxCache[path];
  const fbx = await fbxLoader.loadAsync(path);
  const bersih = n => n.replace(/^mixamorig\d+/, 'mixamorig');
  fbx.traverse(o => { o.name = bersih(o.name); });
  fbx.animations?.forEach(clip => clip.tracks.forEach(t => { t.name = bersih(t.name); }));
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
      lobbyMixer.clipAction(animClips.idle).play();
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
      fighterPreviewMixer.clipAction(animClips.idle).play();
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

const DONASI = {
  nomor: '085868028808',
  dompet: 'DANA',
  atasNama: '',
  qr: 'assets/qr.jpg',
  qrApp: 'DANA'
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

function updateCoins() {
  document.querySelectorAll('.coin-count').forEach(e => e.textContent = '🪙 ' + Progress.coins());
}
function lockCard(b, key) {
  updateCoins();
  if (Progress.isOpen(key)) return;
  b.classList.add('locked');
  b.insertAdjacentHTML('beforeend', '<span class="pc-lock">🔒</span>');
  b.onclick = openShop;
}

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
  list.innerHTML = '';
  for (const [title, group] of [['Hero', ROSTER], ['Arena', ARENAS]]) {
    list.insertAdjacentHTML('beforeend', `<h3>${title}</h3>`);
    for (const [key, data] of Object.entries(group)) {
      const info = data.arcadeOnly || Progress.isOpen(key) ? null : Progress.lockInfo(key);
      if (!info) continue;
      const row = document.createElement('div');
      row.innerHTML = `<b>${data.name}</b><small>${info.text}</small><button>🪙 ${info.price}</button>`;
      const btn = row.querySelector('button');
      btn.onclick = () => {
        const kurang = info.price - Progress.coins();
        if (kurang > 0) {
          shopDialog(`<h3>Koin belum cukup</h3><p>Harga ${data.name} ${info.price} koin. Kamu masih kurang ${kurang} koin.</p>`);
        } else {
          shopDialog(`<h3>Yakin ingin membeli ${data.name}?</h3><p>Koinmu berkurang ${info.price}, sisa ${-kurang}.</p>`, () => {
            if (!Progress.buy(key)) return;
            updateCoins(); openShop(); buildFighterList(); buildArenaList();
          });
        }
      };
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
    if (data.arcadeOnly && !Progress.TEST) continue;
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
  if (!level) return;
  currentMode = 'ai';
  settings.difficulty = level;
  localStorage.setItem('rift_difficulty', level);
  openPrematch();
};
document.getElementById('backToLobby').onclick = () => setState('lobby');
document.getElementById('toArenaStep').onclick = () => {
  if (Arcade.active()) return Arcade.tower();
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
};// ========================================
// ARENA 3D & PETARUNG
// ========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(ARENAS[selectedArenaKey].sky);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 400);
const fightCanvas = document.getElementById('gameCanvas');
const renderer = new THREE.WebGLRenderer({ canvas: fightCanvas, antialias: !isCoarseTouch });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, getPixelRatioCap()));
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const fx = createFX(scene, renderer, camera, {
  isCoarseTouch,
  get fx() { return settings.fx; }
});
const lines = speedLines(document.body);

let floorMesh = null;
let arenaGroup = null;
let hemiLight, mainLight, rimLight;

function setupLights() {
  hemiLight = new THREE.HemisphereLight(0xa7c9ff, 0x1a1423, 1.3);
  scene.add(hemiLight);
  mainLight = new THREE.DirectionalLight(0xffe6cc, 2.0);
  mainLight.position.set(-4, 9, 6);
  scene.add(mainLight);
  rimLight = new THREE.DirectionalLight(0x7ab8ff, 0.9);
  rimLight.position.set(5, 5, -5);
  scene.add(rimLight);
}
setupLights();

let arenaLoadReqId = 0;

async function buildArena(key) {
  const reqId = ++arenaLoadReqId;
  const A = { ...ARENAS[key], key };
  scene.background = new THREE.Color(A.sky);
  scene.fog = new THREE.Fog(A.fog, A.fogNear || 70, A.fogFar || 260);
  hemiLight.color.set(A.hemiSky);
  hemiLight.groundColor.set(A.hemiGround);
  mainLight.color.set(A.mainColor);
  mainLight.intensity = A.mainIntensity;

  await applyArenaSkyAndEnv(scene, A, () => reqId === arenaLoadReqId);
  if (reqId !== arenaLoadReqId) return;

  if (floorMesh) { scene.remove(floorMesh); floorMesh = null; }
  if (arenaGroup) { scene.remove(arenaGroup); arenaGroup = null; }
  arenaGroup = new THREE.Group();
  scene.add(arenaGroup);

  const stage = await loadArenaModel(A);
  if (reqId !== arenaLoadReqId) return;

  if (stage) {
    arenaGroup.add(stage);
  } else {
    floorMesh = await makeDirtFloor(A, 16);
    if (reqId !== arenaLoadReqId) return;
    floorMesh.rotation.x = -Math.PI / 2;
    arenaGroup.add(floorMesh);
  }
}

async function loadAllAnimations() {
  if (animsLoaded) return;
  const entries = Object.entries(ANIM_FILES);
  for (const [name, path] of entries) {
    try {
      const fbx = await loadFBX(path);
      if (fbx.animations && fbx.animations.length > 0) {
        const clip = fbx.animations[0].clone();
        clip.name = name;
        clip.tracks = clip.tracks.filter(t => !t.name.endsWith('.position') || t.name.includes('Hips'));
        animClips[name] = clip;
      }
    } catch (e) {}
  }
  animsLoaded = true;
}

class Fighter {
  constructor(key, isPlayer, fbxSource, startX, facing) {
    this.key = key;
    this.data = ROSTER[key];
    this.isPlayer = isPlayer;
    this.model = SkeletonUtils.clone(fbxSource);
    normalizeModelHeight(this.model, 1.85);
    scene.add(this.model);

    const blobGeo = new THREE.CircleGeometry(0.55, 24);
    blobGeo.rotateX(-Math.PI / 2);
    const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    this.shadow = new THREE.Mesh(blobGeo, blobMat);
    scene.add(this.shadow);

    this.maxHp = this.data.hp;
    this.hp = this.maxHp;
    this.speed = this.data.speed;
    this.x = startX;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.model.position.set(this.x, 0, 0);
    this.model.rotation.y = this.facing === 1 ? Math.PI / 2 : -Math.PI / 2;

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [name, clip] of Object.entries(animClips)) {
      const action = this.mixer.clipAction(clip);
      if (ONE_SHOT_ANIMS.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions[name] = action;
    }
    this.currentAnimName = null;
    this.playAnim('idle');

    this.attack = null;
    this.attackTimer = 0;
    this.attackDuration = 0;
    this.attackHitDone = false;
    this.stun = 0;
    this.hitAnim = 'hit';
    this.koPlayed = false;
    this.blocking = false;
    this.crouching = false;
    this.airborne = false;
    this.walk = 0;
    this.superEnergy = 0;
    this.maxSuper = 100;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.aiDecisionTimer = 0;
    this.aiMoveDir = 0;
    this.aiWantBlock = false;
    this.aiWantCrouch = false;
    this.fx = makeCharFx(this.model, scene, fxTex, findLimbs(this.model));
    this.fx.auraColor(FIGHTER_COLOR[key] ?? 0x67e8f9);
  }

  playAnim(name, fade = 0.08) {
    if (!this.actions[name]) name = this.actions.idle ? 'idle' : Object.keys(this.actions)[0];
    if (!name || !this.actions[name]) return;
    if (this.currentAnimName === name && this.actions[name].isRunning()) return;
    const next = this.actions[name];
    const prev = this.currentAnimName ? this.actions[this.currentAnimName] : null;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    if (prev && prev !== next) next.crossFadeFrom(prev, fade, false);
    next.play();
    this.currentAnimName = name;
  }

  update(dt, opponent) {
    this.mixer.update(dt);
    this.fx.update(dt, this.model.position, this.attack);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    if (this.attack) {
      this.attackTimer += dt;
      if (!this.attackHitDone && this.attackTimer >= this.attackDuration * 0.35) {
        this.attackHitDone = true;
        resolveAttackHit(this, opponent);
      }
      if (this.attackTimer >= this.attackDuration) {
        this.attack = null;
        this.attackTimer = 0;
        this.attackDuration = 0;
        this.attackHitDone = false;
      }
    }

    if (this.stun > 0) this.stun = Math.max(0, this.stun - dt);

    if (this.airborne || this.model.position.y > 0) {
      this.model.position.y += this.vy * dt;
      this.vy -= 18 * dt;
      if (this.model.position.y <= 0) {
        this.model.position.y = 0;
        this.vy = 0;
        this.airborne = false;
      }
    }

    this.x += this.vx * dt;
    this.vx *= Math.pow(0.001, dt);
    if (Math.abs(this.vx) < 0.05) this.vx = 0;

    const arenaLimit = (ARENAS[selectedArenaKey]?.arenaRadius || 6.0) - 0.5;
    this.x = Math.max(-arenaLimit, Math.min(arenaLimit, this.x));

    if (opponent && gameState === 'fight' && !this.attack && this.stun <= 0 && !this.airborne) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    this.model.position.x = this.x;
    this.model.rotation.y = this.facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    this.shadow.position.set(this.x, 0.02, 0);

    if (gameState === 'ko' && this.hp <= 0) {
      if (!this.koPlayed) {
        this.koPlayed = true;
        this.playAnim(this.airborne || Math.abs(this.vx) > 4 ? 'flyingBack' : 'ko', 0.05);
      }
      return;
    }

    if (gameState === 'victory' || gameState === 'gameover') {
      if (this.hp > 0) this.playAnim('victory', 0.15);
      return;
    }

    if (this.attack) {
      this.playAnim(this.attack, 0.05);
    } else if (this.stun > 0) {
      this.playAnim(this.hitAnim, 0.05);
    } else if (this.blocking) {
      this.playAnim('block', 0.08);
    } else if (this.crouching) {
      this.playAnim('crouch', 0.08);
    } else if (Math.abs(this.vx) > 0.25) {
      const movingBack = Math.sign(this.vx) !== this.facing;
      this.playAnim(movingBack && this.actions.walkBack ? 'walkBack' : 'walk', 0.08);
    } else {
      this.playAnim('idle', 0.1);
    }
  }
}

// ========================================
// PROYEKTIL, SERANGAN & AI
// ========================================
const projectiles = [];
function clearProjectiles() {
  while (projectiles.length) {
    const p = projectiles.pop();
    scene.remove(p.mesh);
  }
}

function spawnProjectile(attacker, colorHex = 0x38bdf8) {
  const geo = new THREE.SphereGeometry(0.24, 12, 12);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(attacker.x + attacker.facing * 0.8, 1.25, 0);
  scene.add(mesh);
  projectiles.push({
    owner: attacker,
    dir: attacker.facing,
    speed: 10.5,
    damage: 24,
    life: 1.6,
    mesh
  });
}

function updateProjectiles(dt, p1, p2) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (isPaused) continue;
    p.life -= dt;
    p.mesh.position.x += p.dir * p.speed * dt;
    const target = p.owner === p1 ? p2 : p1;
    if (target && Math.abs(p.mesh.position.x - target.x) < 0.75 && Math.abs(p.mesh.position.y - (target.model.position.y + 1.25)) < 0.9) {
      applyDamage(p.owner, target, p.damage, { knockback: 3.5 });
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }
    if (p.life <= 0 || Math.abs(p.mesh.position.x) > 12) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }
}

const ATTACK_SPECS = {
  jab:        { duration: 0.28, range: 1.55, damage: 14, knockback: 1.8, hit: 'headHit', superGain: 8 },
  cross:      { duration: 0.36, range: 1.65, damage: 22, knockback: 3.0, hit: 'headHit', superGain: 12 },
  hook:       { duration: 0.40, range: 1.70, damage: 26, knockback: 3.6, hit: 'hit',     superGain: 14 },
  uppercut:   { duration: 0.48, range: 1.65, damage: 32, knockback: 2.5, launch: 7.5, hit: 'headHit', superGain: 16 },
  kick:       { duration: 0.46, range: 1.85, damage: 28, knockback: 4.5, hit: 'bodyHit', superGain: 15 },
  sweep:      { duration: 0.44, range: 1.80, damage: 24, knockback: 2.0, splat: true, hit: 'bodyHit', superGain: 13 },
  frontSweep: { duration: 0.42, range: 1.75, damage: 20, knockback: 2.2, hit: 'bodyHit', superGain: 11 },
  elbow:      { duration: 0.38, range: 1.55, damage: 25, knockback: 3.2, hit: 'headHit', superGain: 14 },
  bodyCombo:  { duration: 0.50, range: 1.70, damage: 30, knockback: 3.8, hit: 'bodyHit', superGain: 16 },
  sideKick:   { duration: 0.46, range: 1.90, damage: 29, knockback: 4.8, hit: 'bodyHit', superGain: 15 },
  mmaKick:    { duration: 0.52, range: 1.95, damage: 35, knockback: 5.2, launch: 5.5, hit: 'headHit', superGain: 18 },
  knee:       { duration: 0.44, range: 1.60, damage: 31, knockback: 3.0, launch: 6.2, hit: 'bodyHit', superGain: 16 },
  special:    { duration: 0.65, range: 2.10, damage: 48, knockback: 6.5, launch: 6.0, hit: 'headHit', costSuper: 50, superGain: 0 }
};

function hitAnimFor(attackName) {
  return ATTACK_SPECS[attackName]?.hit || 'hit';
}

function startAttack(fighter, attackName, fromRemote = false) {
  if (!fighter || gameState !== 'fight' || isPaused) return;
  if (fighter.attack || fighter.stun > 0) return;
  const spec = ATTACK_SPECS[attackName];
  if (!spec) return;
  if (spec.costSuper && fighter.superEnergy < spec.costSuper) return;

  if (spec.costSuper) {
    fighter.superEnergy = Math.max(0, fighter.superEnergy - spec.costSuper);
    updateHealth();
    lines.show(650);
    Audio3.sfx('special');
    if (fighter.isPlayer) vibrateHP([30, 20, 50]);
  } else {
    Audio3.sfx(spec.damage >= 28 ? 'heavy' : 'light');
  }

  fighter.attack = attackName;
  fighter.attackTimer = 0;
  fighter.attackDuration = spec.duration;
  fighter.attackHitDone = false;
  fighter.vx = fighter.facing * 1.4;
  fighter.fx.slash(attackName, fighter.facing);

  if (attackName === 'special') {
    spawnProjectile(fighter, FIGHTER_COLOR[fighter.key] ?? 0x38bdf8);
  }

  if (!fromRemote && currentMode === 'online' && fighter === player && onlineConn?.open) {
    onlineConn.send({ type: 'attack', attack: attackName });
  }
}

function applyDamage(attacker, defender, amount, spec = {}) {
  if (!defender || defender.hp <= 0) return;
  const blocked = defender.blocking && !spec.splat;
  const finalDmg = blocked ? Math.max(1, Math.round(amount * 0.2)) : Math.round(amount);
  defender.hp = Math.max(0, defender.hp - finalDmg);
  attacker.superEnergy = Math.min(attacker.maxSuper, attacker.superEnergy + (spec.superGain || 8));

  if (blocked) {
    defender.vx = attacker.facing * 2.0;
    Audio3.sfx('block');
    fx.hit(new THREE.Vector3(defender.x, 1.3, 0), 'block', attacker.facing);
  } else {
    defender.stun = spec.splat ? 0.85 : 0.28;
    defender.hitAnim = spec.hit || 'hit';
    defender.vx = attacker.facing * (spec.knockback || 3.0);
    if (spec.launch) {
      defender.airborne = true;
      defender.vy = spec.launch;
    }
    if (attacker === player) {
      attacker.comboCount += 1;
      attacker.comboTimer = 1.6;
      showCombo(attacker.comboCount);
    }
    cameraShake = finalDmg >= 35 ? 0.24 : 0.14;
    Audio3.sfx(finalDmg >= 35 ? 'heavy' : 'hit');
    fx.hit(new THREE.Vector3(defender.x, 1.35, 0), finalDmg >= 35 ? 'heavy' : 'light', attacker.facing);
    if (defender === player) vibrateHP(finalDmg >= 35 ? [40, 20, 40] : 25);
  }

  updateHealth();

  if (currentMode === 'online' && attacker === player && onlineConn?.open) {
    onlineConn.send({
      type: 'hit_confirm',
      amount: finalDmg,
      blocked,
      launch: spec.launch || 0,
      splat: !!spec.splat,
      ko: defender.hp <= 0
    });
  }

  if (defender.hp <= 0 && gameState === 'fight') {
    finishByKO(attacker, defender);
  }
}

function resolveAttackHit(attacker, defender) {
  if (!attacker || !defender || defender.hp <= 0) return;
  const spec = ATTACK_SPECS[attacker.attack];
  if (!spec) return;
  const dx = defender.x - attacker.x;
  const inFront = dx * attacker.facing >= -0.35;
  const dist = Math.abs(dx);
  const dy = Math.abs((defender.model.position.y || 0) - (attacker.model.position.y || 0));
  if (inFront && dist <= spec.range && dy < 1.3) {
    applyDamage(attacker, defender, spec.damage, spec);
  }
}

function updateAI(ai, target, dt) {
  if (!ai || !target || ai.hp <= 0 || target.hp <= 0 || gameState !== 'fight' || isPaused) return;
  if (ai.attack || ai.stun > 0) return;

  const diff = settings.difficulty || 'normal';
  const reactInterval = diff === 'easy' ? 0.55 : diff === 'hard' ? 0.22 : 0.36;
  const atkChance = diff === 'easy' ? 0.32 : diff === 'hard' ? 0.78 : 0.55;
  const blockChance = diff === 'easy' ? 0.15 : diff === 'hard' ? 0.52 : 0.32;

  ai.aiDecisionTimer -= dt;
  if (ai.aiDecisionTimer <= 0) {
    ai.aiDecisionTimer = reactInterval;
    const dx = target.x - ai.x;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;

    ai.blocking = false;
    ai.crouching = false;

    if (target.attack && dist < 2.2 && Math.random() < blockChance) {
      ai.blocking = true;
      ai.aiMoveDir = 0;
      return;
    }

    if (dist > 1.85) {
      ai.aiMoveDir = dir;
      if (ai.superEnergy >= 50 && dist > 3.2 && Math.random() < atkChance * 0.45) {
        ai.aiMoveDir = 0;
        startAttack(ai, 'special');
      }
    } else {
      ai.aiMoveDir = Math.random() < 0.25 ? -dir : 0;
      if (Math.random() < atkChance) {
        const pool = ['jab', 'cross', 'hook', 'kick', 'uppercut', 'sweep', 'elbow', 'sideKick', 'knee'];
        if (ai.superEnergy >= 50 && Math.random() < 0.25) {
          startAttack(ai, 'special');
        } else {
          startAttack(ai, pool[Math.floor(Math.random() * pool.length)]);
        }
      }
    }
  }

  if (!ai.blocking && !ai.crouching) {
    ai.vx = ai.aiMoveDir * ai.speed * (diff === 'hard' ? 1.05 : diff === 'easy' ? 0.8 : 0.92);
  } else {
    ai.vx = 0;
  }
}

// ========================================
// KONTROL KEYBOARD, TOUCH & GAMEPAD
// ========================================
const keysDown = new Set();
const touchState = { left: false, right: false, crouch: false, block: false };

window.addEventListener('keydown', e => {
  keysDown.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (!player || gameState !== 'fight' || isPaused) return;
  if (e.code === 'KeyJ' || e.code === 'KeyZ') startAttack(player, 'jab');
  if (e.code === 'KeyK' || e.code === 'KeyX') startAttack(player, 'cross');
  if (e.code === 'KeyL' || e.code === 'KeyC') startAttack(player, 'kick');
  if (e.code === 'KeyU') startAttack(player, 'hook');
  if (e.code === 'KeyI') startAttack(player, 'uppercut');
  if (e.code === 'KeyO') startAttack(player, 'sweep');
  if (e.code === 'KeyH' || e.code === 'Space') startAttack(player, 'special');
});

window.addEventListener('keyup', e => {
  keysDown.delete(e.code);
});

function bindTouchControls() {
  const mapHold = (id, prop) => {
    const el = document.getElementById(id);
    if (!el) return;
    const on = ev => { ev.preventDefault(); touchState[prop] = true; el.classList.add('active'); };
    const off = ev => { ev.preventDefault(); touchState[prop] = false; el.classList.remove('active'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  mapHold('btnLeft', 'left');
  mapHold('btnRight', 'right');
  mapHold('btnCrouch', 'crouch');
  mapHold('btnBlock', 'block');

  const mapTap = (id, atk) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      el.classList.add('active');
      if (player) startAttack(player, atk);
    });
    const clear = () => el.classList.remove('active');
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
  };
  mapTap('btnPunch', 'jab');
  mapTap('btnKick', 'kick');
  mapTap('btnHeavy', 'uppercut');
  mapTap('btnSpecial', 'special');
}
bindTouchControls();

function updatePlayerInput(p, dt) {
  if (!p || p.hp <= 0 || gameState !== 'fight' || isPaused) return;
  if (p.attack || p.stun > 0) return;

  let move = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft') || touchState.left) move -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight') || touchState.right) move += 1;

  p.crouching = keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchState.crouch;
  p.blocking = !p.crouching && (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || touchState.block);

  if (currentMode === 'local2p' && enemy && enemy.hp > 0 && !enemy.attack && enemy.stun <= 0) {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads[1]) {
      const gp2 = pads[1];
      const lx2 = gp2.axes[0] || 0;
      let m2 = 0;
      if (lx2 < -0.35 || gp2.buttons[14]?.pressed) m2 -= 1;
      if (lx2 > 0.35 || gp2.buttons[15]?.pressed) m2 += 1;
      enemy.blocking = !!gp2.buttons[4]?.pressed;
      enemy.vx = enemy.blocking ? 0 : m2 * enemy.speed;
      if (gp2.buttons[0]?.pressed) startAttack(enemy, 'jab');
      if (gp2.buttons[1]?.pressed) startAttack(enemy, 'kick');
      if (gp2.buttons[2]?.pressed) startAttack(enemy, 'cross');
      if (gp2.buttons[3]?.pressed) startAttack(enemy, 'special');
    }
  }

  if (navigator.getGamepads) {
    const gp = navigator.getGamepads()[0];
    if (gp) {
      const lx = gp.axes[0] || 0;
      if (lx < -0.35 || gp.buttons[14]?.pressed) move = -1;
      if (lx > 0.35 || gp.buttons[15]?.pressed) move = 1;
      if (gp.buttons[4]?.pressed) p.blocking = true;
      if (gp.buttons[0]?.pressed) startAttack(p, 'jab');
      if (gp.buttons[1]?.pressed) startAttack(p, 'kick');
      if (gp.buttons[2]?.pressed) startAttack(p, 'cross');
      if (gp.buttons[3]?.pressed) startAttack(p, 'special');
    }
  }

  if (p.blocking || p.crouching) {
    p.vx = 0;
  } else {
    p.vx = move * p.speed;
  }
}

// ========================================
// HUD, DIALOG & ALUR PERTARUNGAN
// ========================================
let player = null;
let enemy = null;
let gameState = 'menu';
let round = 1;
let timer = 99;
let timerAccum = 0;
let cameraShake = 0;

function showMessage(text) {
  const el = document.getElementById('centerMsg');
  if (!el) return;
  if (!text) {
    el.style.display = 'none';
    el.textContent = '';
  } else {
    el.style.display = 'block';
    el.textContent = text;
  }
}

function showCombo(count) {
  const el = document.getElementById('comboBox');
  if (!el) return;
  if (count >= 2) {
    el.style.display = 'block';
    el.textContent = `${count} HIT COMBO!`;
  } else {
    el.style.display = 'none';
  }
}

function updateHealth() {
  if (!player || !enemy) return;
  const p1Pct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const p2Pct = Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));
  const p1Bar = document.getElementById('p1Bar');
  const p2Bar = document.getElementById('p2Bar');
  if (p1Bar) p1Bar.style.width = `${p1Pct}%`;
  if (p2Bar) p2Bar.style.width = `${p2Pct}%`;

  const p1Super = document.getElementById('p1Super');
  const p2Super = document.getElementById('p2Super');
  if (p1Super) p1Super.style.width = `${Math.min(100, (player.superEnergy / player.maxSuper) * 100)}%`;
  if (p2Super) p2Super.style.width = `${Math.min(100, (enemy.superEnergy / enemy.maxSuper) * 100)}%`;
}

function showDialog(speaker, text, onNext) {
  const box = document.getElementById('dialogBox');
  if (!box) { onNext?.(); return; }
  document.getElementById('dialogSpeaker').textContent = speaker;
  document.getElementById('dialogText').textContent = text;
  box.classList.add('show');
  const btn = document.getElementById('dialogNext');
  const advance = () => {
    box.classList.remove('show');
    btn?.removeEventListener('click', advance);
    onNext?.();
  };
  btn?.addEventListener('click', advance);
}

function hideDialog() {
  document.getElementById('dialogBox')?.classList.remove('show');
}

function playCurtainTransition(label, done) {
  const c = document.getElementById('curtain');
  if (!c) { done?.(); return; }
  c.textContent = label || '';
  c.classList.add('show');
  setTimeout(() => {
    done?.();
    setTimeout(() => c.classList.remove('show'), 320);
  }, 380);
}

function startRoundIntro() {
  gameState = 'intro';
  timer = 99;
  timerAccum = 0;
  if (player) {
    player.hp = player.maxHp;
    player.x = -2.2;
    player.vx = 0;
    player.vy = 0;
    player.stun = 0;
    player.attack = null;
    player.koPlayed = false;
  }
  if (enemy) {
    enemy.hp = enemy.maxHp;
    enemy.x = 2.2;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.stun = 0;
    enemy.attack = null;
    enemy.koPlayed = false;
  }
  updateHealth();
  showMessage(`ROUND ${round}`);
  Audio3.voice('ann', `round_${round}`, 'Ayo!');
  setTimeout(() => {
    if (gameState !== 'intro') return;
    showMessage('FIGHT!');
    gameState = 'fight';
    setTimeout(() => {
      if (gameState === 'fight') showMessage('');
    }, 800);
  }, 1100);
}

function startMatch() {
  clearProjectiles();
  fx.clear();
  round = 1;
  document.getElementById('overlay').style.display = 'none';
  startRoundIntro();
}

function finishByKO(winner, loser) {
  if (gameState === 'ko' || gameState === 'victory' || gameState === 'gameover') return;
  gameState = 'ko';
  showMessage('K.O.!');
  Audio3.sfx('ko');
  lines.show(900);

  setTimeout(() => {
    const playerWon = winner === player;
    if (Arcade.active()) {
      Arcade.onResult(playerWon, () => {
        if (playerWon) startFight();
        else backToMenu();
      });
      return;
    }

    if (playerWon) {
      gameState = 'victory';
      const reward = Progress.onWin(currentMode, settings.difficulty);
      updateCoins();
      showMessage(`KAMU MENANG! +${reward} KOIN`);
      Audio3.voice('ann', 'victory', 'Mantap, kamu menang!');
    } else {
      gameState = 'gameover';
      showMessage('KALAH');
      Audio3.voice('ann', 'defeat', 'Yah, coba lagi ya!');
    }

    const ov = document.getElementById('overlay');
    const title = document.getElementById('overlayTitle');
    if (ov && title) {
      title.textContent = playerWon ? 'MENANG!' : 'KALAH';
      ov.style.display = 'flex';
    }
  }, 1400);
}

document.getElementById('rematchBtn')?.addEventListener('click', () => {
  if (currentMode === 'online' && onlineConn?.open) onlineConn.send({ type: 'rematch' });
  startMatch();
});
document.getElementById('menuBtn')?.addEventListener('click', () => {
  if (currentMode === 'online' && onlineConn?.open) onlineConn.send({ type: 'leave' });
  backToMenu();
});

async function startFight() {
  setState('loading');
  showMessage('MENYIAPKAN ARENA...');
  await loadAllAnimations();

  let enemyKey = HEROES[Math.floor(Math.random() * HEROES.length)];
  if (enemyKey === selectedKey && HEROES.length > 1) {
    enemyKey = HEROES[(HEROES.indexOf(enemyKey) + 1) % HEROES.length];
  }
  let enemyDisplayName = ROSTER[enemyKey]?.name || 'LAWAN';

  if (Arcade.active()) {
    const stg = Arcade.currentStage();
    if (stg) {
      selectedArenaKey = stg.arena;
      enemyKey = stg.enemy;
      enemyDisplayName = ROSTER[enemyKey]?.name || 'BOSS';
    }
  } else if (currentMode === 'online' && remoteFighterOverride) {
    enemyKey = remoteFighterOverride.key;
    enemyDisplayName = remoteFighterOverride.name;
  }

  await buildArena(selectedArenaKey);

  if (player) removeFighter(player);
  if (enemy) removeFighter(enemy);

  const [p1Src, p2Src] = await Promise.all([loadFBX(ROSTER[selectedKey].file), loadFBX(ROSTER[enemyKey].file)]);
  player = new Fighter(selectedKey, true, p1Src, -2.2, 1);
  enemy = new Fighter(enemyKey, false, p2Src, 2.2, -1);

  document.getElementById('p1Name').textContent = playerName;
  document.getElementById('p2Name').textContent = enemyDisplayName;
  updateHealth();

  if (currentMode === 'online' && !isRemoteStart && onlineConn?.open) {
    onlineConn.send({
      type: 'start_match',
      arenaKey: selectedArenaKey,
      heroKey: selectedKey,
      playerName
    });
  }
  isRemoteStart = false;

  setState('fight');
  Audio3.music(selectedArenaKey);

  if (Arcade.active() && round === 1) {
    gameState = 'dialog';
    const line = Arcade.introLine?.() || `${enemyDisplayName} siap menghadang!`;
    showDialog(enemyDisplayName, line, () => startMatch());
  } else {
    startMatch();
  }
}

Arcade.init({
  roster: ROSTER,
  arenas: ARENAS,
  getHero: () => selectedKey,
  getStage: () => selectedArenaKey,
  onStartStage: ({ hero, arena, stageIndex }) => {
    selectedKey = hero;
    selectedArenaKey = arena;
    localStorage.setItem('rift_hero', hero);
    localStorage.setItem('rift_arena', arena);
    currentMode = 'ai';
    round = 1;
    startFight();
  },
  onExitArcade: () => {
    backToMenu();
  },
  onShowEnding: (endingKey, onDone) => {
    const imgMap = {
      ch06: 'assets/arcade/ending_ch06.jpg',
      maw: 'assets/arcade/ending_maw.jpg'
    };
    showDialog('TAMAT', 'Perjalanan Arcade selesai! Koin bonus sudah masuk.', () => {
      Progress.addCoins(150);
      updateCoins();
      onDone?.();
    });
    const dText = document.getElementById('dialogText');
    if (dText && imgMap[endingKey]) {
      dText.innerHTML = `<img src="${imgMap[endingKey]}" alt="Ending" style="max-width:220px;border-radius:8px;display:block;margin-bottom:8px;">Perjalanan Arcade selesai!`;
    }
  }
});

document.getElementById('btnArcade')?.addEventListener('click', () => {
  enterFullscreenLandscape();
  closeAllPanels();
  Arcade.start();
});

// ========================================
// LOOP UTAMA (FIGHT & LOBBY)
// ========================================
const fightClock = new THREE.Clock();
let onlineSyncAccum = 0;

function updateCamera(dt) {
  const A = ARENAS[selectedArenaKey] || ARENAS.oldStage;
  if (!player || !enemy) {
    camera.position.set(0, A.camY || 1.55, A.camDist || 5.7);
    camera.lookAt(0, 1.15, 0);
    return;
  }
  const midX = (player.x + enemy.x) * 0.5;
  const dist = Math.abs(player.x - enemy.x);
  const targetZ = Math.max(A.camDist || 5.7, Math.min(8.8, (A.camDist || 5.7) + (dist - 3.5) * 0.45));
  let sx = 0, sy = 0;
  if (cameraShake > 0) {
    cameraShake = Math.max(0, cameraShake - dt);
    sx = (Math.random() - 0.5) * cameraShake;
    sy = (Math.random() - 0.5) * cameraShake;
  }
  camera.position.lerp(new THREE.Vector3(midX + sx, (A.camY || 1.55) + sy, targetZ), Math.min(1, dt * 7));
  camera.lookAt(midX, 1.15, 0);
}

function animateFight() {
  requestAnimationFrame(animateFight);
  const dt = Math.min(fightClock.getDelta(), 0.05);
  if (!document.body.classList.contains('state-fight')) return;

  if (!isPaused) {
    if (gameState === 'fight') {
      timerAccum += dt;
      if (timerAccum >= 1) {
        timerAccum -= 1;
        timer = Math.max(0, timer - 1);
        const tEl = document.getElementById('timer');
        if (tEl) tEl.textContent = String(timer).padStart(2, '0');
        if (timer <= 0) {
          if (player && enemy) {
            if (player.hp >= enemy.hp) finishByKO(player, enemy);
            else finishByKO(enemy, player);
          }
        }
      }
      updatePlayerInput(player, dt);
      if (currentMode === 'ai') updateAI(enemy, player, dt);
    }

    if (player) player.update(dt, enemy);
    if (enemy) enemy.update(dt, player);
    updateProjectiles(dt, player, enemy);
    fx.update(dt);

    if (currentMode === 'online') {
      onlineSyncAccum += dt;
      if (onlineSyncAccum >= 0.06) {
        onlineSyncAccum = 0;
        sendOnlineState();
      }
    }
  }

  updateCamera(dt);
  renderer.render(scene, camera);
}

// ========================================
// BOOT SCREEN (TUNGGU UNDUH PAKET GAME DI AWAL)
// ========================================
const tapStart = document.getElementById('tapStart');
tapStart?.addEventListener('click', async () => {
  if (!tapStart.classList.contains('ready')) return;
  tapStart.classList.add('hide');
  enterFullscreenLandscape();
  setState('lobby');
  Audio3.music('lobby');
  if (localStorage.getItem('rift_intro_seen') !== '1' && Array.isArray(PROLOGUE) && PROLOGUE.length) {
    localStorage.setItem('rift_intro_seen', '1');
    let idx = 0;
    const step = () => {
      if (idx >= PROLOGUE.length) { hideDialog(); return; }
      const item = PROLOGUE[idx++];
      const who = item.speaker || 'NARATOR';
      const line = item.text || '';
      if (item.voice) Audio3.voice('char', item.voice, line, VOICE_STYLE?.[who]);
      showDialog(who, line, step);
    };
    step();
  }
});

(async function initApp() {
  updateCoins();
  setState('loading');
  await waitForGamePackage();
  await applyLobbyTheme(selectedArenaKey);
  await loadAllAnimations();
  await showHero3D(selectedKey);
  animateLobby();
  animatePreviews();
  animateFight();

  const art = new Image();
  art.src = 'assets/splash.jpg';
  await art.decode().catch(() => {});
  if (tapStart) tapStart.classList.add('ready');
  // Sisa aset diunduh di belakang, pemain tidak perlu menunggu
  downloadRest().catch(() => {});
})();