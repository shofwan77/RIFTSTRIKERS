// ========================================
// EFEK TARUNG GAYA KOMIK
// Bentuk padat bergaris tinta + tekstur Kenney Particle Pack (CC0).
// Animasinya sengaja dipatah-patah (18 gambar per detik) seperti digambar per frame.
// ========================================
import * as THREE from 'three';

const FPS = 18;
const INK = '#140a08';
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.random() * list.length | 0];

const loader = new THREE.TextureLoader();
const cache = {};
export function fxTex(name) {
  return cache[name] ??= loader.load(`assets/effects/${name}.png`, t => { t.colorSpace = THREE.SRGBColorSpace; });
}

// ---------- GAMBAR TANGAN DI CANVAS ----------
function canvasTex(draw, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ledakan bergerigi: duri tidak rata, garis luar tebal, inti putih
function burstTex(spikes, outer, inner) {
  return canvasTex((g, s) => {
    const star = (radius, dip) => {
      g.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = i / (spikes * 2) * Math.PI * 2 + rand(-0.09, 0.09);
        const r = radius * (i % 2 ? dip * rand(0.8, 1.2) : rand(0.68, 1));
        g[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
      }
      g.closePath();
    };
    g.lineJoin = 'miter';
    star(s * 0.46, 0.46);
    g.lineWidth = s * 0.045; g.strokeStyle = INK; g.stroke();
    g.fillStyle = outer; g.fill();
    star(s * 0.3, 0.5); g.fillStyle = inner; g.fill();
    star(s * 0.16, 0.55); g.fillStyle = '#fffdf2'; g.fill();
  });
}

// Serpihan runcing, ujung kanan tebal
const shardTex = canvasTex((g, s) => {
  g.beginPath();
  g.moveTo(8, s / 2); g.lineTo(s - 46, s / 2 - 22); g.lineTo(s - 8, s / 2 + 2); g.lineTo(s - 50, s / 2 + 20);
  g.closePath();
  g.lineWidth = 12; g.strokeStyle = INK; g.stroke();
  g.fillStyle = '#fff'; g.fill();
});

// Kerikil / bara: segi tak beraturan
const chipTex = canvasTex((g, s) => {
  g.beginPath();
  [[0.5, 0.1], [0.82, 0.38], [0.68, 0.86], [0.28, 0.76], [0.16, 0.36]]
    .forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, y * s));
  g.closePath();
  g.lineWidth = s * 0.1; g.strokeStyle = INK; g.stroke();
  g.fillStyle = '#fff'; g.fill();
}, 64);

// Lidah api: 4 gambar bergantian, garis tepi tinta
const FLAMES = [0, 1, 2, 3].map(() => canvasTex((g, s) => {
  const x = f => s * (f + rand(-0.04, 0.04)), y = f => s * (f + rand(-0.03, 0.03));
  g.beginPath();
  g.moveTo(s * 0.5, s * 0.95);
  g.quadraticCurveTo(x(0.1), y(0.9), x(0.2), y(0.55));
  g.quadraticCurveTo(x(0.28), y(0.62), x(0.34), y(0.6));
  g.quadraticCurveTo(x(0.26), y(0.34), x(0.4), y(0.18));
  g.quadraticCurveTo(x(0.42), y(0.38), x(0.5), y(0.4));
  g.quadraticCurveTo(x(0.48), y(0.14), x(0.66), y(0.06));
  g.quadraticCurveTo(x(0.6), y(0.3), x(0.7), y(0.46));
  g.quadraticCurveTo(x(0.74), y(0.4), x(0.82), y(0.3));
  g.quadraticCurveTo(x(0.94), y(0.9), s * 0.5, s * 0.95);
  g.lineJoin = 'round';
  g.lineWidth = s * 0.05; g.strokeStyle = INK; g.stroke();
  g.fillStyle = '#fff'; g.fill();
}));

// Cipratan cat ala Street Fighter 6: gumpalan, lidah cat, dan titik-titik
const SPLATS = [0, 1, 2].map(() => canvasTex((g, s) => {
  const c = s / 2, at = (a, r) => [c + Math.cos(a) * r, c + Math.sin(a) * r];
  const dot = (a, r, size) => { g.beginPath(); g.arc(...at(a, r), size, 0, 7); g.fill(); };
  g.fillStyle = '#fff';
  g.beginPath();
  const edge = Array.from({ length: 22 }, (_, i) => s * (i % 2 ? rand(0.13, 0.19) : rand(0.2, 0.29)));
  edge.forEach((r, i) => {
    const a = i / edge.length * Math.PI * 2, mid = a + Math.PI / edge.length;
    if (!i) g.moveTo(...at(a, r));
    g.quadraticCurveTo(...at(a, r), ...at(mid, (r + edge[(i + 1) % edge.length]) / 2));
  });
  g.fill();
  for (let i = 0; i < 13; i++) {
    const a = rand(0, 7), len = s * rand(0.28, 0.46), w = rand(0.05, 0.13);
    g.beginPath();
    g.moveTo(...at(a - w * 2, s * 0.14)); g.lineTo(...at(a, len)); g.lineTo(...at(a + w * 2, s * 0.14));
    g.fill();
    dot(a, len, s * rand(0.008, 0.022));
  }
  for (let i = 0; i < 45; i++) dot(rand(0, 7), s * rand(0.28, 0.48), s * rand(0.003, 0.016));
}, 512));

// Dua lapis cipratan di belakang karakter (menu, pilih jagoan, layar VS)
export function makeBackdrop(size = 3) {
  const group = new THREE.Group();
  group.visible = false; // cipratan di belakang karakter dimatikan
  const layers = [[1, 0.8, 0, 0], [0.68, 0.95, 0.35, -0.3]].map(([k, opacity, x, y], i) => {
    const s = sprite(SPLATS[i], 0xffffff, -2 + i);
    s.material.opacity = opacity; s.material.fog = false; s.material.rotation = i * 2.2;
    s.scale.setScalar(size * k); s.position.set(x * size / 3, y * size / 3, i * 0.02);
    group.add(s);
    return s;
  });
  return {
    group,
    color(hex) { layers[0].material.color.set(hex); layers[1].material.color.set(hex).multiplyScalar(0.45); }
  };
}

const BURSTS = {
  light: [burstTex(8, '#ffb020', '#ffe45e'), burstTex(9, '#ffb020', '#ffe45e')],
  heavy: [burstTex(11, '#e2231a', '#ff9d1e'), burstTex(12, '#e2231a', '#ff9d1e')],
  super: [burstTex(14, '#1546c8', '#3fd0ff'), burstTex(13, '#1546c8', '#3fd0ff')],
  block: [burstTex(5, '#5aa9e6', '#d6f0ff')]
};

function sprite(map, color = 0xffffff, order = 5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false }));
  s.renderOrder = order;
  return s;
}

// ---------- KUMPULAN EFEK SESAAT ----------
export function createFX(scene, { touch = false, enabled = () => true } = {}) {
  const items = [];
  const MAX = touch ? 60 : 130;

  function drop(it) {
    scene.remove(it.obj);
    if (it.obj.isMesh) it.obj.geometry.dispose();
    it.obj.material.dispose();
  }
  function add(obj, life, step, delay = 0) {
    obj.visible = delay <= 0;
    scene.add(obj);
    items.push({ obj, life, step, age: -delay });
    while (items.length > MAX) drop(items.shift());
    return obj;
  }

  function burst(pos, kind, size) {
    const s = sprite(pick(BURSTS[kind]), 0xffffff, 8);
    s.material.depthTest = false;
    s.material.rotation = rand(-0.5, 0.5);
    s.position.copy(pos);
    add(s, 0.17, (o, k) => {
      o.scale.setScalar(size * (k < 0.3 ? 0.7 : k < 0.65 ? 1.15 : 0.95));
      o.material.opacity = k < 0.65 ? 1 : 0.55;
    });
  }

  function shards(pos, dir, color, count, speed) {
    for (let i = 0; i < (touch ? Math.ceil(count * 0.65) : count); i++) {
      const a = rand(-1.1, 1.1) + (dir < 0 ? Math.PI : 0);
      const v = rand(0.5, 1) * speed, vx = Math.cos(a) * v, vy = Math.sin(a) * v + 1;
      const s = sprite(shardTex, color, 7);
      const len = rand(0.3, 0.6);
      s.position.copy(pos);
      add(s, rand(0.18, 0.3), (o, k, dt) => {
        const fall = vy - 9 * k * 0.25;
        o.position.x += vx * dt * (1 - k);
        o.position.y += fall * dt * (1 - k);
        o.material.rotation = Math.atan2(fall, vx);
        o.scale.set(len * (1 - k * 0.6), len * 0.55 * (1 - k * 0.6), 1);
      });
    }
  }

  // Kepulan debu di lantai
  function dust(pos, count = 4, size = 0.8, color = 0xcbb89a) {
    if (!enabled()) return;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const s = sprite(fxTex(pick(['smoke_01', 'smoke_04', 'smoke_07'])), color, 4);
      const spin = rand(0, 6), vx = side * rand(0.4, 1.8), sz = size * rand(0.7, 1.2);
      s.position.set(pos.x + side * rand(0, 0.25), 0.15, pos.z + rand(-0.2, 0.4));
      add(s, rand(0.3, 0.5), (o, k, dt) => {
        o.position.x += vx * dt * (1 - k);
        o.position.y = 0.15 + k * 0.3;
        o.scale.setScalar(sz * (0.5 + k * 0.8));
        o.material.rotation = spin + k * side;
        o.material.opacity = 0.85 * (1 - k * k);
      });
    }
  }

  // Bekas gosong / retakan di lantai
  function mark(pos, name, size, color = 0x15100c, life = 2.4) {
    if (!enabled()) return;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: fxTex(name), color, transparent: true, depthWrite: false })
    );
    m.rotation.set(-Math.PI / 2, 0, rand(0, 6));
    m.position.set(pos.x, 0.03 + rand(0, 0.01), pos.z);
    add(m, life, (o, k) => { o.material.opacity = k < 0.7 ? 0.8 : 0.8 * (1 - k) / 0.3; });
  }

  function debris(pos, count, color) {
    for (let i = 0; i < count; i++) {
      const s = sprite(chipTex, color, 6);
      const vx = rand(-3, 3), sz = rand(0.07, 0.15);
      let vy = rand(2, 4.5);
      s.position.set(pos.x, 0.1, pos.z + rand(-0.3, 0.5));
      add(s, rand(0.4, 0.65), (o, k, dt) => {
        vy -= 14 * dt;
        o.position.x += vx * dt;
        o.position.y = Math.max(0.05, o.position.y + vy * dt);
        o.material.rotation += vx * dt * 3;
        o.scale.setScalar(sz);
      });
    }
  }

  return {
    dust, mark,
    // Cat menyiprat di belakang titik kena, tidak menutupi badan
    splash(pos, color, size = 2.6) {
      return; // cipratan cat dimatikan
      [[color, size, 0], [0x16090c, size * 0.6, 0.03]].forEach(([c, sz, delay], i) => {
        const s = sprite(pick(SPLATS), c, 1 + i);
        s.position.set(pos.x, pos.y, pos.z - 0.6 + i * 0.02);
        s.material.rotation = rand(0, 6);
        add(s, 0.55, (o, k) => {
          o.scale.setScalar(sz * (k < 0.12 ? 0.55 : k < 0.3 ? 1.08 : 1 + k * 0.08));
          o.material.opacity = k < 0.55 ? 0.95 : 0.95 * (1 - k) / 0.45;
        }, delay);
      });
    },
    // Arena menggelap saat jurus pamungkas, karakter tetap terang
    darken(duration = 1.1) {
      if (!enabled()) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 40),
        new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
      m.position.set(0, 4, -1.6);
      m.renderOrder = 0;
      add(m, duration, (o, k) => { o.material.opacity = k < 0.75 ? 0.7 : 0.7 * (1 - k) / 0.25; });
    },
    // kind: light | heavy | super | block ; dir: arah dorongan pukulan
    hit(pos, kind = 'light', dir = 1) {
      if (!enabled()) return;
      const p = pos.clone();
      p.x -= dir * 0.18; p.y += rand(-0.15, 0.2); p.z += 0.25;
      if (kind === 'block') {
        burst(p, 'block', 0.85);
        shards(p, -dir, 0xbfe6ff, 4, 4);
        return;
      }
      const big = kind !== 'light';
      burst(p, kind, kind === 'super' ? 2.4 : big ? 1.7 : 1.15);
      shards(p, dir, kind === 'super' ? 0x8fe4ff : 0xffdf5e, big ? 9 : 5, big ? 8 : 6);
      if (big) {
        const sc = sprite(fxTex('scratch_01'), 0xfff1d0, 7);
        sc.position.copy(p);
        sc.material.rotation = rand(0, 6);
        add(sc, 0.2, (o, k) => { o.scale.setScalar(1.6 + k * 0.8); o.material.opacity = 1 - k; });
        dust(pos, 3, 0.7);
      }
    },
    // Orang jatuh / K.O.
    slam(pos, strong = false) {
      if (!enabled()) return;
      dust(pos, strong ? 10 : 6, strong ? 1.4 : 1);
      debris(pos, strong ? 9 : 4, 0x8a7258);
      mark(pos, 'dirt_02', strong ? 2.6 : 1.7, 0x3a2a1c, strong ? 3 : 1.6);
    },
    // Api / bola tenaga; panggil update(dt) tiap frame selama terbang
    projectile(isSuper, dir) {
      const group = new THREE.Group();
      const colors = isSuper ? [0x1546c8, 0x3fd0ff, 0xf2fdff] : [0xc4210f, 0xff8a1c, 0xfff0a8];
      const size = isSuper ? 1.55 : 0.95;
      const layers = colors.map((c, i) => {
        const s = sprite(FLAMES[i], c, 5 + i);
        s.scale.setScalar(size * (1 - i * 0.27));
        s.position.set(dir * i * 0.06, 0, i * 0.02);
        group.add(s);
        return s;
      });
      let t = 0, frame = -1, puff = 0;
      return {
        group,
        update(dt) {
          t += dt; puff -= dt;
          const f = Math.floor(t * FPS);
          if (f !== frame) {
            frame = f;
            layers.forEach((s, i) => {
              s.material.map = FLAMES[(f + i) % 4];
              // lidah api menghadap ke belakang
              s.material.rotation = dir * Math.PI / 2 + rand(-0.25, 0.25);
              s.scale.setScalar(size * (1 - i * 0.27) * rand(0.88, 1.12));
            });
          }
          if (puff <= 0 && enabled()) {
            puff = 0.07;
            const s = sprite(fxTex('smoke_04'), colors[0], 4);
            s.position.copy(group.position);
            s.position.x -= dir * 0.35;
            s.material.rotation = rand(0, 6);
            add(s, 0.28, (o, k) => { o.scale.setScalar(size * (0.6 - k * 0.3)); o.material.opacity = 0.6 * (1 - k); });
          }
        },
        dispose() { layers.forEach(s => s.material.dispose()); }
      };
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.age += dt;
        if (it.age < 0) continue;
        it.obj.visible = true;
        const k = Math.min(1, Math.floor(it.age * FPS) / FPS / it.life);
        it.step(it.obj, k, dt);
        if (it.age >= it.life) { drop(it); items.splice(i, 1); }
      }
    },
    clear() { items.splice(0).forEach(drop); }
  };
}

// ---------- GARIS FOKUS KOMIK (pengganti kilat warna polos) ----------
export function speedLines(color = '#fff', duration = 260) {
  const c = document.createElement('canvas');
  const W = c.width = 640, H = c.height = 360;
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:6;pointer-events:none';
  document.body.appendChild(c);
  const g = c.getContext('2d');
  const draw = () => {
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const a = rand(0, Math.PI * 2), w = rand(0.006, 0.026), inner = rand(0.62, 0.95);
      const at = (ang, r) => [W / 2 + Math.cos(ang) * r * W * 0.6, H / 2 + Math.sin(ang) * r * H * 0.66];
      g.beginPath();
      g.moveTo(...at(a, inner));
      g.lineTo(...at(a - w, 1.5));
      g.lineTo(...at(a + w, 1.5));
      g.fillStyle = i % 4 ? color : INK;
      g.fill();
    }
  };
  draw();
  const timer = setInterval(draw, 1000 / 14);
  setTimeout(() => { clearInterval(timer); c.remove(); }, duration);
}

// ---------- EFEK YANG NEMPEL DI KARAKTER ----------
// Cuma jejak ayunan tipis di tangan/kaki saat menyerang
const TRAIL = 7;
function ribbon(color, opacity) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
  const idx = [];
  for (let i = 0; i < TRAIL - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
  mesh.frustumCulled = false;
  return mesh;
}

export function findLimbs(model) {
  const hands = [], feet = [];
  model.traverse(o => {
    if (!o.isBone) return;
    if (/(Left|Right)Hand$/.test(o.name)) hands.push(o);
    if (/(Left|Right)Foot$/.test(o.name)) feet.push(o);
  });
  return { hands, feet };
}

export function makeCharFx(color, { hands, feet }) {
  const group = new THREE.Group(), v = new THREE.Vector3();
  const limbs = [...hands, ...feet].map((bone, i) => {
    const outer = ribbon(color, 0.55), core = ribbon(0xfff8e4, 0.7);
    core.renderOrder = 4; outer.renderOrder = 3;
    group.add(outer, core);
    return { bone, isFoot: i >= hands.length, outer, core, path: [] };
  });
  let last = -1;

  function shape(mesh, path, width) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < TRAIL; i++) {
      const p = path[Math.min(i, path.length - 1)];
      const q = path[Math.min(i + 1, path.length - 1)];
      const r = path[Math.max(0, Math.min(i - 1, path.length - 1))];
      let dx = r.x - q.x, dy = r.y - q.y;
      const len = Math.hypot(dx, dy) || 1;
      const w = width * (1 - i / (TRAIL - 1));
      const nx = -dy / len * w, ny = dx / len * w;
      pos.setXYZ(i * 2, p.x + nx, p.y + ny, p.z + 0.05);
      pos.setXYZ(i * 2 + 1, p.x - nx, p.y - ny, p.z + 0.05);
    }
    pos.needsUpdate = true;
  }

  return {
    group,
    update(t, { attack = null } = {}) {
      const kicking = !!attack && /kick|sweep/i.test(attack);
      const tick = Math.floor(t * 30);
      const sample = tick !== last;
      last = tick;
      for (const l of limbs) {
        l.bone.getWorldPosition(v);
        if (sample) {
          l.path.unshift(v.clone());
          if (l.path.length > TRAIL) l.path.pop();
        }
        const moved = l.path.length > 2 ? l.path[0].distanceTo(l.path[2]) : 0;
        const show = !!attack && l.isFoot === kicking && moved > 0.14;
        l.outer.visible = l.core.visible = show;
        if (show) {
          shape(l.outer, l.path, l.isFoot ? 0.09 : 0.055);
          shape(l.core, l.path, l.isFoot ? 0.035 : 0.022);
        }
      }
    }
  };
}

// Serpihan yang melayang di arena (bara / debu)
export function makeMote(color) {
  const s = sprite(chipTex, color, 2);
  s.material.opacity = 0.75;
  s.material.rotation = rand(0, 6);
  s.scale.setScalar(rand(0.035, 0.08));
  return s;
}