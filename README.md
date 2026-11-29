<p align="center"><img src="docs/logo.png" alt="SignBridge" width="420"></p>

# SignBridge

**Demo (30 s):** [docs/demo.mp4](docs/demo.mp4): speech → sign and sign → speech.

Two-way conversation between Greek speech and **Greek Sign Language (ΕΝΓ)** on a phone, for Deaf people at the family table, with friends and in everyday situations (Dinner Table Syndrome). Hackathon prototype; the interface is in Greek.

- **Speech → sign:** Greek speech is recognised, reordered into ΕΝΓ grammar (time first, negation and question words with facial grammar) and signed by a 3D avatar using motion from real Deaf signers (GSL / GSLW datasets). Captions are always shown; words without a validated sign are fingerspelled, never invented. The original signer's clip can be shown next to the avatar.
- **Sign → speech:** the camera follows the hands with MediaPipe on the device, matches the sign with dynamic time warping (DTW) against stored examples, the Deaf user confirms the Greek sentence, and a neural voice (Piper) speaks it.
- **Avatars:** Iris, John and Venture (made by the team, dark hair and clothes so the hands stand out) and two realistic Microsoft Rocketbox avatars, or your own VRM file.
- **Accessible by design, for everyone:** colour-blind-safe colours (meaning never by colour alone), screen-reader friendly (sound cues, no live text read over the conversation), light / dark / high-contrast themes, adjustable text size, nothing disappears on a timer. Checked with axe against WCAG 2.2 AA.

> SignBridge is **not an interpreter**. It is for informal, everyday conversations where no interpreter is present. For medical, legal or other important matters, use a qualified ΕΝΓ interpreter.

## Run it

The ready-to-run app is in `dist/`.

1. In `dist/`, run `start.sh` (Mac/Linux) or `start.bat` (Windows). It needs Python or Node.
2. Open `http://localhost:8000` in **Chrome** or **Edge**. Speech recognition needs a browser that supports it (not Firefox) and an internet connection.

Or deploy the `dist/` folder as-is to any static host (e.g. Netlify).

## Build from source

```
npm i
node build.mjs
```

MediaPipe Holistic files go in `vendor/holistic` (npm package `@mediapipe/holistic@0.5.1675471629`); the Piper/ONNX voice files go in `vendor/piper` (see `build.mjs`).

## Add Greek Sign Language data

The repository contains **no** sign language video. To load signs:

1. Download the GSL dataset (https://zenodo.org/records/3941811) or GSLW (https://zenodo.org/records/8047231), both CC BY 4.0, and unzip it.
   Only some GSLW parts downloaded (e.g. gslw.z01 … z07)? `python3 tools/gslw_partial.py ~/Downloads/GSLW` recovers every complete video from them; if GSLW.csv is not among them, run it again with `--online`: it fetches only the labels from Zenodo with HTTP range requests (a few hundred KB).
2. In the app: learn mode → «Νέο νόημα από βίντεο» → «Μαζική εισαγωγή από GSL / GSLW» → choose the folder → «Ξεκίνα». Everything is analysed in the browser and saved in a local database (IndexedDB).
3. To ship the signs with the app: «Λήψη πακέτου» downloads `enl-pack.zip`; unzip it into `dist/pack/` (see `dist/pack/ΔΙΑΒΑΣΕ-ΜΕ.txt`).

## Source layout (`src/`)

| File | What it does |
|---|---|
| `speech.js` | Greek speech recognition and text-to-speech |
| `signs.js` | Greek → ΕΝΓ order, sign dictionary, avatar player |
| `avatar.js`, `vrm.js` | 3D avatar (three.js / VRM): arm IK, fingers, face |
| `signreader.js` | Camera → MediaPipe → features → DTW sign recognition |
| `importer.js`, `gslw.js` | Turning dataset videos / frame folders into avatar motion |
| `clip.js` | Original signer clips (sprite sheets) and the pack zip |
| `db.js` | Local database (IndexedDB) |
| `neuralvoice.js` | Piper neural Greek voice in the browser |
| `main.js`, `template.html` | App UI |

## Limits (honest)

- Works best for a limited vocabulary of signs; it does not produce classifiers, role shift or spatial grammar.
- Recognition accuracy drops for signers and signs it hasn't seen.
- Greek speech recognition uses the browser's online service (Google in Chrome).
- Not yet evaluated with Deaf ΕΝΓ users; Deaf co-design is the next step.

## Licences and credits

See `LICENSE-NOTES.md`.
