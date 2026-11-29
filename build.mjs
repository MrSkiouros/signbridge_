import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/template.html', 'utf8').replace('<script>/*__APP__*/</script>', () => '<script>' + js + '</script>');
fs.mkdirSync('dist/mp', { recursive: true });
fs.writeFileSync('dist/index.html', html);
// MediaPipe Holistic runtime + models for the sign importer (Apache-2.0)
const MP = ['holistic.js', 'holistic.binarypb', 'holistic_solution_packed_assets.data', 'holistic_solution_packed_assets_loader.js',
  'holistic_solution_simd_wasm_bin.js', 'holistic_solution_simd_wasm_bin.wasm', 'holistic_solution_simd_wasm_bin.data', 'holistic_solution_wasm_bin.js', 'holistic_solution_wasm_bin.wasm',
  'pose_landmark_full.tflite', 'pose_landmark_lite.tflite'];
const src = fs.existsSync('vendor/holistic') ? 'vendor/holistic' : null;
if (src) for (const f of MP) fs.copyFileSync(`${src}/${f}`, `dist/mp/${f}`);
// neural Greek voice runtime: espeak-ng phonemizer (WASM) + ONNX Runtime Web; the model itself is optional in vendor/voice
fs.mkdirSync('dist/voice', { recursive: true });
for (const f of ['piper_phonemize.js', 'piper_phonemize.wasm', 'piper_phonemize.data']) fs.copyFileSync('vendor/piper/' + f, 'dist/voice/' + f);
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) fs.copyFileSync('node_modules/onnxruntime-web/dist/' + f, 'dist/voice/' + f);
for (const f of ['el_GR-rapunzelina-low.onnx', 'el_GR-rapunzelina-low.onnx.json']) if (fs.existsSync('vendor/voice/' + f)) fs.copyFileSync('vendor/voice/' + f, 'dist/voice/' + f);
// built-in sign dictionary (optional): pack/enl-pack.json, made in the app with «Λήψη πακέτου»
if (fs.existsSync('pack/enl-pack.json')) { fs.mkdirSync('dist/pack', { recursive: true }); fs.copyFileSync('pack/enl-pack.json', 'dist/pack/enl-pack.json'); }
// installable app (PWA): manifest, icons, service worker with a fresh cache version per build
fs.mkdirSync('dist/icons', { recursive: true });
for (const f of fs.readdirSync('src/icons')) if (f.endsWith('.png')) fs.copyFileSync('src/icons/' + f, 'dist/icons/' + f);
fs.copyFileSync('src/manifest.webmanifest', 'dist/manifest.webmanifest');
fs.writeFileSync('dist/sw.js', fs.readFileSync('src/sw.template.js', 'utf8').replace('__VERSION__', 'ft-' + Date.now().toString(36)));
console.log('built', (html.length / 1024).toFixed(0) + ' KB', src ? '+ mp' : '(no mp vendor files)');
