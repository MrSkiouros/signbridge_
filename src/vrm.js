// SignBridge — VRM avatars (VRoid etc.) driven by the same sign engine.
// The sign library is authored for the built-in avatar's proportions; this
// module maps every target onto the loaded body (head region → face, body
// region → shoulders/chest), solves the arms with two-bone IK on the VRM's
// normalized humanoid bones, poses the fingers, and drives the face.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, VRMHumanoid } from '@pixiv/three-vrm';

// built-in avatar reference points (see avatar.js)
const HEAD_Y = 1.648, HEAD_R = 0.15;
const O = { shY: 1.415, shX: 0.205, arm: 0.26 + 0.24, chin: HEAD_Y - HEAD_R * 1.02, eyes: HEAD_Y + 0.018, front: 0.005 + HEAD_R * 0.96, chest: 0.142 };
const PALM_OFF_O = 0.055 * 1.15;

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const basis = (p, s) => { const z = v3().crossVectors(p, s).normalize(); const y = s.clone().sub(p.clone().multiplyScalar(s.dot(p))).normalize(); return new THREE.Matrix4().makeBasis(p.clone().normalize(), y, z); };
// rotation taking rest (primary, secondary) axes onto target ones
function frameQ(restP, restS, p, s) {
  const m = basis(p, s).multiply(basis(restP, restS).invert());
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export async function parseVrm(buf) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = await loader.parseAsync(buf, '');
  const vrm = gltf.userData.vrm;
  if (!vrm) throw new Error('Το αρχείο δεν είναι VRM.');
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  if (VRMUtils.combineSkeletons) VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // VRM 0.x faces −z
  vrm.scene.traverse((o) => { o.frustumCulled = false; });
  return vrm;
}

// ---- realistic humans (Microsoft Rocketbox, MIT): plain glTF with a 3ds Max
// Biped skeleton and ARKit face shapes. We build a VRM-style normalized
// humanoid on top of it so the same sign engine drives it.
const BIPED = { hips: 'Pelvis', spine: 'Spine', chest: 'Spine1', upperChest: 'Spine2', neck: 'Neck', head: 'Head', leftEye: 'LEye', rightEye: 'REye' };
for (const [side, S] of [['left', 'L'], ['right', 'R']]) {
  Object.assign(BIPED, { [side + 'Shoulder']: `${S}_Clavicle`, [side + 'UpperArm']: `${S}_UpperArm`, [side + 'LowerArm']: `${S}_Forearm`, [side + 'Hand']: `${S}_Hand`,
    [side + 'UpperLeg']: `${S}_Thigh`, [side + 'LowerLeg']: `${S}_Calf`, [side + 'Foot']: `${S}_Foot`,
    [side + 'ThumbMetacarpal']: `${S}_Finger0`, [side + 'ThumbProximal']: `${S}_Finger01`, [side + 'ThumbDistal']: `${S}_Finger02` });
  ['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => ['Proximal', 'Intermediate', 'Distal'].forEach((seg, j) => (BIPED[side + f + seg] = `${S}_Finger${i + 1}${j ? j : ''}`)));
}
export const ROCKETBOX_FACE = {
  aa: ['AA_VI_10_aa', 'AK_25_JawOpen*0.25'], ee: ['AA_VI_11_E'], ih: ['AA_VI_12_I'], oh: ['AA_VI_13_O'], ou: ['AA_VI_14_U'],
  blink: ['AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight'],
  brow: ['AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 'AK_21_EyeWideLeft*0.4', 'AK_22_EyeWideRight*0.4'],
  frown: ['AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_19_EyeSquintLeft*0.3', 'AK_20_EyeSquintRight*0.3'],
  smile: ['AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight'],
};
export async function parseHumanGlb(buf, meta = {}) {
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const byName = {};
  scene.traverse((o) => { if (o.isBone || o.type === 'Bone' || /Bip01/.test(o.name)) byName[o.name.replace(/^.*Bip01_?/, '')] = o; o.frustumCulled = false; });
  const bones = {};
  for (const [hb, n] of Object.entries(BIPED)) if (byName[n]) bones[hb] = { node: byName[n] };
  const humanoid = new VRMHumanoid(bones, { autoUpdateHumanBones: true });
  scene.add(humanoid.normalizedHumanBonesRoot);
  // realistic materials: soften the exported Phong→PBR look a little
  scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if ('roughness' in m) { m.roughness = 0.78; m.metalness = 0; } if (/opacity/i.test(m.name)) { m.transparent = true; m.alphaTest = 0.3; m.depthWrite = true; } } });
  return { scene, humanoid, expressionManager: null, meta: { metaVersion: '1', name: meta.name || 'Rocketbox', authors: [meta.author || 'Microsoft Rocketbox (MIT)'], modification: 'allowModification', allowRedistribution: true, avatarPermission: 'everyone', commercialUsage: 'corporation', creditNotation: 'required' },
    faceMap: ROCKETBOX_FACE, realistic: true, update() { humanoid.update(); } };
}

// readable licence summary from VRM 1.0 or 0.x meta
export function licenceOf(vrm) {
  const m = vrm.meta || {};
  const v1 = m.metaVersion === '1';
  const authors = v1 ? (m.authors || []).join(', ') : m.author || '';
  const modOk = v1 ? m.modification && m.modification !== 'prohibited' : true;
  const redistOk = v1 ? !!m.allowRedistribution : /cc0|cc_by|redistribution_prohibited/i.test(m.licenseName || '') ? !/prohibited/i.test(m.licenseName) : false;
  const commercial = v1 ? m.commercialUsage : m.commercialUssageName || m.commercialUsageName;
  return { name: m.name || m.title || 'VRM', authors: authors || 'άγνωστος', modOk, redistOk, commercial: commercial || '', onlyAuthor: v1 ? m.avatarPermission === 'onlyAuthor' : m.allowedUserName === 'OnlyAuthor', credit: v1 ? m.creditNotation === 'required' : true };
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const SEG = ['Proximal', 'Intermediate', 'Distal'];

export class VrmRig {
  constructor(vrm) {
    this.vrm = vrm;
    this.h = vrm.humanoid;
    this.h.resetNormalizedPose();
    vrm.scene.updateMatrixWorld(true);
    this.morphMeshes = [];
    vrm.scene.traverse((o) => { if (o.isMesh && o.morphTargetDictionary) this.morphMeshes.push(o); });
    this.calibrate();
    this.handScale = 1;
    this.mouthW = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
  }
  nb(name) { return this.h.getNormalizedBoneNode(name); }
  rb(name) { return this.h.getRawBoneNode(name); }
  wp(name) { const n = this.rb(name); return n ? n.getWorldPosition(v3()) : null; }

  // ------------------------------------------------------------ proportions
  calibrate() {
    const P = (n) => this.wp(n);
    const head = P('head'), neck = P('neck') || head;
    this.arms = {};
    for (const [side, pre, sx] of [['R', 'right', -1], ['L', 'left', 1]]) {
      const up = P(pre + 'UpperArm'), lo = P(pre + 'LowerArm'), ha = P(pre + 'Hand'), mid = P(pre + 'MiddleProximal') || ha.clone().add(v3(sx * 0.08, 0, 0));
      const th = [P(pre + 'ThumbMetacarpal') || P(pre + 'ThumbProximal'), P(pre + 'ThumbProximal'), P(pre + 'ThumbDistal')];
      // the hand's own frame at rest (works for T-pose VRoid and A-pose Rocketbox alike)
      const idx = P(pre + 'IndexProximal'), lit = P(pre + 'LittleProximal');
      const Fr = mid.clone().sub(ha).normalize();
      let Sr = idx && lit ? idx.clone().sub(lit).normalize() : v3(0, 0, 1);
      Sr.addScaledVector(Fr, -Sr.dot(Fr)).normalize();
      const Nr = v3().crossVectors(Fr, Sr).multiplyScalar(sx).normalize(); // palm normal (T-pose: −y)
      this.arms[side] = {
        pre, sx, l1: up.distanceTo(lo), l2: lo.distanceTo(ha), palmOff: ha.distanceTo(mid) * 0.62,
        upRest: lo.clone().sub(up).normalize(), loRest: ha.clone().sub(lo).normalize(), haRest: Fr,
        palmRest: Nr, sideRest: Sr,
        curlAxis: v3().crossVectors(Fr, Nr).normalize(),
        spreadAxis: Nr.clone().multiplyScalar(Math.sign(v3().crossVectors(Nr, Fr).dot(Sr)) || 1),
        thumbRest: th[1] && th[2] ? th[2].clone().sub(th[1]).normalize() : Sr.clone(),
      };
    }
    const sh = P('leftUpperArm').add(P('rightUpperArm')).multiplyScalar(0.5);
    const shX = P('leftUpperArm').x;
    const armLen = this.arms.L.l1 + this.arms.L.l2;
    // face metrics from the mesh carrying the facial morphs (VRoid: "Face")
    const box = new THREE.Box3(), tmp = v3();
    const faceMeshes = this.morphMeshes.filter((m) => Object.keys(m.morphTargetDictionary).length > 4);
    for (const m of faceMeshes) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (Math.abs(tmp.x) < 0.12 && tmp.y > neck.y - 0.05) box.expandByPoint(tmp); }
    }
    const eyeL = P('leftEye'), eyeR = P('rightEye');
    const eyesY = eyeL && eyeR ? (eyeL.y + eyeR.y) / 2 : head.y + 0.07;
    const faceOk = !box.isEmpty() && box.max.y - box.min.y > 0.08;
    const chin = faceOk ? Math.max(box.min.y, neck.y) : head.y - 0.03;
    const front = faceOk ? box.max.z : head.z + 0.09;
    const halfW = faceOk ? Math.min(0.12, (box.max.x - box.min.x) / 2) : 0.08;
    // chest front: furthest-forward body vertex near the sternum
    let chestZ = -1;
    const bodyY = [sh.y - 0.2, sh.y - 0.04];
    vrmMeshes(this.vrm.scene, (m) => {
      if (faceMeshes.includes(m)) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) { tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (Math.abs(tmp.x) < 0.04 && tmp.y > bodyY[0] && tmp.y < bodyY[1]) chestZ = Math.max(chestZ, tmp.z); }
    });
    if (chestZ < 0) chestZ = sh.z + 0.12;
    this.cal = { sh, kx: 0.5 * (shX / O.shX) + 0.5 * (armLen / O.arm), ky: armLen / O.arm, chestZ, chin, eyesY, front, kyH: (eyesY - chin) / (O.eyes - O.chin), kxH: halfW / HEAD_R, head };
    this.headCentre = v3(0, chin + (HEAD_Y - O.chin) * this.cal.kyH, front - (O.front - 0.005) * this.cal.kxH);
    this.headR = HEAD_R * this.cal.kxH;
    // hair top: used to size hats
    let hairTop = this.headCentre.y + this.headR;
    vrmMeshes(this.vrm.scene, (m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (!mats.some((x) => /hair/i.test(x.name || ''))) return;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      if (b.max.y < this.headCentre.y + 0.4) hairTop = Math.max(hairTop, b.max.y);
    });
    this.hairTop = hairTop;
    this.height = head.y + 0.1;
  }

  // map a point in the built-in avatar's space onto this body
  map(p) {
    const c = this.cal;
    const body = v3(p.x * c.kx, c.sh.y + (p.y - O.shY) * c.ky, c.chestZ + (p.z - O.chest) * c.ky);
    const head = v3(p.x * c.kxH, c.chin + (p.y - O.chin) * c.kyH, c.front + (p.z - O.front) * c.kxH);
    return body.lerp(head, smooth(O.chin - 0.1, O.chin + 0.02, p.y));
  }

  // ------------------------------------------------------------ pose
  applyPose(p, dominant, sceneQ) {
    this.sceneQinv = sceneQ.clone().invert();
    this.vrm.scene.updateMatrixWorld(true);
    const dom = dominant === 'R' ? 'R' : 'L', non = dom === 'R' ? 'L' : 'R';
    this.solveArm(this.arms[dom], p.R);
    this.solveArm(this.arms[non], p.L);
    const hd = p.head || {};
    const head = this.nb('head'), neck = this.nb('neck');
    const e = new THREE.Euler((hd.nod || 0) * 0.15, (hd.shake || 0) * 0.22, -(hd.tilt || 0) * 0.12);
    head.quaternion.setFromEuler(e);
    if (neck) neck.quaternion.setFromEuler(new THREE.Euler(e.x * 0.6, e.y * 0.6, e.z * 0.6));
    this.face = p.face || {};
  }

  dir(v, s) {
    if (typeof v === 'string') v = [v];
    if (typeof v[0] === 'string') { const o = v3(); for (const n of v) o.add(NAMED[n](s)); return o.normalize(); }
    return v3(v[0] * s, v[1], v[2]).normalize();
  }

  worldQ(node) { return this.sceneQinv.clone().multiply(node.getWorldQuaternion(new THREE.Quaternion())); }

  solveArm(A, hp) {
    const s = A.sx; // built-in convention: right = −x
    const F = this.dir(hp.F, s);
    const N = this.dir(hp.N, s);
    N.addScaledVector(F, -N.dot(F));
    if (N.lengthSq() < 1e-4) N.set(0, 0, 1).addScaledVector(F, -F.z);
    N.normalize();
    const src = v3(hp.pos[0] * s, hp.pos[1], hp.pos[2]);
    const palm = this.map(src);
    // near a smaller (anime) face the hand is relatively bigger: pull it back
    // along the fingers so fingertips, not the palm, land on the anchor
    const hw = smooth(O.chin - 0.1, O.chin + 0.02, src.y) * Math.max(0, 1 - this.cal.kyH);
    const T0 = palm.addScaledVector(F, -A.palmOff - hw * 0.09);
    const upN = this.nb(A.pre + 'UpperArm');
    const Sp = upN.getWorldPosition(v3()).applyQuaternion(this.sceneQinv);
    const d = T0.clone().sub(Sp);
    const { l1, l2 } = A;
    const dist = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 0.02), l1 + l2 - 0.002);
    const dn = d.normalize();
    const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
    const pole = v3(s * 0.5, -1, -0.12); // elbow down and slightly out
    const pp = pole.addScaledVector(dn, -pole.dot(dn)).normalize();
    const u = dn.clone().multiplyScalar(Math.cos(a)).addScaledVector(pp, Math.sin(a)).normalize();
    const E = Sp.clone().addScaledVector(u, l1);
    const f = Sp.clone().addScaledVector(dn, dist).sub(E).normalize();
    const PR = A.palmRest; // rest palm normal (T-pose: down)
    // twist: forearm follows the palm most of the way, upper arm a little
    const twist = (rest, d, k) => { const base = PR.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(rest, d)); return base.multiplyScalar(1 - k).addScaledVector(N, k).normalize(); };
    const qU = frameQ(A.upRest, PR, u, twist(A.upRest, u, 0.25));
    const qL = frameQ(A.loRest, PR, f, twist(A.loRest, f, 0.7));
    const qH = frameQ(A.haRest, PR, F, N);
    const parentQ = this.worldQ(upN.parent);
    upN.quaternion.copy(parentQ.invert().multiply(qU));
    this.nb(A.pre + 'LowerArm').quaternion.copy(qU.clone().invert().multiply(qL));
    this.nb(A.pre + 'Hand').quaternion.copy(qL.clone().invert().multiply(qH));
    this.applyShape(A, hp.shape);
  }

  applyShape(A, sh) {
    const sx = A.sx;
    sh.f.forEach((c, i) => {
      const [mcp, pip] = Array.isArray(c) ? c : [c, c];
      const spread = (1.5 - i) * 0.13 * sh.spread;
      const curl = [mcp * 1.45, pip * 1.6, pip * 1.15];
      SEG.forEach((seg, j) => {
        const n = this.nb(A.pre + FINGERS[i] + seg);
        if (!n) return;
        const q = new THREE.Quaternion().setFromAxisAngle(A.curlAxis, curl[j]);
        if (j === 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(A.spreadAxis, spread));
        n.quaternion.copy(q);
      });
    });
    // thumb: opposition rolls it under the palm (about the finger axis),
    // abduction swings it away from the index, curl bends the tip joints
    const t = sh.t, up = t.up || 0;
    const tr = A.thumbRest;
    const flexAxis = v3().crossVectors(tr, A.palmRest).normalize();
    const oppAxis = v3().crossVectors(A.sideRest, A.palmRest).normalize(); // T-pose: +x
    const abdAxis = A.palmRest.clone().multiplyScalar(sx);                 // T-pose: −y·sx
    const meta = this.nb(A.pre + 'ThumbMetacarpal') || this.nb(A.pre + 'ThumbProximal');
    // 'up' (thumbs-up): thumb straight, along the finger axis, lifted off the palm
    const q = new THREE.Quaternion().setFromAxisAngle(oppAxis, t.opp * 1.05 * (1 - up) - up * 0.25)
      .multiply(new THREE.Quaternion().setFromAxisAngle(abdAxis, (t.abd * 0.75 - 0.3) * (1 - up) - up * 0.65));
    meta.quaternion.copy(q);
    const prox = this.nb(A.pre + 'ThumbProximal'), dist = this.nb(A.pre + 'ThumbDistal');
    if (prox && prox !== meta) prox.quaternion.setFromAxisAngle(flexAxis, t.curl * 0.7 + t.opp * 0.15);
    if (dist) dist.quaternion.setFromAxisAngle(flexAxis, t.curl * 0.85);
  }

  // ------------------------------------------------------------ face + frame update
  morph(name, v) {
    let hit = false;
    for (const m of this.morphMeshes) { const i = m.morphTargetDictionary[name]; if (i != null) { m.morphTargetInfluences[i] = v; hit = true; } }
    return hit;
  }
  // drive a list of morphs ('Name' or 'Name*0.4'), for avatars without VRM expressions
  fm(key, v) {
    const list = this.vrm.faceMap?.[key]; if (!list) return false;
    for (const e of list) { const [n, k] = e.split('*'); this.morph(n, v * (k ? +k : 1)); }
    return true;
  }
  update(dt, time, mouth, blink, idle) {
    const em = this.vrm.expressionManager;
    const f = this.face || {};
    if (!em && this.vrm.faceMap) {
      for (const k of ['aa', 'ih', 'ou', 'ee', 'oh']) {
        const target = Math.max(mouth?.[k] || 0, k === 'aa' ? (f.open || 0) * 0.6 : 0);
        this.mouthW[k] += (target - this.mouthW[k]) * Math.min(1, dt * 18);
        this.fm(k, this.mouthW[k]);
      }
      this.fm('blink', blink);
      if (idle) { const ch = this.nb('chest') || this.nb('spine'); ch?.quaternion.setFromEuler(new THREE.Euler(Math.sin(time * 1.6) * 0.012, 0, 0)); }
      for (const side of ['left', 'right']) { const r = this.rb(side + 'Hand'); r?.scale.setScalar(this.handScale); }
      this.vrm.update(dt);
      this.fm('brow', f.brow || 0); this.fm('frown', (f.frown || 0) * 0.9); this.fm('smile', (f.smile || 0) * 0.5);
      return;
    }
    if (em) {
      for (const k of ['aa', 'ih', 'ou', 'ee', 'oh']) {
        const target = Math.max(mouth?.[k] || 0, k === 'aa' ? (f.open || 0) * 0.6 : 0);
        this.mouthW[k] += (target - this.mouthW[k]) * Math.min(1, dt * 18);
        em.setValue(k, this.mouthW[k]);
      }
      em.setValue('blink', blink);
    }
    if (idle) {
      const ch = this.nb('chest') || this.nb('spine');
      ch?.quaternion.setFromEuler(new THREE.Euler(Math.sin(time * 1.6) * 0.012, 0, 0));
    }
    for (const side of ['left', 'right']) { const r = this.rb(side + 'Hand'); r?.scale.setScalar(this.handScale); }
    this.vrm.update(dt);
    // brows: VRoid exposes brow-only morphs; otherwise use the presets lightly
    const b = f.brow || 0, fr = f.frown || 0, sm = f.smile || 0;
    if (!this.morph('Fcl_BRW_Surprised', b) && em) em.setValue('surprised', b * 0.35);
    if (!this.morph('Fcl_BRW_Angry', fr * 0.9) && em) em.setValue('angry', fr * 0.35);
    if (!this.morph('Fcl_MTH_Fun', sm * 0.45) && em) em.setValue('relaxed', sm * 0.4);
  }

  dispose() { VRMUtils.deepDispose(this.vrm.scene); }
}

function vrmMeshes(root, fn) { root.traverse((o) => { if (o.isMesh) fn(o); }); }

const NAMED = {
  up: () => v3(0, 1, 0), down: () => v3(0, -1, 0), fwd: () => v3(0, 0, 1), back: () => v3(0, 0, -1),
  out: (s) => v3(s, 0, 0), in: (s) => v3(-s, 0, 0),
};

// ------------------------------------------------------------ customisation
// VRoid names materials by part (…_HAIR, …_SKIN, Tops_…_CLOTH, EyeIris…).
export const VRM_PARTS = [
  ['hair', 'Μαλλιά', (n) => /hair/i.test(n)],
  ['skin', 'Δέρμα', (n) => /_SKIN|body|face_00/i.test(n) && !/mouth|brow|eye/i.test(n)],
  ['eyes', 'Μάτια', (n) => /iris/i.test(n)],
  ['top', 'Μπλούζα', (n) => /tops|onepiece|shirt|jacket|tie|accessory/i.test(n)],
  ['bottom', 'Κάτω μέρος', (n) => /bottoms|skirt|pants/i.test(n)],
  ['shoes', 'Παπούτσια', (n) => /shoes|boots|socks/i.test(n)],
];

// Recolour by part. Hair/clothes/eyes get a greyscale copy of their texture
// (shading kept) multiplied by the chosen colour; skin is tinted relative to
// its own average so lips and blush survive.
export class VrmLook {
  constructor(vrm) {
    this.parts = {};
    if (vrm.realistic) { this.cache = new Map(); return; } // photo textures: no recolouring
    vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const name = (m.name || '').replace(/ \(Instance\)$/, '');
        const part = VRM_PARTS.find(([, , test]) => test(name));
        if (!part) continue;
        const list = (this.parts[part[0]] ||= []);
        if (!list.some((x) => x.m === m)) list.push({ m, map: m.map, shadeMap: m.shadeMultiplyTexture, color: m.color?.clone(), shade: m.shadeColorFactor?.clone() });
      }
    });
    this.cache = new Map();
  }
  has(part) { return !!this.parts[part]?.length; }
  avg(tex) {
    const img = tex?.image; if (!img) return new THREE.Color(1, 1, 1);
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data; let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    return n ? new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace) : new THREE.Color(1, 1, 1);
  }
  grey(tex) {
    if (!tex?.image) return tex;
    if (this.cache.has(tex)) return this.cache.get(tex);
    const img = tex.image, w = Math.min(1024, img.width), h = Math.min(1024, img.height);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    const id = g.getImageData(0, 0, w, h), d = id.data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 30) { sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; }
    const k = n ? 215 / (sum / n) : 1; // normalise so the average lands near light grey
    for (let i = 0; i < d.length; i += 4) { const y = Math.min(255, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * k); d[i] = d[i + 1] = d[i + 2] = y; }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.channel = tex.channel;
    this.cache.set(tex, t);
    return t;
  }
  set(part, hex) {
    for (const e of this.parts[part] || []) {
      const m = e.m;
      if (!hex) { // original
        m.map = e.map; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = e.shadeMap;
        e.color && m.color.copy(e.color); e.shade && m.shadeColorFactor.copy(e.shade);
      } else if (part === 'skin') {
        e.base ||= this.avg(e.map);
        const target = new THREE.Color(hex);
        const k = new THREE.Color(Math.min(1.6, target.r / Math.max(0.05, e.base.r)), Math.min(1.6, target.g / Math.max(0.05, e.base.g)), Math.min(1.6, target.b / Math.max(0.05, e.base.b)));
        m.map = e.map; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = e.shadeMap;
        m.color.copy(e.color || new THREE.Color(1, 1, 1)).multiply(k);
        if (e.shade) m.shadeColorFactor.copy(e.shade).multiply(k);
      } else {
        const col = new THREE.Color(hex);
        m.map = this.grey(e.map);
        if ('shadeMultiplyTexture' in m && e.shadeMap) m.shadeMultiplyTexture = this.grey(e.shadeMap);
        m.color.copy(col);
        if (e.shade) { const hsl = {}; col.getHSL(hsl); m.shadeColorFactor.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), hsl.l < 0.3 ? hsl.l * 0.8 : hsl.l * 0.55 + 0.25); }
        // very dark colours: drop rim/matcap glow so dark hair and clothes read as dark
        if (col.getHSL({}).l < 0.15) { if (m.rimLightingMixFactor != null) m.rimLightingMixFactor = 0; if (m.parametricRimColorFactor) m.parametricRimColorFactor.setRGB(0, 0, 0); if (m.matcapFactor) m.matcapFactor.setRGB(0, 0, 0); }
      }
      m.needsUpdate = true;
    }
  }
}

// ------------------------------------------------------------ accessories
// Small extras attached to the head bone, sized from the face metrics.
export function buildAccessories(rig, look, mats) {
  const g = new THREE.Group();
  const head = rig.rb('head');
  head.updateMatrixWorld(true);
  const inv = head.matrixWorld.clone().invert();
  const c = rig.headCentre.clone(), R = rig.headR;
  const at = (mesh, p) => { mesh.position.copy(p.clone().applyMatrix4(inv)); g.add(mesh); return mesh; };
  const M = (geo, mat) => new THREE.Mesh(geo, mat);
  const eyeY = rig.cal.eyesY, front = rig.cal.front;
  if (look.glasses && look.glasses !== 'none') {
    const rr = R * 0.27;
    for (const x of [-1, 1]) {
      const geo = look.glasses === 'round' ? new THREE.TorusGeometry(rr, rr * 0.13, 8, 28) : new THREE.TorusGeometry(rr * 1.05, rr * 0.13, 4, 4);
      const m = at(M(geo, mats.frame), v3(x * R * 0.36, eyeY, front - R * 0.05));
      if (look.glasses === 'square') m.rotation.z = Math.PI / 4;
    }
    at(M(new THREE.CapsuleGeometry(rr * 0.1, R * 0.12, 4, 6), mats.frame), v3(0, eyeY + rr * 0.15, front - R * 0.03)).rotation.z = Math.PI / 2;
    for (const x of [-1, 1]) { const arm = at(M(new THREE.CapsuleGeometry(rr * 0.09, R * 0.75, 4, 6), mats.frame), v3(x * R * 0.66, eyeY + rr * 0.1, front - R * 0.5)); arm.rotation.x = Math.PI / 2; }
  }
  // hats hug the hair volume but never balloon past ~1.4 head radii
  // the rim sits on the forehead just above the brows; the dome reaches the hair top
  const hy = eyeY + R * 0.5, hz = c.z - R * 0.12;
  const capR = Math.min(R * 1.45, Math.max(R * 1.15, (rig.hairTop - hy) * 1.06));
  if (look.hat === 'beanie') {
    const b = at(M(new THREE.SphereGeometry(capR, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.hat), v3(0, hy, hz));
    b.rotation.x = -0.32; b.scale.set(1, 1.08, 1.02);
    const band = at(M(new THREE.TorusGeometry(capR * 0.99, R * 0.1, 10, 36), mats.accent), v3(0, hy + R * 0.02, hz + R * 0.03)); band.rotation.x = Math.PI / 2 - 0.32;
    at(M(new THREE.SphereGeometry(R * 0.2, 14, 10), mats.accent), v3(0, hy + capR * 1.05, hz - capR * 0.35));
  } else if (look.hat === 'cap') {
    const k = at(M(new THREE.SphereGeometry(capR, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.47), mats.hat), v3(0, hy + R * 0.02, hz)); k.rotation.x = -0.18;
    const visor = at(M(new THREE.CylinderGeometry(capR * 0.78, capR * 0.78, R * 0.06, 28, 1, false, -Math.PI / 2, Math.PI), mats.accent), v3(0, hy + R * 0.08, hz + capR * 0.9));
    visor.rotation.set(0.5, Math.PI, 0); visor.scale.z = 0.8;
  } else if (look.hat === 'band') {
    const band = at(M(new THREE.TorusGeometry(capR * 0.93, R * 0.07, 8, 36), mats.accent), v3(0, hy + R * 0.35, hz)); band.rotation.x = Math.PI / 2 - 0.6;
  }
  if (look.earrings) for (const x of [-1, 1]) at(M(new THREE.TorusGeometry(R * 0.08, R * 0.02, 6, 14), mats.accent), v3(x * R * 0.98, c.y - R * 0.3, c.z)).rotation.y = Math.PI / 2;
  head.add(g);
  return g;
}

// ------------------------------------------------------------ smaller file
// Re-encodes the textures inside a GLB/VRM (max 1024 px, JPEG when opaque,
// thumbnail 256 px). Geometry, bones, expressions and licence stay untouched.
export async function shrinkVrm(buf, onProgress) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not GLB');
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binOff = 20 + jsonLen + 8, bin = new Uint8Array(buf, binOff, dv.getUint32(20 + jsonLen, true));
  const thumbIdx = json.extensions?.VRMC_vrm?.meta?.thumbnailImage ?? json.extensions?.VRM?.meta?.texture;
  const replaced = new Map(); // bufferView → {bytes, mime}
  const imgs = json.images || [];
  for (let i = 0; i < imgs.length; i++) {
    const im = imgs[i];
    if (im.bufferView == null) continue;
    const bv = json.bufferViews[im.bufferView];
    const bytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    if (bytes.length < 60_000) continue;
    const bmp = await createImageBitmap(new Blob([bytes], { type: im.mimeType }));
    const max = i === thumbIdx ? 256 : 1024;
    const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let opaque = true; for (let k = 3; k < d.length; k += 4) if (d[k] < 250) { opaque = false; break; }
    const isNormal = /nml|normal/i.test(im.name || '');
    const mime = opaque && !isNormal ? 'image/jpeg' : 'image/png';
    const blob = await new Promise((r) => c.toBlob(r, mime, 0.88));
    const out = new Uint8Array(await blob.arrayBuffer());
    if (out.length < bytes.length) { replaced.set(im.bufferView, out); im.mimeType = mime; }
    onProgress?.((i + 1) / imgs.length);
  }
  // rebuild the binary chunk with 4-byte alignment
  const parts = []; let off = 0;
  json.bufferViews.forEach((bv, i) => {
    const data = replaced.get(i) || bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(new Uint8Array(pad)); off += pad; }
    bv.byteOffset = off; bv.byteLength = data.length; parts.push(data); off += data.length;
  });
  const tail = (4 - (off % 4)) % 4; if (tail) { parts.push(new Uint8Array(tail)); off += tail; }
  json.buffers[0].byteLength = off;
  let js = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - (js.length % 4)) % 4;
  if (jpad) { const t = new Uint8Array(js.length + jpad).fill(0x20); t.set(js); js = t; }
  const total = 12 + 8 + js.length + 8 + off;
  const outBuf = new Uint8Array(total), ov = new DataView(outBuf.buffer);
  ov.setUint32(0, 0x46546c67, true); ov.setUint32(4, 2, true); ov.setUint32(8, total, true);
  ov.setUint32(12, js.length, true); ov.setUint32(16, 0x4e4f534a, true); outBuf.set(js, 20);
  let p = 20 + js.length; ov.setUint32(p, off, true); ov.setUint32(p + 4, 0x004e4942, true); p += 8;
  for (const part of parts) { outBuf.set(part, p); p += part.length; }
  return outBuf.buffer;
}

// ------------------------------------------------------------ storage (IndexedDB)
const DB = 'fulltable', STORE = 'files';
function db() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
export async function saveVrmFile(buf) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(buf, 'vrm'); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export async function loadVrmFile() { try { const d = await db(); return await new Promise((res) => { const r = d.transaction(STORE).objectStore(STORE).get('vrm'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch { return null; } }
export async function deleteVrmFile() { try { const d = await db(); d.transaction(STORE, 'readwrite').objectStore(STORE).delete('vrm'); } catch {} }
