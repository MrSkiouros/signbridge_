// Νόημα — procedural signing avatar (Three.js)
// Hierarchy: root → torso/head/hair, shoulder(upper arm) → forearm → hand → fingers.
// Arms are driven by two-bone IK: a sign gives a palm-centre target, a finger
// direction (F) and a palm normal (N) for each hand, plus a handshape.
import * as THREE from 'three';
import { parseVrm, parseHumanGlb, VrmRig, VrmLook, buildAccessories, licenceOf } from './vrm.js';

const L1 = 0.26;  // upper arm
const L2 = 0.24;  // forearm
const HAND_SCALE = 1.15;            // slightly bigger hands read better
const PALM_OFF = 0.055 * HAND_SCALE; // wrist → palm centre along fingers
export const HEAD_Y = 1.648;
export const HEAD_R = 0.15;
export const DEFAULT_LOOK = { skin: '#c98e6b', hair: '#2a1c16', hairStyle: 'short', eyes: '#1b1b22', brows: 'thin', blush: true, facial: 'none', glasses: 'none', hat: 'none', earrings: false, topStyle: 'sweater', top: '#2b2f3a', accent: '#f2c14e', print: false, pants: '#34384a' };
// palm-centre targets near the face, derived from the head geometry (lateral coords)
export const ANCHORS = {
  chin: [0, HEAD_Y - 0.125, HEAD_R + 0.045], mouth: [0, HEAD_Y - 0.06, HEAD_R + 0.06],
  forehead: [0.1, HEAD_Y + 0.07, HEAD_R + 0.03], temple: [0.17, HEAD_Y + 0.03, 0.12],
  cheek: [0.16, HEAD_Y - 0.075, 0.14], ear: [0.21, HEAD_Y, 0.04],
};

// ---------------------------------------------------------------- handshapes
// curl 0..1 per finger (or [mcp, pip] for bent shapes), spread 0..1,
// thumb: abd (out from palm), opp (across palm), curl.
export const SHAPES = {
  relaxed: { f: [.18, .22, .28, .32], spread: .15, t: { abd: .35, opp: .2, curl: .2 } },
  flat:    { f: [0, 0, 0, 0], spread: 0, t: { abd: .08, opp: .45, curl: .15 } },
  open5:   { f: [0, 0, 0, 0], spread: 1, t: { abd: 1, opp: 0, curl: 0 } },
  fist:    { f: [1, 1, 1, 1], spread: 0, t: { abd: .15, opp: .25, curl: .25 } },
  S:       { f: [1, 1, 1, 1], spread: 0, t: { abd: 0, opp: 1, curl: .85 } },
  good:    { f: [1, 1, 1, 1], spread: 0, t: { abd: .55, opp: 0, curl: 0, up: 1 } },
  point:   { f: [0, 1, 1, 1], spread: 0, t: { abd: 0, opp: .9, curl: .75 } },
  V:       { f: [0, 0, 1, 1], spread: .8, t: { abd: 0, opp: .9, curl: .75 } },
  W:       { f: [0, 0, 0, 1], spread: .6, t: { abd: 0, opp: 1, curl: .85 } },
  four:    { f: [0, 0, 0, 0], spread: .6, t: { abd: 0, opp: 1, curl: .7 } },
  Y:       { f: [1, 1, 1, 0], spread: .3, t: { abd: 1, opp: 0, curl: 0 } },
  L:       { f: [0, 1, 1, 1], spread: 0, t: { abd: 1, opp: 0, curl: 0 } },
  I:       { f: [1, 1, 1, 0], spread: 0, t: { abd: 0, opp: 1, curl: .85 } },
  C:       { f: [[.45, .55], [.45, .55], [.45, .55], [.45, .55]], spread: .05, t: { abd: .55, opp: .45, curl: .25 } },
  O:       { f: [[.6, .75], [.6, .75], [.6, .75], [.6, .75]], spread: 0, t: { abd: .3, opp: 1, curl: .55 } },
  bent:    { f: [[1, 0], [1, 0], [1, 0], [1, 0]], spread: 0, t: { abd: .2, opp: .5, curl: .2 } },
  claw:    { f: [[.2, 1], [.2, 1], [.2, 1], [.2, 1]], spread: .8, t: { abd: .7, opp: .2, curl: .6 } },
  F:       { f: [[.7, .8], 0, 0, 0], spread: .45, t: { abd: .2, opp: 1, curl: .6 } },
};

// ---------------------------------------------------------------- materials
function toonGradient() {
  const data = new Uint8Array([140, 140, 140, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

// Greek word → visible vowel shapes for mouthing (aa, ee, ih, oh, ou)
export function visemes(word) {
  const w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const d = w.slice(i, i + 2);
    if (d === 'ου') { out.push('ou'); i++; continue; }
    if (d === 'αι') { out.push('ee'); i++; continue; }
    if (d === 'ει' || d === 'οι' || d === 'υι') { out.push('ih'); i++; continue; }
    const v = { α: 'aa', ε: 'ee', η: 'ih', ι: 'ih', υ: 'ih', ο: 'oh', ω: 'oh' }[w[i]];
    if (v) out.push(v);
  }
  return out.slice(0, 6);
}

export class Avatar {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    this.grad = toonGradient();
    this.mats = {};
    this.dominant = 'R';
    this.yaw = 0;
    this.idle = true;
    this.lights();
    this.build();
    this.pose = this.restPose();
    this.applyPose(this.pose);
  }

  mat(name, color) {
    if (!this.mats[name]) this.mats[name] = new THREE.MeshToonMaterial({ color, gradientMap: this.grad });
    return this.mats[name];
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8aa0, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.2, 2.6, 2.4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.9);
    rim.position.set(-1.6, 1.8, -1.2);
    this.scene.add(rim);
  }

  build() {
    const root = (this.root = new THREE.Group());
    this.scene.add(root);
    // materials (recoloured by setLook)
    const skin = this.mat('skin', 0xc98e6b);
    const top = this.mat('top', 0x2b2f3a);
    const hair = this.mat('hair', 0x2a1c16);
    this.mat('accent', 0xf2c14e);
    this.mat('pants', 0x34384a);
    this.mat('eye', 0x1b1b22);
    this.mat('white', 0xffffff);
    this.mat('lip', 0x9a4a44);
    this.mat('blush', 0xff8f8f);
    this.mat('lens', 0x1b1b22);

    // chunky, toy-like proportions: big round head, pill body, short neck
    this.torso = new THREE.Group();
    root.add(this.torso);
    this.bodyParts = new THREE.Group();
    this.torso.add(this.bodyParts);
    this.part(this.bodyParts, new THREE.CapsuleGeometry(0.178, 0.25, 10, 24), top, 0, 1.215, 0, 1.17, 1, 0.8);
    this.part(this.bodyParts, new THREE.CapsuleGeometry(0.16, 0.12, 10, 24), this.mats.pants, 0, 0.96, 0, 1.16, 1, 0.8);
    this.part(this.bodyParts, new THREE.SphereGeometry(0.08, 18, 14), top, -0.195, 1.405, 0, 1, 0.9, 1);
    this.part(this.bodyParts, new THREE.SphereGeometry(0.08, 18, 14), top, 0.195, 1.405, 0, 1, 0.9, 1);
    this.part(this.bodyParts, new THREE.CylinderGeometry(0.05, 0.058, 0.08, 16), skin, 0, 1.48, 0);
    this.clothes = new THREE.Group();
    this.torso.add(this.clothes);

    // head
    const head = (this.head = new THREE.Group());
    head.position.set(0, HEAD_Y, 0.005);
    root.add(head);
    this.part(head, new THREE.SphereGeometry(HEAD_R, 40, 30), skin, 0, 0, 0, 1, 1.02, 0.96);
    this.part(head, new THREE.SphereGeometry(0.032, 14, 12), skin, -HEAD_R * 0.98, -0.005, 0, 0.55, 1, 0.95);
    this.part(head, new THREE.SphereGeometry(0.032, 14, 12), skin, HEAD_R * 0.98, -0.005, 0, 0.55, 1, 0.95);
    this.part(head, new THREE.SphereGeometry(0.017, 12, 10), skin, 0, -0.012, HEAD_R * 0.955, 1.1, 0.85, 0.9);
    // eyes: tall glossy ovals
    this.eyes = [];
    for (const x of [-0.052, 0.052]) {
      const e = new THREE.Group();
      e.position.set(x, 0.018, HEAD_R * 0.89);
      head.add(e);
      this.eyeMesh = this.part(e, new THREE.SphereGeometry(0.02, 16, 12), this.mats.eye, 0, 0, 0, 1, 1.35, 0.55);
      this.part(e, new THREE.SphereGeometry(0.0065, 8, 6), this.mats.white, 0.006, 0.01, 0.009);
      this.eyes.push(e);
    }
    for (const x of [-0.085, 0.085]) {
      const b = this.part(head, new THREE.CircleGeometry(0.022, 20), this.mats.blush, x, -0.03, HEAD_R * 0.86);
      b.rotation.y = x > 0 ? 0.5 : -0.5;
      this.mats.blush.transparent = true; this.mats.blush.opacity = 0.45; this.mats.blush.depthWrite = false;
      this.blush = this.blush || []; this.blush.push(b);
    }
    // brows
    this.brows = [];
    for (const x of [-0.052, 0.052]) {
      const b = this.part(head, new THREE.CapsuleGeometry(0.0075, 0.034, 4, 8), hair, x, 0.072, HEAD_R * 0.9);
      b.rotation.z = Math.PI / 2;
      this.brows.push(b);
    }
    // mouth
    this.mouthArc = this.part(head, new THREE.TorusGeometry(0.03, 0.006, 6, 20, Math.PI), this.mats.lip, 0, -0.058, HEAD_R * 0.9);
    this.mouthArc.rotation.z = Math.PI;
    this.mouthO = this.part(head, new THREE.SphereGeometry(0.016, 12, 10), this.mats.eye, 0, -0.065, HEAD_R * 0.9, 1, 1, 0.4);
    this.headwear = new THREE.Group();
    head.add(this.headwear);

    // arms
    this.arms = {};
    for (const side of ['R', 'L']) {
      const s = side === 'R' ? -1 : 1; // avatar faces +z, its right hand is at −x
      const sh = new THREE.Group();
      sh.position.set(s * 0.205, 1.415, 0);
      root.add(sh);
      const upper = this.part(sh, new THREE.CapsuleGeometry(0.05, L1, 6, 14), top, 0, -L1 / 2, 0);
      const fore = new THREE.Group();
      fore.position.y = -L1;
      sh.add(fore);
      const lower = this.part(fore, new THREE.CapsuleGeometry(0.043, L2 - 0.02, 6, 14), top, 0, -L2 / 2 + 0.01, 0);
      const cuff = this.part(fore, new THREE.CylinderGeometry(0.047, 0.047, 0.03, 14), top, 0, -L2 + 0.02, 0);
      const hand = new THREE.Group();
      hand.position.y = -L2;
      fore.add(hand);
      const hg = new THREE.Group();
      hg.scale.setScalar(HAND_SCALE);
      hand.add(hg);
      const h = this.buildHand(hg, s, skin);
      this.arms[side] = { s, sh, fore, hand, upper, lower, cuff, ...h };
    }
    this.setLook(DEFAULT_LOOK);
  }

  part(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  }

  // ---------------------------------------------------------------- customisation
  setLook(look) {
    this.look = { ...DEFAULT_LOOK, ...(this.look || {}), ...look };
    const L = this.look;
    this.mats.skin.color.set(L.skin);
    this.mats.hair.color.set(L.hair);
    this.mats.top.color.set(L.top);
    this.mats.accent.color.set(L.accent);
    this.mats.eye.color.set(L.eyes);
    this.mats.pants.color.set(L.pants);
    this.blush.forEach((b) => (b.visible = L.blush));
    this.brows.forEach((b) => b.scale.set(L.brows === 'thick' ? 1.5 : 1, 1, 1.2));
    // sleeves: short-sleeve tops show skin on the forearm
    const shortSleeve = L.topStyle === 'tee';
    for (const a of Object.values(this.arms)) {
      a.lower.material = shortSleeve ? this.mats.skin : this.mats.top;
      a.cuff.material = shortSleeve ? this.mats.skin : (L.topStyle === 'sweater' || L.topStyle === 'hoodie' ? this.mats.accent : this.mats.top);
    }
    this.rebuildHair();
    this.rebuildClothes();
    this.rebuildFace();
  }

  clear(g) { while (g.children.length) { const c = g.children.pop(); c.traverse?.((o) => o.geometry?.dispose()); } }

  rebuildHair() {
    const g = this.headwear;
    this.clear(g);
    const L = this.look, hair = this.mats.hair, R = HEAD_R;
    const capGeo = (cov) => new THREE.SphereGeometry(R * 1.06, 36, 18, 0, Math.PI * 2, 0, Math.PI * cov);
    const cap = (cov, tilt, sy = 1.05) => { const m = this.part(g, capGeo(cov), hair, 0, 0.012, -0.012, 1.02, sy, 1.02); m.rotation.x = tilt; return m; };
    const hatOn = L.hat !== 'none';
    switch (L.hairStyle) {
      case 'none': break;
      case 'buzz': { const m = this.part(g, new THREE.SphereGeometry(R * 1.012, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.004, -0.006); m.rotation.x = -0.5; break; }
      case 'short': cap(0.5, -0.62); this.part(g, new THREE.SphereGeometry(0.055, 14, 10), hair, 0.045, 0.118, 0.085, 1.5, 0.55, 0.8).rotation.z = -0.3; break;
      case 'curly': {
        cap(0.48, -0.55);
        for (let i = 0; i < 16; i++) {
          const th = (i / 16) * Math.PI * 2, ph = 0.35 + (i % 3) * 0.28;
          const v = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th) * 0.95 - 0.12).normalize().multiplyScalar(R * 1.03);
          if (v.z > R * 0.55 && v.y < R * 0.6) continue; // keep the face clear
          this.part(g, new THREE.SphereGeometry(0.045, 12, 10), hair, v.x, v.y + 0.012, v.z);
        }
        break;
      }
      case 'bun': cap(0.5, -0.62); this.part(g, new THREE.SphereGeometry(0.06, 16, 12), hair, 0, R * 1.0, -R * 0.55); break;
      case 'ponytail': {
        cap(0.5, -0.62);
        this.part(g, new THREE.SphereGeometry(0.03, 12, 10), this.mats.accent, 0, R * 0.55, -R * 0.95);
        const t = this.part(g, new THREE.CapsuleGeometry(0.045, 0.16, 6, 12), hair, 0, R * 0.05, -R * 1.18);
        t.rotation.x = 0.35;
        break;
      }
      case 'long': {
        cap(0.52, -0.6);
        this.part(g, new THREE.CapsuleGeometry(0.12, 0.17, 8, 18), hair, 0, -R * 0.55, -R * 0.42, 1.25, 1, 0.6);
        for (const x of [-1, 1]) this.part(g, new THREE.CapsuleGeometry(0.042, 0.14, 6, 12), hair, x * R * 0.92, -R * 0.35, R * 0.05);
        break;
      }
      case 'puffs': cap(0.46, -0.6); for (const x of [-1, 1]) this.part(g, new THREE.SphereGeometry(0.068, 16, 12), hair, x * R * 0.78, R * 0.82, -R * 0.15); break;
    }
    // headwear
    const acc = this.mats.accent, topM = this.mats.top;
    if (L.hat === 'beanie') {
      const b = this.part(g, new THREE.SphereGeometry(R * 1.1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), topM, 0, 0.022, -0.01, 1.02, 1.12, 1.02); b.rotation.x = -0.32;
      const band = this.part(g, new THREE.TorusGeometry(R * 1.06, 0.022, 10, 36), acc, 0, 0.03, 0.006, 1.03, 1, 1.02); band.rotation.x = Math.PI / 2 - 0.32;
      this.part(g, new THREE.SphereGeometry(0.035, 14, 10), acc, 0, R * 1.16, -R * 0.38);
    } else if (L.hat === 'cap') {
      const c = this.part(g, new THREE.SphereGeometry(R * 1.08, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.46), topM, 0, 0.03, -0.012, 1.02, 1.0, 1.04); c.rotation.x = -0.4;
      const visor = this.part(g, new THREE.CylinderGeometry(R * 0.82, R * 0.82, 0.012, 28, 1, false, -Math.PI / 2, Math.PI), acc, 0, R * 0.48, R * 0.72, 1, 1, 0.75);
      visor.rotation.x = 0.18; visor.rotation.y = Math.PI;
    } else if (L.hat === 'band') {
      const band = this.part(g, new THREE.TorusGeometry(R * 1.03, 0.014, 8, 36), acc, 0, 0.065, -0.01); band.rotation.x = Math.PI / 2 - 0.55;
    }
    if (hatOn && (L.hairStyle === 'bun' || L.hairStyle === 'puffs')) g.children.filter((m) => m.geometry.type === 'SphereGeometry' && m.position.y > R * 0.7 && m.material === hair).forEach((m) => (m.visible = L.hat === 'band'));
  }

  rebuildFace() {
    const g = this.faceExtras || (this.faceExtras = new THREE.Group());
    if (!g.parent) this.head.add(g);
    this.clear(g);
    const L = this.look, R = HEAD_R;
    if (L.glasses !== 'none') {
      const frame = this.mats.lens;
      for (const x of [-0.052, 0.052]) {
        const geo = L.glasses === 'round' ? new THREE.TorusGeometry(0.034, 0.005, 8, 28) : new THREE.TorusGeometry(0.036, 0.005, 4, 4);
        const r = this.part(g, geo, frame, x, 0.016, R * 0.98);
        if (L.glasses === 'square') r.rotation.z = Math.PI / 4;
      }
      this.part(g, new THREE.CapsuleGeometry(0.004, 0.026, 4, 6), frame, 0, 0.022, R * 0.99).rotation.z = Math.PI / 2;
    }
    if (L.facial === 'beard') {
      const b = this.part(g, new THREE.SphereGeometry(R * 1.01, 32, 16, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36), this.mats.hair, 0, 0.0, 0.004, 1.02, 1.04, 0.99);
      b.rotation.x = 0.25;
    }
    if (L.facial === 'beard' || L.facial === 'stache') {
      this.part(g, new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), this.mats.hair, 0, -0.038, R * 0.93).rotation.z = Math.PI / 2;
    }
    const mz = L.facial === 'beard' ? R * 1.04 : R * 0.9;
    this.mouthArc.position.z = mz; this.mouthO.position.z = mz;
    if (L.earrings) for (const x of [-1, 1]) this.part(g, new THREE.TorusGeometry(0.012, 0.003, 6, 14), this.mats.accent, x * R * 0.99, -0.045, 0.004).rotation.y = Math.PI / 2;
  }

  rebuildClothes() {
    const g = this.clothes;
    this.clear(g);
    const L = this.look, acc = this.mats.accent, topM = this.mats.top;
    if (L.topStyle === 'hoodie') {
      const hood = this.part(g, new THREE.TorusGeometry(0.105, 0.04, 10, 24, Math.PI * 1.3), topM, 0, 1.465, -0.03, 1.15, 1, 1);
      hood.rotation.set(Math.PI / 2 + 0.15, 0, Math.PI * 1.35 - Math.PI);
      for (const x of [-0.035, 0.035]) this.part(g, new THREE.CapsuleGeometry(0.005, 0.08, 4, 6), acc, x, 1.36, 0.138);
      this.part(g, new THREE.BoxGeometry(0.2, 0.08, 0.02), topM, 0, 1.1, 0.14).rotation.x = -0.15;
    } else if (L.topStyle === 'sweater') {
      this.part(g, new THREE.TorusGeometry(0.06, 0.016, 8, 22), acc, 0, 1.455, 0, 1, 1, 0.9).rotation.x = Math.PI / 2;
    } else if (L.topStyle === 'collar') {
      for (const x of [-1, 1]) {
        const c = this.part(g, new THREE.ConeGeometry(0.035, 0.07, 3), acc, x * 0.035, 1.445, 0.06);
        c.rotation.set(0.6, 0, x * 2.6);
      }
      for (let i = 0; i < 3; i++) this.part(g, new THREE.SphereGeometry(0.008, 8, 6), acc, 0, 1.38 - i * 0.07, 0.145);
    } else if (L.topStyle === 'tee') {
      this.part(g, new THREE.TorusGeometry(0.06, 0.012, 8, 22), acc, 0, 1.455, 0, 1, 1, 0.9).rotation.x = Math.PI / 2;
      if (L.print) this.part(g, new THREE.CircleGeometry(0.05, 24), acc, 0, 1.28, 0.143);
    }
  }

  // hand local frame: −y = fingers, +z = palm normal, thumb at x = +s (thumb = F×N for the right hand)
  buildHand(hand, s, skin) {
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), skin);
    palm.scale.set(0.041, 0.047, 0.017);
    palm.position.set(0, -0.048, 0);
    hand.add(palm);
    const fingers = [];
    const segs = [[0.04, 0.025, 0.02], [0.044, 0.028, 0.021], [0.041, 0.026, 0.02], [0.033, 0.021, 0.018]];
    const xs = [0.027, 0.009, -0.009, -0.026];
    for (let i = 0; i < 4; i++) {
      let parent = new THREE.Group();
      parent.position.set(s * xs[i], -0.088, 0.002);
      hand.add(parent);
      const joints = [parent];
      segs[i].forEach((len, j) => {
        const r = 0.0092 - j * 0.0008 - (i === 3 ? 0.001 : 0);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), skin);
        m.position.y = -len / 2;
        parent.add(m);
        if (j < 2) {
          const nxt = new THREE.Group();
          nxt.position.y = -len;
          parent.add(nxt);
          joints.push(nxt);
          parent = nxt;
        }
      });
      fingers.push(joints);
    }
    // thumb
    let tb = new THREE.Group();
    tb.position.set(s * 0.034, -0.03, 0.008);
    hand.add(tb);
    const thumb = [tb];
    [0.032, 0.026, 0.021].forEach((len, j) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105 - j * 0.001, len, 4, 8), skin);
      m.position.y = -len / 2;
      tb.add(m);
      if (j < 2) { const n = new THREE.Group(); n.position.y = -len; tb.add(n); thumb.push(n); tb = n; }
    });
    return { fingers, thumb };
  }

  setColors(c) { this.setLook({ skin: c.skin, hair: c.hair, top: c.shirt }); }
  setHair(style) { this.setLook({ hairStyle: style }); }

  // ---------------------------------------------------------------- pose model
  // pose = { R:{pos:[lat,y,z], F:[x,y,z], N:[x,y,z], shape:{...}}, L:{...}, face:{brow, frown, smile, open}, head:{nod, shake, tilt} }
  restHand() {
    return { pos: [0.24, 0.98, 0.06], F: [0, -1, 0.05], N: ['in'], shape: cloneShape(SHAPES.relaxed) };
  }
  restPose() {
    return { R: this.restHand(), L: this.restHand(), face: { brow: 0, frown: 0, smile: 0.35, open: 0 }, head: { nod: 0, shake: 0, tilt: 0 } };
  }

  // convert a lateral vector ([lat,y,z] or a direction name) to avatar space
  dir(v, s) {
    if (typeof v === 'string') v = [v];
    if (typeof v[0] === 'string') {
      const out = new THREE.Vector3();
      for (const n of v) out.add(NAMED[n](s));
      return out.normalize();
    }
    return new THREE.Vector3(v[0] * s, v[1], v[2]).normalize();
  }

  solveArm(arm, hp) {
    const s = this.sideSign(arm);
    const F = this.dir(hp.F, s);
    let N = this.dir(hp.N, s);
    N.addScaledVector(F, -N.dot(F));
    if (N.lengthSq() < 1e-4) N.set(0, 0, 1).addScaledVector(F, -F.z);
    N.normalize();
    const palm = new THREE.Vector3(hp.pos[0] * s, hp.pos[1], hp.pos[2]);
    const target = palm.clone().addScaledVector(F, -PALM_OFF);

    // two-bone IK
    const S = arm.sh.position.clone();
    const d = target.clone().sub(S);
    let dist = d.length();
    dist = Math.min(Math.max(dist, Math.abs(L1 - L2) + 0.02), L1 + L2 - 0.002);
    const dn = d.normalize();
    const cosA = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist);
    const a = Math.acos(Math.min(1, Math.max(-1, cosA)));
    const pole = new THREE.Vector3(s * 0.55, -1, -0.35);
    const pp = pole.addScaledVector(dn, -pole.dot(dn)).normalize();
    const u = dn.clone().multiplyScalar(Math.cos(a)).addScaledVector(pp, Math.sin(a)).normalize();
    const E = S.clone().addScaledVector(u, L1);
    const T = S.clone().addScaledVector(dn, dist);
    const f = T.clone().sub(E).normalize();

    const DOWN = new THREE.Vector3(0, -1, 0);
    const q1 = new THREE.Quaternion().setFromUnitVectors(DOWN, u);
    let fl = f.clone().applyQuaternion(q1.clone().invert());
    const phi = Math.atan2(fl.x, fl.z);
    q1.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), phi));
    fl = f.clone().applyQuaternion(q1.clone().invert());
    const theta = -Math.atan2(fl.z, -fl.y);
    arm.sh.quaternion.copy(q1);
    arm.fore.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), theta);

    // hand orientation: basis X = N×F, Y = −F, Z = N
    const X = new THREE.Vector3().crossVectors(N, F).normalize();
    const Y = F.clone().negate();
    const m = new THREE.Matrix4().makeBasis(X, Y, N);
    const qh = new THREE.Quaternion().setFromRotationMatrix(m);
    const parentQ = arm.sh.quaternion.clone().multiply(arm.fore.quaternion);
    arm.hand.quaternion.copy(parentQ.invert().multiply(qh));
    this.applyShape(arm, hp.shape);
  }

  sideSign(arm) {
    // the dominant hand can be mirrored to the avatar's left
    return arm.s;
  }

  applyShape(arm, sh) {
    const s = arm.s;
    sh.f.forEach((c, i) => {
      const [mcp, pip] = Array.isArray(c) ? c : [c, c];
      const j = arm.fingers[i];
      const spread = (1.5 - i) * 0.12 * sh.spread;
      j[0].rotation.set(-mcp * 1.5, 0, s * spread);
      j[1].rotation.set(-pip * 1.75, 0, 0);
      j[2].rotation.set(-pip * 1.2, 0, 0);
    });
    const t = sh.t;
    const up = t.up || 0;
    arm.thumb[0].rotation.set(-t.opp * 0.75 - up * 0.2, -s * t.opp * 0.55, s * (0.25 + t.abd * 0.95) + s * up * 0.9);
    arm.thumb[1].rotation.set(-t.curl * 0.6, 0, -s * t.curl * 0.55);
    arm.thumb[2].rotation.set(-t.curl * 0.7, 0, -s * t.curl * 0.35);
  }

  applyFace(face, head) {
    const b = face.brow || 0, fr = face.frown || 0;
    this.brows.forEach((br, i) => {
      const side = i === 0 ? -1 : 1;
      br.position.y = 0.072 + b * 0.016 - fr * 0.007;
      br.rotation.z = Math.PI / 2 + side * (fr * 0.35 - b * 0.12);
    });
    const smile = face.smile || 0, open = face.open || 0;
    this.mouthArc.visible = open < 0.5;
    this.mouthArc.scale.set(1, 0.25 + smile * 0.75, 1);
    this.mouthO.visible = open >= 0.5;
    this.mouthO.scale.set(0.8 + open * 0.3, 0.8 + open * 0.6, 0.4);
    this.head.rotation.set((head.nod || 0) * 0.25, (head.shake || 0) * 0.35, (head.tilt || 0) * 0.2);
  }

  applyPose(p) {
    this.lastPose = p;
    if (this.rig) { this.rig.applyPose(p, this.dominant, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)); return; }
    // dominant hand: 'R' signs with the avatar's right; 'L' mirrors
    const dom = this.dominant === 'R' ? this.arms.R : this.arms.L;
    const non = this.dominant === 'R' ? this.arms.L : this.arms.R;
    this.solveArm(dom, p.R);
    this.solveArm(non, p.L);
    this.applyFace(p.face, p.head);
  }

  // ---------------------------------------------------------------- mouthing
  mouth(word, dur) {
    const v = visemes(word);
    this.mouthing = v.length ? { v, t0: performance.now() / 1000, dur: Math.max(0.25, Math.min(dur * 0.85, v.length * 0.28)) } : null;
  }
  mouthAt(time) {
    const m = this.mouthing;
    const w = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    if (!m) return w;
    const x = (time - m.t0) / m.dur;
    if (x < 0 || x > 1) { if (x > 1) this.mouthing = null; return w; }
    const pos = x * m.v.length, i = Math.min(m.v.length - 1, Math.floor(pos));
    const k = Math.sin((pos - i) * Math.PI); // open–close per syllable
    w[m.v[i]] = 0.25 + 0.5 * k;
    return w;
  }

  // ---------------------------------------------------------------- VRM avatars
  async useVrm(buf, opts = {}) {
    const vrm = opts.realistic ? await parseHumanGlb(buf, opts) : await parseVrm(buf);
    this.clearVrm();
    vrm.scene.rotation.y = 0;
    this.scene.add(vrm.scene);
    vrm.scene.updateMatrixWorld(true);
    this.vrm = vrm;
    this.rig = new VrmRig(vrm);
    this.vrmLook = new VrmLook(vrm);
    this.accMats = { frame: new THREE.MeshToonMaterial({ color: 0x1b1b22, gradientMap: this.grad }), hat: new THREE.MeshToonMaterial({ color: 0x2b2f3a, gradientMap: this.grad }), accent: new THREE.MeshToonMaterial({ color: 0xf2c14e, gradientMap: this.grad }) };
    this.root.visible = false;
    this.resize();
    if (this.lastPose) this.applyPose(this.lastPose);
    return licenceOf(vrm);
  }
  clearVrm() {
    if (!this.vrm) return;
    this.scene.remove(this.vrm.scene);
    this.rig.dispose();
    this.vrm = this.rig = this.vrmLook = this.accG = null;
    this.root.visible = true;
    this.resize();
  }
  // look: { colors:{part:hex|null}, glasses, hat, earrings, hatColor, accent, hands }
  setVrmLook(look) {
    if (!this.rig) return;
    for (const [part, hex] of Object.entries(look.colors || {})) if (this.vrmLook.has(part)) this.vrmLook.set(part, hex);
    this.accMats.hat.color.set(look.hatColor || '#2b2f3a');
    this.accMats.accent.color.set(look.accent || '#f2c14e');
    if (this.accG) { this.accG.parent?.remove(this.accG); this.accG.traverse((o) => o.geometry?.dispose()); }
    this.accG = buildAccessories(this.rig, look, this.accMats);
    this.rig.handScale = look.hands || 1;
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // fit signing space: ~1.1 m tall, ~1.0 m wide around the chest
    let vH = 1.24, vW = 1.06, cy = 1.37;
    if (this.rig) {
      // a VRM body is framed from the hips to the top of the head
      const c = this.rig.cal, hc = this.rig.headCentre.y, top = Math.max(hc + this.rig.headR * 1.25, Math.min(this.rig.hairTop, hc + this.rig.headR * 2) + 0.05), bottom = c.sh.y - 0.5 * c.ky;
      vH = (top - bottom) * 1.04; vW = vH * 0.86; cy = (top + bottom) / 2;
    }
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(vH / 2 / tanV, vW / 2 / (tanV * this.camera.aspect));
    this.camera.position.set(0, cy + 0.01, dist);
    this.camera.lookAt(0, cy - 0.01, 0);
    this.camera.updateProjectionMatrix();
  }

  render(time, reducedMotion) {
    const dt = Math.min(0.05, Math.max(0, time - (this.lastT ?? time))); this.lastT = time;
    const blinkOn = (time % 4.2) < 0.12;
    if (this.rig) {
      this.vrm.scene.rotation.y = this.yaw;
      this.rig.update(dt, time, this.mouthAt(time), blinkOn ? 1 : 0, this.idle && !reducedMotion);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    // mouthing on the built-in face: open vowels round the mouth, i/e widen it
    const mw = this.mouthAt(time);
    const open = Math.max(mw.aa, mw.oh * 0.8, mw.ou * 0.6);
    if (open > 0.05 || mw.ee + mw.ih > 0.05) {
      this.mouthO.visible = open > 0.2; this.mouthArc.visible = !this.mouthO.visible;
      this.mouthO.scale.set(mw.ou ? 0.7 : 0.9 + mw.aa * 0.3, 0.7 + open * 0.8, 0.4);
      this.mouthArc.scale.set(1 + (mw.ee + mw.ih) * 0.35, 0.3, 1);
    }
    if (this.idle && !reducedMotion) {
      const br = Math.sin(time * 1.6) * 0.004;
      this.torso.position.y = br;
      this.head.position.y = HEAD_Y + br;
    }
    // blink every ~4 s
    const blink = blinkOn ? 0.15 : 1;
    this.eyes.forEach((e) => (e.scale.y = blink));
    this.root.rotation.y = this.yaw;
    this.renderer.render(this.scene, this.camera);
  }
}

const NAMED = {
  up: () => new THREE.Vector3(0, 1, 0),
  down: () => new THREE.Vector3(0, -1, 0),
  fwd: () => new THREE.Vector3(0, 0, 1),
  back: () => new THREE.Vector3(0, 0, -1),
  out: (s) => new THREE.Vector3(s, 0, 0),
  in: (s) => new THREE.Vector3(-s, 0, 0),
};

export function cloneShape(sh) {
  return { f: sh.f.map((c) => (Array.isArray(c) ? [...c] : c)), spread: sh.spread, t: { ...sh.t } };
}
