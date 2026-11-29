import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
window.inspect = async (url) => {
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  const m = new THREE.LoadingManager();
  m.setURLModifier((u) => (/\.tga$/i.test(u) ? base + 'Textures/' + u.split(/[\\/]/).pop().replace(/\.tga$/i, '.png') : u));
  const tl = new THREE.TextureLoader(m);
  m.addHandler(/\.tga$/i, tl);
  const obj = await new FBXLoader(m).loadAsync(url);
  obj.updateMatrixWorld(true);
  const bones = []; const morphs = {}; const meshes = [];
  obj.traverse((o) => { if (o.isBone) bones.push(o.name); if (o.isMesh) { meshes.push([o.name, o.geometry.attributes.position.count, Array.isArray(o.material) ? o.material.map((x) => x.name + ':' + (x.map?.name || x.map?.image?.src?.split('/').pop() || '-')) : [o.material.name + ':' + (o.material.map?.image?.src?.split('/').pop() || '-')]]); if (o.morphTargetDictionary) morphs[o.name] = Object.keys(o.morphTargetDictionary); } });
  const pos = (n) => { const b = obj.getObjectByName(n); return b ? b.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)) : null; };
  const box = new THREE.Box3().setFromObject(obj);
  window.__obj = obj;
  return { scale: obj.scale.toArray(), box: [box.min.toArray(), box.max.toArray()], nb: bones.length, morphCount: Object.values(morphs).map((x) => x.length), meshes, anim: obj.animations.length,
    pts: Object.fromEntries(['Bip01_Head', 'Bip01_L_UpperArm', 'Bip01_L_Forearm', 'Bip01_L_Hand', 'Bip01_L_Finger2', 'Bip01_L_Finger21', 'Bip01_L_Finger1', 'Bip01_L_Finger4', 'Bip01_L_Finger0', 'Bip01_L_Finger01', 'Bip01_R_Hand', 'Bip01_Pelvis', 'Bip01_LEye'].map((n) => [n, pos(n)])) };
};
window.exportGlb = async () => {
  const obj = window.__obj;
  const glb = await new GLTFExporter().parseAsync(obj, { binary: true, maxTextureSize: 1024, onlyVisible: true });
  const b = new Uint8Array(glb); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
};
// keep only the face shapes the sign engine uses, drop morph normals, cm → m
const KEEP = ['AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U', 'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 'AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight', 'AK_21_EyeWideLeft', 'AK_22_EyeWideRight', 'AK_25_JawOpen', 'AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight', 'AK_38_MouthPucker', 'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 'AK_06_CheekPuff', 'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight'];
window.prepare = () => {
  const obj = window.__obj;
  obj.traverse((o) => {
    if (!o.isMesh || !o.morphTargetDictionary) return;
    const dict = o.morphTargetDictionary, pos = o.geometry.morphAttributes.position, nd = {}, np = [];
    for (const [k, i] of Object.entries(dict)) { const short = k.replace(/^.*\./, ''); if (KEEP.includes(short)) { nd[short] = np.length; const a = pos[i]; a.name = short; np.push(a); } }
    o.geometry.morphAttributes = { position: np };
    o.geometry.morphTargetsRelative = o.geometry.morphTargetsRelative;
    o.morphTargetDictionary = nd; o.morphTargetInfluences = np.map(() => 0);
  });
  // drop textures that never loaded (e.g. a missing specular), keep colour + opacity
  obj.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'specularMap', 'alphaMap', 'bumpMap', 'emissiveMap']) { const t = m[k]; if (t && !(t.image && (t.image.width || t.image.naturalWidth))) m[k] = null; } });
  obj.scale.setScalar(0.01);
  obj.animations = [];
  obj.updateMatrixWorld(true);
  let n = 0; obj.traverse((o) => { if (o.isMesh) n = Object.keys(o.morphTargetDictionary || {}).length; });
  return n;
};
