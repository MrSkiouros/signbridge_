// SignBridge — app wiring
import { Avatar, DEFAULT_LOOK, SHAPES } from './avatar.js';
import { Player, toTokens, framesFor, allSigns, LEXICON, LEX_OPTS, validCount, registerSign, registerPhrase, matchPhrase, PHRASES, CONVENTIONS, NOT_YET } from './signs.js';
import { parseCsv, indexFiles, GSLW_CREDIT, GSL_CREDIT } from './gslw.js';
import { signsDB, clipsDB, kv, keepData, usedMB } from './db.js';
import { playClip, makeZip } from './clip.js';
import { AudioTap, VoiceBook, loadAI, aiReady } from './voices.js';
import { importVideo, importFrames } from './importer.js';
import { getHolistic, frameFeatures, Segmenter, SignBook, glossesToGreek, STARTER_GLOSSES } from './signreader.js';
import { VRM_PARTS, shrinkVrm, saveVrmFile, loadVrmFile, deleteVrmFile } from './vrm.js';
import { Listener, Meter, NoiseMeter, VoiceChain, speak, voicesFor, speechSupported, trackInputSupported , voicePref } from './speech.js';
import { loadNeural, speakNeural, neural, phonemize, synth } from './neuralvoice.js';

{
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // ------------------------------------------------------------ settings
  const DEFAULTS = { voiceEngine: 'auto', voiceBoost: 0, view: 'both', viewChosen: false, miniAvatar: true, capScale: 1.4, nameAlert: true, nicknames: '', introName: '', introWho: '', introExtra: '', introOnStart: true, talk: { rate: 1, pitch: 1, voice: '', auto: true, phrases: [] }, theme: 'system', textSize: 18, spacing: false, motion: 'system', speed: 1, hand: 'R', skin: '#c98e6b', hair: '#2a1c16', shirt: '#2b2f3a', hairStyle: 'short', mode: 'instant', gloss: true, flash: true, vibrate: true, speakRaise: true, people: ['Μαρία', 'Νίκος', 'Ελένη'], look: { ...DEFAULT_LOOK }, autoVoice: true, avatarKind: 'vrm', vrmLook: null, validOnly: true, showClip: true };
  let S = { ...DEFAULTS };
  try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('noima.settings') || '{}') }; } catch {}
  S.look = { ...DEFAULT_LOOK, ...(S.look || {}) };
  // one-time switch: the 3D (VRM) avatar is now the default for everyone
  if (!S.vrmDefault1) { S.avatarKind = 'vrm'; S.vrmDefault1 = true; }
  let neuralCached = false; try { neuralCached = localStorage.getItem('noima.neural') === '1'; } catch {}
  // the voice model shipped with the app (voice/el_GR-rapunzelina-low.onnx): load it at start, no download
  const localVoice = fetch('voice/el_GR-rapunzelina-low.onnx', { method: 'HEAD' }).then((r) => r.ok && +(r.headers.get('content-length') || 1e9) > 1e6).catch(() => null)
    .then((ok) => { try { if (ok === null) return localStorage.getItem('noima.neuralLocal') === '1'; localStorage.setItem('noima.neuralLocal', ok ? '1' : '0'); } catch {} return !!ok; }); // offline: remember last answer
  const save = () => { try { localStorage.setItem('noima.settings', JSON.stringify(S)); } catch {} };
  const SKINS = ['#f6dcc8', '#eec19f', '#d9a27c', '#c98e6b', '#a86a45', '#8a5433', '#6b3e24', '#4a2a18'];
  const HAIRS = ['#1b1512', '#2a1c16', '#5a3a22', '#8b5a2b', '#c48a3f', '#e3c27a', '#b5b0a8', '#a33b2b', '#4b6cb7', '#7a2e4a'];
  const TOPS = ['#2b2f3a', '#1d1d24', '#203a55', '#2f4d3a', '#3d2350', '#7a2a24', '#b8562a', '#c43b6b', '#2e7d7a', '#e6e2da'];
  const ACCENTS = ['#f2c14e', '#ffffff', '#ff8a6e', '#7ee0a8', '#8ab4ff', '#d9a7ff', '#1d1d24'];
  const EYES = ['#1b1b22', '#3b2414', '#2f4d6b', '#2f5a3a', '#6b4a2a'];
  const PANTS = ['#34384a', '#1d1d24', '#3a4f6b', '#5a4a3a', '#6b6b6b'];

  // ------------------------------------------------------------ avatar
  const canvas = $('#avatar');
  const avatar = new Avatar(canvas);
  const player = new Player(avatar);
  const reducedMotion = () => S.motion === 'off' || (S.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ro = new ResizeObserver(() => avatar.resize());
  ro.observe(canvas);
  let last = performance.now();
  let loopErr = 0;
  const loop = (now) => {
    // schedule first: one bad frame must never freeze the avatar for good
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    try {
      player.update(dt);
      // captions-only with the avatar hidden: don't spend battery drawing it
      if (!(document.body.dataset.view === 'captions' && document.body.dataset.mini === 'off' && document.body.dataset.mode !== 'learn') && document.body.dataset.signing !== 'on') avatar.render(now / 1000, reducedMotion());
    } catch (err) {
      if (loopErr++ === 0) { console.error(err); const m = document.getElementById('micStatus'); if (m) { m.textContent = 'Σφάλμα avatar: ' + (err.message || err) + ' (στείλε αυτό το μήνυμα στην ομάδα)'; m.classList.add('err'); } }
      if (loopErr > 30 && avatar.rig) { avatar.clearVrm(); loopErr = 0; } // fall back to the built-in avatar
    }
  };
  requestAnimationFrame(loop);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const m = document.getElementById('micStatus'); if (m) { m.textContent = 'Η κάρτα γραφικών του κινητού σταμάτησε το avatar. Ξαναφόρτωσε τη σελίδα· αν συνεχίσει, διάλεξε «Κλασικό» avatar.'; m.classList.add('err'); } });
  // turn the avatar to see hand shapes from the side
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag == null) return; avatar.yaw = Math.max(-0.9, Math.min(0.9, avatar.yaw + (e.clientX - drag) * 0.008)); drag = e.clientX; });
  canvas.addEventListener('pointerup', () => (drag = null));
  canvas.addEventListener('dblclick', () => (avatar.yaw = 0));
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') avatar.yaw = Math.max(-0.9, avatar.yaw - 0.15);
    else if (e.key === 'ArrowRight') avatar.yaw = Math.min(0.9, avatar.yaw + 0.15);
    else if (e.key === 'Home' || e.key === '0') avatar.yaw = 0;
    else return;
    e.preventDefault();
  });

  // ------------------------------------------------------------ transcript
  const tx = $('#transcript');
  const utts = [];
  let cur = null;           // utterance being spoken
  let activeSpeaker = 0;
  let interimEl = null;
  let lastSpeechStart = 0;
  let mode = 'talk';
  const speakerName = () => (mode === 'group' ? S.people[activeSpeaker] || 'Ομιλητής' : mode === 'lecture' ? 'Διδάσκων/ουσα' : 'Συνομιλητής');

  function newUtt(me = false) {
    // keep the example sentences reachable after the first message
    const em = $('#empty');
    if (em) { $('#samplesBar').append($('#samples')); $('#samplesBar').hidden = false; em.remove(); }
    const u = { words: [], text: '', at: Date.now(), t0: Math.min(performance.now(), lastSpeechStart + 2500 > performance.now() ? lastSpeechStart : performance.now() - 900), who: me ? 'Εγώ' : speakerName(), me, el: el('p', 'utt' + (me ? ' me' : '')) };
    if (!me && mode === 'group' && voiceOn()) setTimeout(() => identify(u, false), 1400);
    u.el.append(el('span', 'who', u.who));
    tx.append(u.el);
    utts.push(u);
    if (!me && mode === 'group') showWho(u);
    if (utts.length > 10) delete utts[utts.length - 11].audio; // keep recent clips only
    if (utts.length > 60) utts.shift().el.remove();
    return u;
  }
  function scrollDown() { tx.scrollTop = tx.scrollHeight; }
  function setInterim(text) {
    if (!text) { interimEl?.remove(); interimEl = null; return; }
    if (!cur) cur = newUtt();
    if (!interimEl) { interimEl = el('span', 'interim'); cur.el.append(interimEl); }
    interimEl.textContent = ' ' + text;
    cur.el.append(interimEl);
    scrollDown();
  }

  // ------------------------------------------------------------ "Σε λένε!" (someone says your name)
  const normW = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]/gu, '');
  function nameForms() {
    const base = [S.introName, ...(S.nicknames || '').split(',')].map((x) => normW((x || '').trim())).filter((x) => x.length >= 2);
    const out = new Set(base);
    // Greek vocative/accusative forms: Νίκος → Νίκο/Νίκε, Γιάννης → Γιάννη, Θανάσης → Θανάση, Ηλίας → Ηλία
    for (const n of base) {
      if (n.endsWith('οσ')) { out.add(n.slice(0, -1)); out.add(n.slice(0, -2) + 'ε'); }
      else if (n.endsWith('ησ') || n.endsWith('ασ') || n.endsWith('εσ') || n.endsWith('ουσ')) out.add(n.slice(0, -1));
    }
    return out;
  }
  let nameUtt = null, nameT = 0, lastNameAt = 0;
  function checkName(u, words) {
    if (!S.nameAlert) return;
    const forms = nameForms();
    if (!forms.size) return;
    for (const w of words) {
      if (!forms.has(normW(w.text))) continue;
      document.getElementById('w' + w.id)?.classList.add('myname');
      if (Date.now() - lastNameAt < 5000 && nameUtt === u) return; // one alert per sentence
      lastNameAt = Date.now();
      nameAlert(u);
      return;
    }
  }
  function nameAlert(u) {
    nameUtt = u;
    const box = $('#nameAlert');
    $('#nameAlertText').textContent = `${u.who}: «${u.words.map((w) => w.text).join(' ')}…»`;
    box.hidden = false;
    $('#nameAlertSr').textContent = `Σε λένε! ${u.who} σε φωνάζει.`;
    if (S.vibrate !== false && navigator.vibrate) navigator.vibrate([220, 120, 220, 120, 420]);
    if (S.flash !== false) { const st = $('#stage'); st.classList.remove('name-flash'); void st.offsetWidth; st.classList.add('name-flash'); }
    clearTimeout(nameT);
    // stays until dismissed: nothing disappears on a timer (WCAG 2.2.1)
  }
  $('#nameAlert').addEventListener('click', () => { $('#nameAlert').hidden = true; });

  // ------------------------------------------------------------ translation
  const strip = $('#strip');
  let silenceSince = Date.now();
  function signTokens(tokens, opts = {}) {
    tokens.forEach((tok, i) => {
      const q = opts.yn && i === tokens.length - 1 ? 'yn' : null;
      player.enqueue(tok, framesFor(tok, { question: q, nmm: tok.nmm }));
      if (S.gloss) {
        const c = el('span', tok.nmm ? 'nmm-' + tok.nmm : null, tok.kind === 'spell' ? tok.letters.join('-').toUpperCase() : tok.gloss);
        if (tok.nmm) c.title = { neg: 'άρνηση: κούνημα κεφαλιού', wh: 'ερώτηση: συνοφρύωση', yn: 'ερώτηση ναι/όχι: φρύδια πάνω' }[tok.nmm];
        c.dataset.wid = tok.wid ?? '';
        tok.chip = c;
        strip.append(c);
        while (strip.children.length > 24) strip.firstChild.remove();
        strip.scrollLeft = strip.scrollWidth;
      }
    });
  }
  const isQuestion = (t) => /[;?;]\s*$/.test(t);
  const hasWh = (tokens) => tokens.some((t) => LEXICON[t.gloss]?.q);

  function onCommit(words, fromUser) {
    if (!cur) cur = newUtt();
    const ref = interimEl && interimEl.parentNode === cur.el ? interimEl : null;
    for (const w of words) {
      const s = el('span', 'w', w.text);
      s.id = 'w' + w.id;
      cur.el.insertBefore(document.createTextNode(' '), ref);
      cur.el.insertBefore(s, ref);
      cur.words.push(w);
    }
    scrollDown();
    if (!cur.me) checkName(cur, words);
    if (S.mode === 'instant' || fromUser) {
      if (S.mode === 'instant') signTokens(toTokens(words));
    }
  }
  function onFinal(text, conf) {
    if (!cur) return;
    // the engine is unsure about this sentence: show it, don't hide it
    if (conf > 0 && conf < 0.55) cur.words.forEach((w) => document.getElementById('w' + w.id)?.classList.add('unsure'));
    cur.text = text || cur.words.map((w) => w.text).join(' ');
    if (mode === 'lecture' && lec.running) lecAdd(cur);
    if (nameUtt === cur) $('#nameAlertText').textContent = `${cur.who}: «${cur.text}»`;
    if (!cur.me && mode === 'group' && voiceOn()) { const u = cur; u.t1 = performance.now(); identify(u, true); }
    const ph = S.mode === 'sentence' && matchPhrase(cur.text);
    if (ph) { playPhrase(ph, cur.text); setInterim(''); return; }
    if (S.mode === 'sentence') {
      const tokens = toTokens(cur.words, { question: isQuestion(cur.text), reorder: true });
      signTokens(tokens);
    } else if (isQuestion(cur.text)) {
      // instant mode: add a raised-brow question marker at the end of yes/no questions
      const tokens = toTokens(cur.words.slice(-1));
      if (!hasWh(toTokens(cur.words)) && tokens.length) player.enqueue(tokens[0], framesFor(tokens[0], { question: 'yn' }).slice(-1));
    }
    setInterim('');
    cur = null;
  }

  // when the avatar falls behind a fast group, captions stay live and one tap
  // jumps the avatar to the newest words
  const skipBtn = $('#skipNow');
  setInterval(() => {
    const behind = player.queue.length;
    if (mode === 'lecture' && $('#lecFollow').checked && behind > 6) player.skipToLatest(3);
    const show = player.queue.length >= 4 && mode !== 'learn';
    if (skipBtn.hidden === show) skipBtn.hidden = !show;
    if (show) skipBtn.textContent = `Πήγαινε στο τώρα (${behind} πίσω)`;
  }, 300);
  skipBtn.addEventListener('click', () => { player.skipToLatest(2); skipBtn.hidden = true; });

  // highlight what the avatar is signing right now
  let nowEls = [];
  const glossText = $('#glossText');
  // ---- the original signer's clip, next to the avatar (from the device database or the app's pack)
  const PACK_CLIPS = new Map(), CLIP_CACHE = new Map();
  let stopClip = null, clipFor = null;
  const clipIdOf = (tok) => tok.clipId || (tok.kind === 'sign' ? 'g:' + tok.gloss : null);
  async function findClip(id) {
    if (CLIP_CACHE.has(id)) return CLIP_CACHE.get(id);
    let c = null;
    try { c = await clipsDB.get(id); } catch {}
    c = c || PACK_CLIPS.get(id) || null;
    CLIP_CACHE.set(id, c);
    return c;
  }
  function hideClip() { stopClip?.(); stopClip = null; clipFor = null; $('#origClip').hidden = true; }
  async function showClip(tok) {
    const id = clipIdOf(tok);
    if (!S.showClip || !id || S.view === 'captions') return hideClip();
    if (id === clipFor) return;
    clipFor = id;
    const clip = await findClip(id);
    if (clipFor !== id) return; // a newer sign started meanwhile
    if (!clip) return hideClip();
    stopClip?.();
    stopClip = playClip($('#origCanvas'), clip, { onReady: () => { if (clipFor === id) $('#origClip').hidden = false; }, onFail: hideClip });
    $('#origCanvas').setAttribute('aria-label', 'Αρχικό βίντεο νοηματιστή για «' + (tok.gloss === 'ΦΡΑΣΗ' ? tok.word : tok.gloss) + '»');
  }
  player.onToken = (tok) => {
    showClip(tok);
    nowEls.forEach((e) => e.classList.remove('now'));
    nowEls = [];
    const w = tok.wid != null && document.getElementById('w' + tok.wid);
    if (w) { w.classList.add('now'); if (tok.kind === 'spell') w.classList.add('sp'); nowEls.push(w); }
    if (tok.chip) { tok.chip.classList.add('now'); nowEls.push(tok.chip); }
    $('#glossNow').hidden = false;
    glossText.textContent = tok.kind === 'spell' ? 'Δακτυλικό: ' + tok.word.replace(/[.,;!?·…"«»]/g, '') : tok.gloss;
  };
  const letterEl = $('#letter');
  let letterT;
  player.onLetter = (c) => { letterEl.textContent = c.toUpperCase(); letterEl.classList.add('on'); clearTimeout(letterT); letterT = setTimeout(() => letterEl.classList.remove('on'), 380); };
  player.onIdle = () => { hideClip(); nowEls.forEach((e) => e.classList.remove('now')); nowEls = []; glossText.textContent = '—'; $('#glossNow').hidden = true; };

  // ------------------------------------------------------------ microphone
  const micBtn = $('#mic');
  const micStatus = $('#micStatus');
  const meter = new Meter();
  const setStatus = (t, err = false) => { micStatus.textContent = t; micStatus.classList.toggle('err', err); };
  const ERR = {
    'not-allowed': 'Δεν επιτράπηκε η χρήση μικροφώνου. Δώσε άδεια στον browser. (Μέσα στην προεπισκόπηση του Claude το μικρόφωνο είναι κλειστό: άνοιξε το αρχείο στο Chrome.)',
    'service-not-allowed': 'Ο browser δεν επιτρέπει αναγνώριση φωνής εδώ. Άνοιξε την εφαρμογή στο Chrome ή στο Edge.',
    network: 'Η αναγνώριση φωνής χρειάζεται internet. Σε Linux, το Chromium δεν την έχει: άνοιξε την εφαρμογή στο Google Chrome ή στο Edge.',
    'audio-capture': 'Δεν βρέθηκε μικρόφωνο.',
    'language-not-supported': 'Τα ελληνικά δεν υποστηρίζονται από αυτόν τον browser.',
    unsupported: 'Αυτός ο browser (π.χ. Firefox) δεν έχει αναγνώριση φωνής. Άνοιξε την εφαρμογή στο Google Chrome ή στο Edge, ή γράψε το κείμενο.',
  };
  const listener = new Listener({
    onInterim: (t) => setInterim(t),
    onCommit: (ws) => onCommit(ws),
    onFinal: (t, c) => onFinal(t, c),
    onEvent: (ev) => { micLog.push(ev); if (micLog.length > 600) micLog.shift(); micDiag?.onEvent(ev); },
    onSpeechStart: () => {
      lastSpeechStart = performance.now();
      if (Date.now() - silenceSince > 3000) {
        if (S.flash) { const st = $('#stage'); st.classList.remove('alert'); void st.offsetWidth; st.classList.add('alert'); }
        if (S.vibrate && navigator.vibrate) navigator.vibrate(40);
      }
      silenceSince = Date.now();
    },
    onState: (s) => {
      const on = s === 'listening';
      if (s === 'listening') setStatus(mode === 'group' ? `Ακούω την παρέα… (μιλάει: ${speakerName()})` : 'Ακούω…');
      if (s === 'paused') setStatus('Παύση όσο το κινητό μιλάει για σένα.');
      if (s === 'off') { setStatus('Το μικρόφωνο είναι κλειστό.'); setMic(false); }
      if (on) setMic(true);
    },
    onError: (e) => { earcon('err'); setStatus(ERR[e] || 'Σφάλμα μικροφώνου: ' + e, true); if (e !== 'network') setMic(false); },
  });
  // short sounds + vibration so a blind user knows what happened without looking (and anyone with the sound on)
  let earCtx = null;
  function earcon(kind) {
    if (!(S.needs || []).includes('blind')) return;
    try {
      earCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = earCtx.currentTime, o = earCtx.createOscillator(), g = earCtx.createGain();
      const f = { on: [520, 780], off: [780, 520], sent: [660, 990], err: [300, 220] }[kind] || [600, 600];
      o.frequency.setValueAtTime(f[0], t); o.frequency.linearRampToValueAtTime(f[1], t + 0.16);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(earCtx.destination); o.start(t); o.stop(t + 0.25);
    } catch {}
    if (navigator.vibrate) navigator.vibrate(kind === 'err' ? [80, 60, 80] : kind === 'on' ? 60 : 30);
  }
  let micWas = false;
  function setMic(on) {
    if (on !== micWas) earcon(on ? 'on' : 'off'); micWas = on;
    micBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('#micLabel').textContent = on ? 'Σταμάτα' : 'Άκου';
    $('#mic').setAttribute('aria-label', on ? 'Σταμάτα να ακούς' : 'Ξεκίνα να ακούς');
    if (!on) { meter.stop(); micBtn.style.setProperty('--lvl', 0); }
  }
  micBtn.addEventListener('click', async () => {
    if (listener.want) { listener.stop(); chain.stop(); meter.stop(); setMic(false); setStatus('Το μικρόφωνο είναι κλειστό.'); return; }
    if (!speechSupported) return setStatus(ERR.unsupported, true);
    // Measure the room for one second BEFORE speech recognition takes the mic
    // (only once per session; never blocks for long). A raw meter running at the
    // same time can lower the mic gain that speech recognition gets, so no
    // parallel raw meter: the level ring uses the normal (auto-gain) mic.
    if (!noiseLast) { setStatus('Μετράω τον θόρυβο…'); try { showNoise(await noise.start(null, { ms: 1000 })); } catch {} }
    setStatus('Ζητάω πρόσβαση στο μικρόφωνο…');
    await startListening();
  });
  // desktop "clear voice" chain (opt-in): recognition hears the boosted, filtered track
  const chain = new VoiceChain();
  let chainTick = 0;
  async function startListening() {
    let track = null;
    if (trackInputSupported && +S.voiceBoost > 0) {
      try { track = await chain.start(+S.voiceBoost); } catch { track = null; }
    }
    listener.start(track);
    if (track) { cancelAnimationFrame(chainTick); const t = () => { if (!chain.an) return; micBtn.style.setProperty('--lvl', chain.level().toFixed(3)); chainTick = requestAnimationFrame(t); }; t(); }
    else if (mode === 'group' && voiceOn()) startTap();
    else if (!isMobile) meter.start((l) => micBtn.style.setProperty('--lvl', l.toFixed(3)));
    if (mode === 'group' && voiceOn() && track) startTap();
  }
  const micLog = [];
  let micDiag = null;

  // ------------------------------------------------------------ noise level
  const noise = new NoiseMeter();
  let noiseLast = null, noiseCls = null, noiseWarnAt = 0;
  const NOISE_TXT = { low: 'Θόρυβος: χαμηλός', mid: 'Θόρυβος: μέτριος', high: 'Θόρυβος: υψηλός' };
  function showNoise(r) {
    if (!r || !r.cls) return;
    noiseLast = r;
    const pill = $('#noisePill');
    if (r.cls !== noiseCls) {
      noiseCls = r.cls;
      pill.dataset.cls = r.cls;
      $('#noiseText').textContent = NOISE_TXT[r.cls];
      if (r.cls === 'high' && Date.now() - noiseWarnAt > 60000) {
        noiseWarnAt = Date.now();
        setStatus('Πολύς θόρυβος: φέρε το κινητό πιο κοντά σε όποιον μιλάει ή χρησιμοποιήστε ακουστικά με μικρόφωνο.', true);
      }
    }
    // speech barely above the noise: say so while it happens
    if (r.snr != null && r.snr < 10 && r.cls !== 'low' && listener.want && Date.now() - noiseWarnAt > 30000) {
      noiseWarnAt = Date.now();
      setStatus('Η φωνή δεν ξεχωρίζει από τον θόρυβο: πλησίασε το κινητό σε όποιον μιλάει.', true);
    }
  }
  function noiseTips(cls) {
    const T = {
      low: ['Ιδανικά: η αναγνώριση θα δουλέψει καλά.', 'Κράτα το κινητό στη μέση του τραπεζιού.'],
      mid: ['Βάλε το κινητό πιο κοντά σε όποιον μιλάει (κάτω από 50 εκ.).', 'Ένας-ένας μιλάμε: όταν μιλάνε δύο μαζί, χάνονται λέξεις.', 'Στο «Αμφιθέατρο» κάτσε μπροστά ή ζήτα από τον/την διδάσκοντα/ουσα να έχει το κινητό κοντά.'],
      high: ['Το κινητό στη μέση δεν αρκεί εδώ: δώσε το σε όποιον μιλάει ή κράτα το κοντά του.', 'Ακουστικά με μικρόφωνο (π.χ. Bluetooth) βοηθάνε πολύ: το μικρόφωνο είναι δίπλα στο στόμα.', 'Αν δεν βγαίνει νόημα, πάτα «Μπορείς να το επαναλάβεις;» ή ζήτα να σου το γράψουν.'],
    };
    return T[cls] || [];
  }
  function renderNoiseDlg(r) {
    $('#noiseBig').textContent = r?.cls ? NOISE_TXT[r.cls] : 'Δεν έγινε μέτρηση';
    $('#noiseNums').textContent = r?.cls ? `Θόρυβος περιβάλλοντος ≈ ${Math.round(r.floor)} dBFS${r.snr > 6 ? ` · η φωνή ξεχωρίζει κατά ≈ ${Math.round(r.snr)} dB` : ''}` : 'Χρειάζεται πρόσβαση στο μικρόφωνο.';
    const ul = $('#noiseTips'); ul.textContent = ''; noiseTips(r?.cls).forEach((t) => ul.append(el('li', null, t)));
  }
  async function measureNow() {
    $('#noiseBig').textContent = 'Μετράω… (1 δευτερόλεπτο)';
    // on phones, pause recognition while measuring so they don't fight over the mic
    const wasOn = listener.want;
    if (wasOn) listener.pause();
    const r = await noise.start(null, { ms: 1200 });
    if (wasOn) listener.resume();
    showNoise(r); renderNoiseDlg(r);
  }
  $('#noisePill').addEventListener('click', () => { renderNoiseDlg(noiseLast); $('#noiseDlg').showModal(); measureNow(); });
  $('#noiseAgain').addEventListener('click', measureNow);
  $('#noiseClose').addEventListener('click', () => $('#noiseDlg').close());
  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $('#typeIn').value.trim();
    if (!t) return;
    $('#typeIn').value = '';
    say(t);
  });
  function say(text) {
    cur = null;
    const ph = matchPhrase(text);
    if (ph) { playPhrase(ph, text); return; }
    listener.inject(text);
  }
  // a validated whole-sentence recording beats word-by-word signing
  function playPhrase(ph, text) {
    const u = cur || newUtt();
    if (!u.words.length) u.el.append(document.createTextNode(' ' + text));
    u.text = text;
    scrollDown();
    const tok = { gloss: 'ΦΡΑΣΗ', kind: 'sign', word: text, wid: null, clipId: 'p:' + ph.text };
    player.enqueue(tok, ph.entry.frames);
    $('#glossNow').hidden = false;
    glossText.textContent = 'Φράση ΕΝΓ';
    if (S.gloss) { const c = el('span', 'now', 'ΦΡΑΣΗ · ' + Math.round(ph.score * 100) + '%'); strip.append(c); }
    cur = null;
  }

  // ------------------------------------------------------------ lecture mode (Αμφιθέατρο)
  // Notes are kept only after the student starts a lecture and confirms the
  // lecturer knows; they stay on this device until exported or deleted.
  const LEC_KEY = 'noima.lecture';
  const lec = { title: '', elapsed: 0, startedAt: 0, running: false, entries: [], terms: [] };
  try { Object.assign(lec, JSON.parse(localStorage.getItem(LEC_KEY) || '{}'), { running: false, startedAt: 0 }); } catch {}
  const lecSave = () => { try { localStorage.setItem(LEC_KEY, JSON.stringify({ title: lec.title, elapsed: lecNow(), entries: lec.entries, terms: lec.terms })); } catch {} };
  const lecNow = () => lec.elapsed + (lec.running ? (Date.now() - lec.startedAt) / 1000 : 0);
  const mmss = (t) => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(x).padStart(2, '0'); };
  $('#lecTitle').value = lec.title || '';
  $('#lecTitle').addEventListener('input', (e) => { lec.title = e.target.value; lecSave(); });
  function lecRender() {
    $('#lecTimer').textContent = mmss(lecNow());
    $('#lecTimer').classList.toggle('rec', lec.running);
    $('#lecStart').textContent = lec.running ? '⏸ Παύση' : lec.entries.length ? '▶ Συνέχισε' : '▶ Ξεκίνα διάλεξη';
    $('#lecMark').disabled = $('#lecTermBtn').disabled = !lec.running && !lec.entries.length;
    const host = $('#lecTerms'); host.textContent = '';
    for (const t of lec.terms) {
      const b = el('button', 'chip', t); b.type = 'button'; b.title = 'Δακτυλικό αλφάβητο';
      b.setAttribute('aria-label', `Όρος ${t}: δείξε τον με δακτυλικό αλφάβητο`);
      b.addEventListener('click', () => { for (const tok of toTokens([{ text: t, id: null }])) player.enqueue(tok, framesFor(tok)); });
      const x = el('button', 'chip', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Αφαίρεση όρου ' + t);
      x.addEventListener('click', () => { lec.terms = lec.terms.filter((y) => y !== t); lecSave(); lecRender(); });
      host.append(b, x);
    }
  }
  setInterval(() => { if (lec.running) $('#lecTimer').textContent = mmss(lecNow()); }, 1000);
  function lecAdd(u) {
    const text = (u.text || '').trim(); if (!text) return;
    const prev = lec.entries[lec.entries.length - 1];
    lec.entries.push({ t: Math.max(prev ? prev.t + 0.5 : 0, lecNow() - (performance.now() - u.t0) / 1000), text, mark: false });
    u.lecIdx = lec.entries.length - 1;
    if (u.pendingMark) lec.entries[u.lecIdx].mark = true;
    lecSave();
  }
  function addTerm(w) {
    const t = w.replace(/[.,;!?·…"«»()]/g, '').trim();
    if (t.length < 2 || lec.terms.some((x) => normW(x) === normW(t))) return;
    lec.terms.push(t); lecSave(); lecRender();
  }
  $('#lecStart').addEventListener('click', () => {
    if (!lec.running && !$('#lecConsent').checked) {
      setStatus('Πριν ξεκινήσεις: επιβεβαίωσε ότι ο/η διδάσκων/ουσα συμφωνεί.', true);
      $('#lecConsent').focus(); $('#lecConsentL').classList.add('warn-pulse'); return;
    }
    if (lec.running) { lec.elapsed = lecNow(); lec.running = false; }
    else { lec.running = true; lec.startedAt = Date.now(); if (!listener.want && speechSupported) micBtn.click(); }
    lecSave(); lecRender();
  });
  $('#lecMark').addEventListener('click', () => {
    // marks the sentence being spoken now, or the last one
    const u = cur || [...utts].reverse().find((x) => !x.me);
    if (!u) return;
    u.el.classList.add('marked');
    if (u.lecIdx != null) lec.entries[u.lecIdx].mark = true; else u.pendingMark = true;
    lecSave();
    setStatus('Σημειώθηκε ως σημαντικό.');
  });
  $('#lecTermBtn').addEventListener('click', () => { const t = prompt('Νέος όρος του μαθήματος:'); if (t) addTerm(t); });
  tx.addEventListener('click', (e) => { if (mode === 'lecture' && e.target.classList?.contains('w')) { addTerm(e.target.textContent); e.target.classList.add('myname'); } });
  // ---- exports
  const lecDlg = $('#lecDlg');
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lecName = () => (lec.title || 'Διάλεξη').trim();
  const dateStr = () => new Date().toLocaleDateString('el-GR');
  function splitSentences(t) { return t.split(/(?<=[.;!?·])\s+/).map((x) => x.trim()).filter(Boolean); }
  function easyPoints() {
    // simple, transparent rules: marked sentences + sentences with course terms + one per ~3 minutes
    const terms = lec.terms.map(normW);
    const picked = []; let lastT = -999;
    for (const e of lec.entries) {
      const hasTerm = terms.length && e.text.split(/\s+/).some((w) => terms.includes(normW(w)));
      if (e.mark || hasTerm || e.t - lastT > 180) {
        for (const s of splitSentences(e.text)) { const words = s.split(/\s+/); picked.push({ t: e.t, mark: e.mark, text: words.length > 22 ? words.slice(0, 22).join(' ') + '…' : s }); }
        lastT = e.t;
      }
    }
    return picked.slice(0, 40);
  }
  function fmtTxt() { return `${lecName()} — ${dateStr()}\n\n` + lec.entries.map((e) => `[${mmss(e.t)}]${e.mark ? ' ★' : ''} ${e.text}`).join('\n') + (lec.terms.length ? `\n\nΌροι: ${lec.terms.join(', ')}\n` : '\n'); }
  function fmtEasy() {
    const pts = easyPoints();
    return `${lecName()} — εύκολη ανάγνωση\n${dateStr()}\n\n` +
      (pts.some((p) => p.mark) ? 'ΤΑ ΣΗΜΑΝΤΙΚΑ\n' + pts.filter((p) => p.mark).map((p) => '• ' + p.text).join('\n') + '\n\n' : '') +
      'ΤΙ ΕΙΠΑΜΕ\n' + pts.filter((p) => !p.mark).map((p) => '• ' + p.text).join('\n') +
      (lec.terms.length ? '\n\nΛΕΞΕΙΣ ΤΟΥ ΜΑΘΗΜΑΤΟΣ\n' + lec.terms.map((t) => '• ' + t).join('\n') : '') + '\n';
  }
  function fmtVtt() {
    const E = lec.entries, ts = (t) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = (t % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; };
    return 'WEBVTT\n\n' + E.map((e, i) => `${i + 1}\n${ts(e.t)} --> ${ts(E[i + 1] ? E[i + 1].t : e.t + Math.min(8, 1 + e.text.split(/\s+/).length * 0.4))}\n${e.text}\n`).join('\n');
  }
  function fmtHtml() {
    const marked = lec.entries.filter((e) => e.mark);
    return `<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(lecName())}</title>
<style>:root{--fs:20px}body{font:var(--fs)/1.6 system-ui,sans-serif;max-width:46rem;margin:auto;padding:1.2rem;background:#fff;color:#1a1a1a}
body.big{--fs:28px}body.dark{background:#000;color:#fff}body.dark a{color:#ffd54a}body.space{letter-spacing:.06em;word-spacing:.2em;line-height:2}
.tools{position:sticky;top:0;background:inherit;display:flex;flex-wrap:wrap;gap:.4rem;padding:.4rem 0;border-bottom:2px solid currentColor}
button{font:inherit;font-size:.8em;padding:.4em .8em;min-height:44px;border:2px solid currentColor;border-radius:.5em;background:transparent;color:inherit;cursor:pointer}
button[aria-pressed=true]{background:currentColor}button[aria-pressed=true] span{filter:invert(1)}
time{font-variant-numeric:tabular-nums;opacity:.7;margin-inline-end:.5em}.mark{font-weight:700}li{margin:.3em 0}</style></head><body>
<nav class="tools" aria-label="Εμφάνιση"><button aria-pressed="false" data-c="big"><span>Μεγάλα γράμματα</span></button><button aria-pressed="false" data-c="dark"><span>Υψηλή αντίθεση</span></button><button aria-pressed="false" data-c="space"><span>Αραιό κείμενο</span></button><button id="rd"><span>Διάβασέ το</span></button><button id="st"><span>■ Σταμάτα</span></button></nav>
<main><h1>${esc(lecName())}</h1><p>${dateStr()} · διάρκεια ${mmss(lecNow())} · σημειώσεις από τη ζωντανή απομαγνητοφώνηση (μπορεί να έχει λάθη)</p>
${marked.length ? `<h2>Τα σημαντικά</h2><ul>${marked.map((e) => `<li>${esc(e.text)}</li>`).join('')}</ul>` : ''}
${lec.terms.length ? `<h2>Όροι του μαθήματος</h2><ul>${lec.terms.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
<h2>Όλη η διάλεξη</h2>${lec.entries.map((e) => `<p${e.mark ? ' class="mark"' : ''}><time>${mmss(e.t)}</time>${e.mark ? '★ ' : ''}${esc(e.text)}</p>`).join('\n')}</main>
<script>document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const on=document.body.classList.toggle(b.dataset.c);b.setAttribute('aria-pressed',on)});
rd.onclick=()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(document.querySelector('main').innerText);u.lang='el-GR';speechSynthesis.speak(u)};st.onclick=()=>speechSynthesis.cancel();<\/script></body></html>`;
  }
  function download(name, text, type) { const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const slug = () => lecName().replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40) || 'dialexi';
  lecDlg.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => {
    if (!lec.entries.length) { $('#lecStatus').textContent = 'Δεν υπάρχουν ακόμα σημειώσεις.'; return; }
    const f = b.dataset.fmt;
    if (f === 'html') download(slug() + '.html', fmtHtml(), 'text/html');
    if (f === 'txt') download(slug() + '.txt', fmtTxt(), 'text/plain');
    if (f === 'easy') download(slug() + '_eykolh.txt', fmtEasy(), 'text/plain');
    if (f === 'vtt') download(slug() + '.vtt', fmtVtt(), 'text/vtt');
    $('#lecStatus').textContent = 'Το αρχείο κατέβηκε.';
  }));
  $('#lecNotes').addEventListener('click', () => {
    const m = lec.entries.filter((e) => e.mark).length;
    $('#lecStats').textContent = lec.entries.length ? `${lecName()} · ${mmss(lecNow())} · ${lec.entries.length} προτάσεις · ${m} σημαντικά · ${lec.terms.length} όροι` : 'Δεν υπάρχουν ακόμα σημειώσεις. Ξεκίνα μια διάλεξη.';
    $('#lecStatus').textContent = '';
    lecDlg.showModal();
  });
  $('#lecDlgClose').addEventListener('click', () => lecDlg.close());
  $('#lecCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(fmtTxt()); $('#lecStatus').textContent = 'Αντιγράφηκε.'; } catch { $('#lecStatus').textContent = 'Δεν επιτρέπεται αντιγραφή εδώ: κατέβασε το .txt.'; } });
  $('#lecRead').addEventListener('click', async () => {
    const pts = easyPoints().filter((p) => p.mark); const list = pts.length ? pts : easyPoints().slice(0, 8);
    const ok = await speak(list.map((p) => p.text).join(' '), { listener, rate: S.talk.rate, voice: S.talk.voice });
    if (!ok) $('#lecStatus').textContent = 'Δεν υπάρχει ελληνική φωνή σε αυτή τη συσκευή.';
  });
  $('#lecDelete').addEventListener('click', () => {
    if (!confirm('Να σβηστεί οριστικά η διάλεξη από αυτή τη συσκευή;')) return;
    Object.assign(lec, { title: '', elapsed: 0, startedAt: 0, running: false, entries: [], terms: [] });
    try { localStorage.removeItem(LEC_KEY); } catch {}
    $('#lecTitle').value = ''; lecRender(); lecDlg.close(); setStatus('Η διάλεξη σβήστηκε.');
  });
  lecRender();

  // ------------------------------------------------------------ replies (Deaf user → voice)
  const REPLIES = ['Ναι', 'Όχι', 'Ευχαριστώ!', 'Μπορείς να το επαναλάβεις;', 'Μίλα λίγο πιο αργά, σε παρακαλώ.', 'Είμαι κωφός/κωφή. Σε καταλαβαίνω με αυτή την εφαρμογή.', 'Γράψ’ το μου, σε παρακαλώ.'];
  const repliesEl = $('#replies');
  function renderReplies() {
    repliesEl.textContent = '';
    for (const r of [...REPLIES, ...(S.talk?.phrases || [])]) { const b = el('button', 'chip', r); b.type = 'button'; b.addEventListener('click', () => reply(r)); repliesEl.append(b); }
  }
  renderReplies();
  $('#replyForm').addEventListener('submit', (e) => { e.preventDefault(); const t = $('#replyIn').value.trim(); if (!t) return; $('#replyIn').value = ''; reply(t); });
  async function reply(text) {
    const u = newUtt(true);
    u.el.append(document.createTextNode(text));
    u.text = text;
    scrollDown();
    talkHist.unshift(text); talkHist.splice(8); renderTalk();
    const T = S.talk;
    const ok = await speak(text, { listener, rate: T.rate, pitch: T.pitch, voice: T.voice });
    if (!ok) { setStatus('Δεν ακούστηκε φωνή: η συσκευή δεν έχει ελληνική σύνθεση φωνής. Δείχνω το μήνυμα σε μεγάλα γράμματα.', true); showBig(text); }
    return ok;
  }

  // ------------------------------------------------------------ "speak by typing" (for people who don't speak)
  S.talk = { ...DEFAULTS.talk, ...(S.talk || {}) };
  const talkHist = []; // this session only: what you said is never stored
  const talkDlg = $('#talk'), talkIn = $('#talkIn');
  function chipRow(host, items, onPick, onDel) {
    host.textContent = '';
    for (const t of items) {
      const b = el('button', 'chip mine', t); b.type = 'button'; b.addEventListener('click', () => onPick(t)); host.append(b);
      if (onDel) { const x = el('button', 'chip', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Διαγραφή φράσης: ' + t); x.addEventListener('click', () => onDel(t)); host.append(x); }
    }
    if (!items.length) host.append(el('span', 'note', onDel ? 'Καμία ακόμα. Γράψε κάτι και πάτα «Αποθήκευσε φράση».' : 'Τίποτα ακόμα.'));
  }
  function renderTalk() {
    if (!talkDlg) return;
    chipRow($('#talkPhrases'), S.talk.phrases, (t) => reply(t), (t) => { S.talk.phrases = S.talk.phrases.filter((x) => x !== t); save(); renderTalk(); renderReplies(); });
    chipRow($('#talkHist'), talkHist, (t) => reply(t));
  }
  function fillVoices() {
    const sel = $('#talkVoice'), list = voicesFor('el');
    sel.textContent = '';
    for (const v of list) { const o = el('option', null, v.name); o.value = v.voiceURI; o.selected = v.voiceURI === S.talk.voice; sel.append(o); }
    sel.disabled = !list.length;
    $('#talkVoiceNote').textContent = list.length || neural.ready ? (neural.ready && S.voiceEngine !== 'device' ? 'Μιλάει η φυσική ελληνική φωνή (AI) της εφαρμογής.' : '') : 'Αυτή η συσκευή δεν έχει ελληνική φωνή. Πήγαινε Ρυθμίσεις → Φωνή → «Κατέβασε και δοκίμασε τη φυσική φωνή» (μία φορά, 63 MB) και η εφαρμογή θα μιλάει ελληνικά και χωρίς internet.';
  }
  if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', fillVoices);
  function openTalk() {
    fillVoices(); renderTalk();
    $('#talkRate').value = S.talk.rate; $('#talkPitch').value = S.talk.pitch; $('#talkAuto').checked = S.talk.auto;
    $('#talkRateOut').textContent = (+S.talk.rate).toFixed(1) + '×'; $('#talkPitchOut').textContent = (+S.talk.pitch).toFixed(1);
    talkDlg.showModal(); talkIn.focus();
  }
  $('#talkBtn').addEventListener('click', openTalk);
  $('#talkClose').addEventListener('click', () => talkDlg.close());
  async function talkSend() {
    const t = talkIn.value.trim(); if (!t) return;
    $('#talkStatus').textContent = 'Το λέω…';
    const ok = await reply(t);
    $('#talkStatus').textContent = ok ? 'Ειπώθηκε.' : 'Δεν υπάρχει ελληνική φωνή: το δείχνω σε μεγάλα γράμματα.';
    talkIn.value = ''; talkIn.focus();
  }
  $('#talkForm').addEventListener('submit', (e) => { e.preventDefault(); talkSend(); });
  talkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && S.talk.auto) { e.preventDefault(); talkSend(); } });
  $('#talkSave').addEventListener('click', () => {
    const t = talkIn.value.trim() || talkHist[0]; if (!t) return;
    if (!S.talk.phrases.includes(t)) { S.talk.phrases.push(t); save(); renderTalk(); renderReplies(); }
    $('#talkStatus').textContent = 'Η φράση αποθηκεύτηκε. Τη βρίσκεις και στις γρήγορες απαντήσεις.';
  });
  $('#talkBig').addEventListener('click', () => { const t = talkIn.value.trim() || talkHist[0]; if (t) showBig(t); });
  $('#talkAuto').addEventListener('change', (e) => { S.talk.auto = e.target.checked; save(); });
  $('#talkVoice').addEventListener('change', (e) => { S.talk.voice = e.target.value; save(); });
  for (const k of ['rate', 'pitch']) $('#talk' + k[0].toUpperCase() + k.slice(1)).addEventListener('input', (e) => {
    S.talk[k] = +e.target.value; save();
    $('#talk' + k[0].toUpperCase() + k.slice(1) + 'Out').textContent = (+e.target.value).toFixed(1) + (k === 'rate' ? '×' : '');
  });
  // big text: for noisy places, no Greek voice, or to show the person opposite
  const big = $('#bigtext');
  let bigReturn = null;
  function showBig(t) { bigReturn = document.activeElement; $('#bigtextP').textContent = t; if (!big.open) big.showModal(); $('#bigClose').focus(); }
  $('#bigClose').addEventListener('click', () => { big.close(); big.classList.remove('flip'); $('#bigFlip').setAttribute('aria-pressed', 'false'); bigReturn?.focus?.(); });
  $('#bigFlip').addEventListener('click', (e) => { const on = big.classList.toggle('flip'); e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  big.addEventListener('close', () => { big.classList.remove('flip'); $('#bigFlip').setAttribute('aria-pressed', 'false'); });

  // ------------------------------------------------------------ intro card ("who I am")
  const intro = $('#intro');
  let introLang = 'el', introReturn = null;
  function introText(lang) {
    const n = (S.introName || '').trim(), w = S.introWho, mute = w === 'mute';
    const el_ = {
      who: { f: 'Κωφή', m: 'Κωφός', hoh: 'βαρήκοος/η', '': 'Κωφός/Κωφή' }[w] ?? 'Κωφός/Κωφή',
      hello: mute ? (n ? `Γεια! Με λένε ${n}.` : 'Γεια!') : n ? `Γεια! Με λένε ${n}.` : 'Γεια!',
    };
    if (lang === 'en') {
      const who = { f: 'Deaf', m: 'Deaf', hoh: 'hard of hearing', '': 'Deaf' }[w] ?? 'Deaf';
      return {
        hello: (n ? `Hi! I'm ${n}. ` : 'Hi! ') + (mute ? "I can't speak, but I can hear you." : `I'm ${who}.`),
        body: mute ? 'I answer by typing, and my phone says it out loud.' : 'I use this app to talk with you. What you say becomes sign language and captions on my screen. What I type, the phone says out loud.',
        tips: mute ? ['Talk to me normally.', 'Give me a moment to type my answer.'] : ['Speak normally, towards the phone.', 'One at a time, please.', 'Give me a moment to answer.'],
        priv: mute ? 'Nothing is recorded or saved.' : "The app doesn't save a recording of our conversation. Speech-to-text runs through the browser's service (Google).",
      };
    }
    return {
      hello: el_.hello + ' ' + (mute ? 'Δεν μπορώ να μιλήσω, αλλά σε ακούω.' : `Είμαι ${el_.who}.`),
      body: mute ? 'Απαντάω γράφοντας και το κινητό το λέει δυνατά.' : 'Χρησιμοποιώ αυτή την εφαρμογή για να μιλήσουμε. Ό,τι λες γίνεται νοηματική γλώσσα και υπότιτλοι στην οθόνη μου. Ό,τι γράφω εγώ, το κινητό το λέει δυνατά.',
      tips: mute ? ['Μίλα μου κανονικά.', 'Δώσε μου λίγο χρόνο να γράψω την απάντηση.'] : ['Μίλα κανονικά, προς το κινητό.', 'Ένας-ένας, όχι όλοι μαζί.', 'Δώσε μου λίγο χρόνο να απαντήσω.'],
      priv: mute ? 'Η εφαρμογή δεν ηχογραφεί και δεν αποθηκεύει τίποτα.' : 'Η εφαρμογή δεν αποθηκεύει ηχογράφηση της συζήτησης. Η μετατροπή φωνής σε κείμενο γίνεται από την υπηρεσία του browser (Google).',
    };
  }
  function renderIntro() {
    const t = introText(introLang);
    $('#introHello').textContent = t.hello;
    $('#introBody').textContent = t.body + (S.introExtra?.trim() && introLang === 'el' ? ' ' + S.introExtra.trim() : '');
    const ul = $('#introTips'); ul.textContent = ''; t.tips.forEach((x) => ul.append(el('li', null, x)));
    $('#introPriv').textContent = t.priv;
    intro.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === introLang ? 'true' : 'false'));
    $('#introSpeak span').textContent = introLang === 'en' ? 'Say it out loud' : 'Πες το φωναχτά';
    $('#introFlip span').textContent = introLang === 'en' ? 'Turn the screen' : 'Γύρνα την οθόνη';
    $('#introGo').textContent = introLang === 'en' ? "OK, let's start" : 'Εντάξει, ξεκινάμε';
    intro.lang = introLang;
  }
  function showIntro() { introReturn = document.activeElement; renderIntro(); intro.hidden = false; $('#introGo').focus(); }
  function closeIntro() { intro.hidden = true; intro.classList.remove('flip'); $('#introFlip').setAttribute('aria-pressed', 'false'); introReturn?.focus?.(); }
  $('#introBtn').addEventListener('click', showIntro);
  intro.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { introLang = b.dataset.lang; renderIntro(); }));
  $('#introSpeak').addEventListener('click', async () => {
    const t = introText(introLang);
    const ok = await speak([t.hello, t.body, ...t.tips].join(' '), { listener, lang: introLang, rate: S.talk.rate, voice: introLang === 'el' ? S.talk.voice : '' });
    if (!ok) $('#introPriv').textContent = (introLang === 'en' ? 'No voice on this device: show them the screen. ' : 'Δεν υπάρχει φωνή στη συσκευή: δείξε τους την οθόνη. ') + t.priv;
  });
  $('#introFlip').addEventListener('click', (e) => { const on = intro.classList.toggle('flip'); e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  $('#introGo').addEventListener('click', () => {
    closeIntro();
    if (S.introWho === 'mute') openTalk();
    else if (!listener.want && speechSupported) micBtn.click();
  });
  $('#introEdit').addEventListener('click', () => { closeIntro(); fillForm(); $('#settings').showModal(); $('#introName').focus(); });
  intro.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeIntro(); });
  let introOffered = false;
  micBtn.addEventListener('click', () => {
    if (introOffered || !S.introOnStart || !listener.want || mode === 'lecture') return;
    introOffered = true; showIntro();
  });

  // ------------------------------------------------------------ modes
  const tabs = [...document.querySelectorAll('[role=tab]')];
  function setMode(m) {
    mode = m;
    document.body.dataset.mode = m;
    tabs.forEach((t) => t.setAttribute('aria-selected', t.dataset.mode === m ? 'true' : 'false'));
    $('#tab-learn').hidden = m !== 'learn';  // «Μάθε μου» lives in Settings; its tab shows only while open
    if (m !== 'learn') { player.loopTok = null; player.speed = S.speed; learnBtns.forEach((b) => b.setAttribute('aria-pressed', 'false')); }
    else player.speed = +$('#learnSpeed').value;
    try { history.replaceState(null, '', '#' + m); } catch {}
  }
  tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));
  document.querySelector('[role=tablist]').addEventListener('keydown', (e) => {
    const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!n) return;
    const vis = tabs.filter((x) => !x.hidden);
    const t = vis[(vis.indexOf(tabs[i]) + n + vis.length) % vis.length];
    t.focus(); setMode(t.dataset.mode);
  });

  // group: who is speaking
  const peopleEl = $('#people');
  function renderPeople() {
    peopleEl.textContent = '';
    S.people.forEach((p, i) => {
      const b = el('button', 'chip', p);
      b.type = 'button';
      b.setAttribute('aria-pressed', i === activeSpeaker ? 'true' : 'false');
      b.addEventListener('click', () => {
        activeSpeaker = i;
        if (cur && !cur.words.length) { cur.who = p; cur.el.querySelector('.who').textContent = p; }
        else cur = null; // next words start a new line under the new name
        renderPeople();
        if (listener.want) setStatus(`Ακούω την παρέα… (μιλάει: ${p})`);
      });
      peopleEl.append(b);
    });
  }
  $('#addPerson').addEventListener('click', () => {
    const inp = el('input');
    inp.placeholder = 'Όνομα';
    inp.setAttribute('aria-label', 'Όνομα νέου ατόμου');
    inp.style.cssText = 'min-height:44px;border-radius:999px;border:2px solid var(--line);padding:.2rem .8rem;background:var(--panel);width:9em';
    peopleEl.append(inp);
    inp.focus();
    const done = () => { const v = inp.value.trim(); if (v) { S.people.push(v.slice(0, 20)); save(); } renderPeople(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') renderPeople(); });
    inp.addEventListener('blur', done);
  });

  // "Τι είπαν;" — catch-up summary of the last 2 minutes
  let sumTokens = [];
  $('#whatSaid').addEventListener('click', () => {
    const since = Date.now() - 120000;
    const recent = utts.filter((u) => u.at >= since && !u.me && (u.text || u.words.length));
    const body = $('#sumBody');
    body.textContent = '';
    if (!recent.length) { body.append(el('p', null, 'Δεν ειπώθηκε κάτι τα τελευταία 2 λεπτά.')); sumTokens = []; }
    else {
      const byWho = new Map();
      for (const u of recent) { if (!byWho.has(u.who)) byWho.set(u.who, []); byWho.get(u.who).push(u.text || u.words.map((w) => w.text).join(' ')); }
      const list = el('ul');
      list.style.cssText = 'margin:0;padding-inline-start:1.2em;display:grid;gap:.4rem;font-size:1.15rem';
      for (const [who, lines] of byWho) { const li = el('li'); li.append(el('b', null, who + ': ')); li.append(document.createTextNode(lines.slice(-2).join(' … '))); list.append(li); }
      body.append(list);
      // key signs: unique lexicon matches, in order
      const seen = new Set();
      sumTokens = recent.flatMap((u) => toTokens(u.words)).filter((t) => t.kind !== 'spell' && !seen.has(t.gloss) && seen.add(t.gloss)).slice(0, 10);
      if (sumTokens.length) { const p = el('p', 'note', 'Βασικά νοήματα: ' + sumTokens.map((t) => t.gloss).join(' · ')); p.style.fontSize = '.95rem'; body.append(p); }
    }
    $('#summary').showModal();
  });
  $('#sumSign').addEventListener('click', () => { player.clear(); signTokens(sumTokens.map((t) => ({ ...t, wid: null }))); $('#summary').close(); });
  $('#sumClose').addEventListener('click', () => $('#summary').close());

  // "Θέλω να μιλήσω"
  const raise = $('#raise');
  $('#raiseBtn').addEventListener('click', () => {
    raise.classList.add('on');
    raise.focus();
    if (S.vibrate && navigator.vibrate) navigator.vibrate([60, 60, 60]);
    if (S.speakRaise) speak('Ένα λεπτό, θέλω να πω κάτι.', { listener });
  });
  raise.addEventListener('click', () => { raise.classList.remove('on'); $('#raiseBtn').focus(); });

  // learn mode
  const grid = $('#learnGrid');
  let learnBtns = [];
  function renderLearnGrid() {
    grid.textContent = '';
    learnBtns = allSigns().sort((a, b) => a.localeCompare(b, 'el')).map((g) => {
      const e = LEXICON[g];
      const b = el('button');
      b.type = 'button';
      b.append(el('span', null, g));
      const badge = el('span', 'badge' + (e.validated ? ' ok' : ''), e.validated ? '✓ ΕΝΓ' : 'δείγμα');
      b.append(badge);
      b.setAttribute('aria-label', g + (e.validated ? ', επικυρωμένο' : ', δείγμα') + (e.source ? ', πηγή: ' + e.source : ''));
      if (e.source) b.title = 'Πηγή: ' + e.source;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        learnBtns.forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', 'true');
        player.clear();
        const tok = { gloss: g, kind: 'sign', word: g };
        const frames = framesFor(tok);
        player.loopTok = { tok, frames: [...frames, { ...frames[frames.length - 1], t: 0.1, hold: 0.6 }] };
      });
      grid.append(b);
      return b;
    });
  }
  $('#learnStop').addEventListener('click', () => { player.clear(); learnBtns.forEach((x) => x.setAttribute('aria-pressed', 'false')); });
  $('#learnSpeed').addEventListener('input', (e) => { if (mode === 'learn') player.speed = +e.target.value; });

  // samples
  const SAMPLES = ['Γεια σου! Τι κάνεις;', 'Θέλεις φαγητό;', 'Πού είναι το σπίτι σου;'];
  SAMPLES.forEach((s) => { const b = el('button', 'chip', s); b.type = 'button'; b.addEventListener('click', () => say(s)); $('#samples').append(b); });

  // ------------------------------------------------------------ settings UI
  const form = $('#setForm');
  function swatches(host, list, key) {
    host.textContent = '';
    list.forEach((c) => {
      const b = el('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', key + ' ' + c);
      b.setAttribute('aria-pressed', S[key] === c ? 'true' : 'false');
      b.addEventListener('click', () => { S[key] = c; applySettings(); swatches(host, list, key); });
      host.append(b);
    });
  }
  function fillForm() {
    for (const [k, v] of Object.entries(S)) {
      const inputs = form.querySelectorAll(`[name="${k}"]`);
      inputs.forEach((i) => { if (i.type === 'radio') i.checked = i.value === String(v); else if (i.type === 'checkbox') i.checked = !!v; else i.value = v; });
    }
    $('#textSizeOut').textContent = S.textSize + 'px';
    $('#speedOut').textContent = (+S.speed).toFixed(1) + '×';
    $('#capScaleOut').textContent = (+S.capScale).toFixed(1) + '×';
  }
  form.addEventListener('input', (e) => {
    const i = e.target;
    if (!i.name) return;
    S[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value;
    if (i.name === 'view') S.viewChosen = true;
    applySettings();
    $('#capScaleOut').textContent = (+S.capScale).toFixed(1) + '×';
    $('#textSizeOut').textContent = S.textSize + 'px';
    $('#speedOut').textContent = (+S.speed).toFixed(1) + '×';
  });
  function applySettings() {
    const r = document.documentElement;
    voicePref.engine = S.voiceEngine || 'auto';
    if (voicePref.engine !== 'device' && !neural.ready && neuralCached) loadNeural().catch(() => {});
    localVoice.then((ok) => {
      voicePref.preferLocal = ok;
      if (ok && voicePref.engine !== 'device' && !neural.ready) loadNeural().then(() => { try { localStorage.setItem('noima.neural', '1'); } catch {} }).catch(() => {});
    });
    if (S.theme === 'system') delete r.dataset.theme; else r.dataset.theme = S.theme;
    r.style.fontSize = S.textSize + 'px';
    if (S.spacing) r.dataset.spacing = 'wide'; else delete r.dataset.spacing;
    r.dataset.motion = S.motion;
    applyView();
    applyLook();
    avatar.dominant = S.hand;
    LEX_OPTS.validOnly = S.validOnly !== false;
    if (mode !== 'learn') player.speed = S.speed;
    $('#speedPill').textContent = 'Ταχύτητα ' + (+S.speed).toFixed(1) + '×';
    strip.style.display = S.gloss ? '' : 'none';
    save();
  }
  $('#openSettings').addEventListener('click', () => { fillForm(); $('#settings').showModal(); });

  // ------------------------------------------------------------ avatar editor
  const opt = (key, label, options) => ({ key, label, options });
  const sw = (key, label, list) => ({ key, label, swatch: list });
  const tog = (key, label) => ({ key, label, toggle: true });
  const LOOK_UI = [
    ['Πρόσωπο', [sw('skin', 'Τόνος δέρματος', SKINS), sw('eyes', 'Μάτια', EYES), opt('brows', 'Φρύδια', [['thin', 'Λεπτά'], ['thick', 'Πυκνά']]),
      opt('facial', 'Γένια', [['none', 'Χωρίς'], ['stache', 'Μουστάκι'], ['beard', 'Γένια']]), tog('blush', 'Ροδαλά μάγουλα')]],
    ['Μαλλιά', [opt('hairStyle', 'Χτένισμα', [['short', 'Κοντά'], ['buzz', 'Πολύ κοντά'], ['curly', 'Σγουρά'], ['bun', 'Κότσος'], ['ponytail', 'Αλογοουρά'], ['long', 'Μακριά'], ['puffs', 'Δύο κοτσάκια'], ['none', 'Χωρίς']]), sw('hair', 'Χρώμα', HAIRS)]],
    ['Ρούχα', [opt('topStyle', 'Μπλούζα', [['sweater', 'Πουλόβερ'], ['hoodie', 'Φούτερ'], ['tee', 'Κοντομάνικο'], ['collar', 'Πουκάμισο']]), sw('top', 'Χρώμα', TOPS), sw('accent', 'Λεπτομέρειες', ACCENTS), tog('print', 'Σχέδιο στο κοντομάνικο'), sw('pants', 'Παντελόνι', PANTS)]],
    ['Αξεσουάρ', [opt('hat', 'Στο κεφάλι', [['none', 'Τίποτα'], ['beanie', 'Σκουφάκι'], ['cap', 'Τζόκεϊ'], ['band', 'Κορδέλα']]), opt('glasses', 'Γυαλιά', [['none', 'Χωρίς'], ['round', 'Στρογγυλά'], ['square', 'Τετράγωνα']]), tog('earrings', 'Σκουλαρίκια')]],
  ];
  const avEd = $('#avatarEd');
  let avTab = 0;
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // ---- VRM look (compact): presets, colours per part, accessories, hand size
  // Default = interpreter contrast: dark hair and dark plain clothes, so skin-coloured hands stand out
  const CONTRAST_COLORS = { hair: '#0f0b0a', top: '#22232b', bottom: '#1b1c22', shoes: '#1b1c22' };
  const VRM_DEFAULT = { preset: 'contrast', colors: { ...CONTRAST_COLORS }, glasses: 'none', hat: 'none', earrings: false, hatColor: '#2b2f3a', accent: '#f2c14e', hands: 1.1 };
  S.vrmLook = { ...VRM_DEFAULT, ...(S.vrmLook || {}), colors: { ...(S.vrmLook ? S.vrmLook.colors || {} : CONTRAST_COLORS) } };
  if (!S.contrastLook1) { S.vrmLook = { ...VRM_DEFAULT, hands: S.vrmLook.hands, colors: { ...CONTRAST_COLORS } }; S.contrastLook1 = true; save(); }
  const VRM_PRESETS = [
    ['contrast', 'Αντίθεση (προτείνεται)', { colors: { ...CONTRAST_COLORS } }],
    ['orig', 'Αρχικό', {}],
    ['interp', 'Διερμηνέας', { colors: { top: '#1d1d24', bottom: '#1d1d24' } }],
    ['night', 'Μαύρα μαλλιά', { colors: { hair: '#1b1512', top: '#203a55', bottom: '#34384a', eyes: '#3b2414' } }],
    ['forest', 'Καστανά', { colors: { hair: '#5a3a22', top: '#2f4d3a', bottom: '#5a4a3a', eyes: '#2f5a3a' }, glasses: 'round' }],
    ['sunny', 'Ξανθά', { colors: { hair: '#e3c27a', top: '#c43b6b', bottom: '#203a55', eyes: '#2f4d6b' }, hat: 'cap', accent: '#ffffff', hatColor: '#c43b6b' }],
  ];
  const VRM_SW = { hair: HAIRS, skin: SKINS, eyes: ['#3b2414', '#6b4a2a', '#2f4d6b', '#2f5a3a', '#7a2e4a', '#1b1b22'], top: TOPS, bottom: [...PANTS, '#203a55', '#7a2a24'], shoes: ['#1d1d24', '#e6e2da', '#5a3a22', '#7a2a24', '#203a55'] };
  const vrmUI = () => [
    ['Στυλ', 'presets'],
    ['Χρώματα', VRM_PARTS.filter(([k]) => avatar.vrmLook?.has(k)).map(([k, label]) => ({ key: k, label, vrmColor: VRM_SW[k] }))],
    ['Αξεσουάρ', [opt('hat', 'Στο κεφάλι', [['none', 'Τίποτα'], ['beanie', 'Σκουφάκι'], ['cap', 'Τζόκεϊ'], ['band', 'Κορδέλα']]), sw('hatColor', 'Χρώμα καπέλου', TOPS), opt('glasses', 'Γυαλιά', [['none', 'Χωρίς'], ['round', 'Στρογγυλά'], ['square', 'Τετράγωνα']]), tog('earrings', 'Σκουλαρίκια'), sw('accent', 'Λεπτομέρειες', ACCENTS)]],
    ['Μοντέλο', 'model'],
  ];
  const vrmMode = () => S.avatarKind === 'vrm' && !!avatar.rig;
  const curLook = () => (vrmMode() ? S.vrmLook : S.look);
  function applyLook() { if (vrmMode()) avatar.setVrmLook(S.vrmLook); else avatar.setLook(S.look); }
  function setLookKey(k, v) { const L = curLook(); L[k] = v; if (vrmMode()) L.preset = null; applyLook(); save(); renderAvatarEd(); }
  function swatchBtn(row, val, label, pressed, onPick) {
    const b = el('button', val == null ? 'orig' : null, val == null ? 'Αρχ.' : null);
    b.type = 'button';
    if (val != null) b.style.background = val;
    b.setAttribute('aria-label', label + ' ' + (val == null ? 'αρχικό χρώμα' : val));
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', onPick);
    row.append(b);
  }
  function renderAvatarEd() {
    const tabs = $('#avTabs'), body = $('#avBody');
    tabs.textContent = ''; body.textContent = '';
    $('#avKind').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === S.avatarKind ? 'true' : 'false'));
    $('#vrmBox').hidden = !(S.avatarKind === 'vrm' && S.vrmSource === 'own' && !avatar.rig);
    const pick = $('#vrmPick'); pick.hidden = S.avatarKind !== 'vrm'; pick.textContent = '';
    if (S.avatarKind === 'vrm') {
      pick.append(el('span', 'lbl', 'Μοντέλο:'));
      for (const [id, label] of [...BUILTINS.map((b) => [b.id, b.name]), ['own', 'Δικό μου αρχείο']]) {
        const b = el('button', 'chip', label); b.type = 'button'; b.setAttribute('aria-pressed', S.vrmSource === id ? 'true' : 'false');
        b.addEventListener('click', () => (id === 'own' ? (S.vrmSource === 'own' ? null : $('#vrmFile').click()) : pickVrm(id)));
        pick.append(b);
      }
    }
    const UI = vrmMode() ? vrmUI() : S.avatarKind === 'vrm' ? [] : LOOK_UI;
    $('#avRandom').hidden = $('#avReset').hidden = !UI.length;
    if (avTab >= UI.length) avTab = 0;
    UI.forEach(([name], i) => {
      const b = el('button', null, name);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === avTab ? 'true' : 'false');
      b.addEventListener('click', () => { avTab = i; renderAvatarEd(); tabs.children[i].focus(); });
      tabs.append(b);
    });
    if (!UI.length) { $('#avWarn').hidden = true; return; }
    const L = curLook();
    const items = UI[avTab][1];
    if (items === 'presets') {
      body.append(el('p', 'note', 'Έτοιμοι συνδυασμοί. Η «Αντίθεση» έχει σκούρα μαλλιά και σκούρα μονόχρωμα ρούχα, όπως φοράνε οι διερμηνείς, για να ξεχωρίζουν τα χέρια.'));
      const row = el('div', 'optrow'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Στυλ');
      for (const [id, label, pr] of VRM_PRESETS) {
        const b = el('button', 'chip', label); b.type = 'button'; b.setAttribute('aria-pressed', L.preset === id ? 'true' : 'false');
        b.addEventListener('click', () => { S.vrmLook = { ...VRM_DEFAULT, hands: L.hands, ...pr, colors: { ...(pr.colors || {}) }, preset: id }; applyLook(); save(); renderAvatarEd(); });
        row.append(b);
      }
      body.append(row);
    } else if (items === 'model') {
      const lic = avatar.vrmLicence || {};
      const info = el('p', 'note');
      info.textContent = `«${lic.name}» από ${lic.authors}. Χρήση: ${lic.onlyAuthor ? 'μόνο ο δημιουργός' : 'ελεύθερη ως avatar'} · τροποποιήσεις: ${lic.modOk ? 'επιτρέπονται' : 'όχι'} · αναδιανομή: ${lic.redistOk ? 'επιτρέπεται' : 'όχι'}.`;
      body.append(info);
      if (!lic.modOk || !lic.redistOk) body.append(el('p', 'warn', 'Η άδεια του μοντέλου είναι περιοριστική. Αν το έφτιαξε η ομάδα σας, κάντε ξανά εξαγωγή από το VRoid με άδεια για τροποποιήσεις και αναδιανομή.'));
      const wrap = el('div'); wrap.style.cssText = 'display:grid;gap:.35rem;margin:.6rem 0';
      const lab = el('label', 'lbl', 'Μέγεθος χεριών'); const r = el('input'); r.type = 'range'; r.min = 0.9; r.max = 1.35; r.step = 0.05; r.value = L.hands; r.id = 'vrmHands';
      lab.htmlFor = 'vrmHands'; const out = el('output', 'note', (+L.hands).toFixed(2) + '×');
      r.addEventListener('input', () => { L.hands = +r.value; out.textContent = (+r.value).toFixed(2) + '×'; applyLook(); save(); });
      wrap.append(lab, r, out, el('span', 'note', 'Μεγαλύτερα χέρια διαβάζονται πιο εύκολα σε μικρή οθόνη.'));
      body.append(wrap);
      const row = el('div', 'row');
      const dl = el('button', 'btn', 'Κατέβασε μικρότερο αρχείο'); dl.type = 'button'; dl.disabled = !lastVrm;
      dl.addEventListener('click', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([lastVrm.small || lastVrm.buf])); a.download = (lic.name || 'avatar') + '.vrm'; a.click(); });
      const other = el('button', 'btn', 'Άλλο αρχείο'); other.type = 'button'; other.addEventListener('click', () => $('#vrmFile').click());
      const rm = el('button', 'btn', 'Αφαίρεση'); rm.type = 'button';
      rm.addEventListener('click', async () => { avatar.clearVrm(); await deleteVrmFile(); lastVrm = null; S.vrmSource = 'iris'; await startVrm(); applyLook(); updateCredits(); save(); renderAvatarEd(); });
      rm.textContent = 'Σβήσε το δικό μου αρχείο'; rm.hidden = S.vrmSource !== 'own';
      row.append(dl, other, rm); body.append(row);
      if (lastVrm) body.append(el('p', 'note', `Μέγεθος: ${(lastVrm.buf.byteLength / 1e6).toFixed(1)} MB${lastVrm.small ? ' → ' + (lastVrm.small.byteLength / 1e6).toFixed(1) + ' MB μετά τη συμπίεση (υφές έως 1024 px, ίδια γεωμετρία και εκφράσεις)' : ''}.`));
    } else for (const it of items) {
      const wrap = el('div');
      wrap.style.cssText = 'display:grid;gap:.35rem;margin-bottom:.7rem';
      if (it.toggle) {
        const l = el('label', 'sw'); const c = el('input'); c.type = 'checkbox'; c.checked = !!L[it.key];
        c.addEventListener('change', () => setLookKey(it.key, c.checked)); l.append(c, document.createTextNode(it.label)); wrap.append(l);
      } else if (it.vrmColor) {
        wrap.append(el('span', 'lbl', it.label));
        const row = el('div', 'swatches'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', it.label);
        const curC = L.colors[it.key] ?? null;
        const pickC = (v) => { L.colors[it.key] = v; L.preset = null; applyLook(); save(); renderAvatarEd(); };
        swatchBtn(row, null, it.label, curC == null, () => pickC(null));
        for (const c of it.vrmColor) swatchBtn(row, c, it.label, curC === c, () => pickC(c));
        const ci = el('input'); ci.type = 'color'; ci.value = curC || '#888888'; ci.setAttribute('aria-label', it.label + ': δικό μου χρώμα');
        ci.addEventListener('change', () => pickC(ci.value));
        row.append(ci);
        wrap.append(row);
      } else {
        wrap.append(el('span', 'lbl', it.label));
        const row = el('div', it.swatch ? 'swatches' : 'optrow');
        row.setAttribute('role', 'group'); row.setAttribute('aria-label', it.label);
        (it.swatch || it.options).forEach((o) => {
          const [val, txt] = it.swatch ? [o, o] : o;
          const b = el('button', it.swatch ? null : 'chip', it.swatch ? null : txt);
          b.type = 'button';
          if (it.swatch) { b.style.background = val; b.setAttribute('aria-label', it.label + ' ' + val); }
          b.setAttribute('aria-pressed', L[it.key] === val ? 'true' : 'false');
          b.addEventListener('click', () => setLookKey(it.key, val));
          row.append(b);
        });
        wrap.append(row);
      }
      body.append(wrap);
    }
    // hands are seen against the top: warn when they blend in
    const skin = vrmMode() ? S.vrmLook.colors.skin : S.look.skin, top = vrmMode() ? S.vrmLook.colors.top : S.look.top;
    $('#avWarn').hidden = !(skin && top) || ratio(skin, top) >= 1.8;
  }
  const openAv = () => { renderAvatarEd(); avEd.show(); $('#avTabs button')?.focus(); };
  $('#openAvatar').addEventListener('click', () => (avEd.open ? avEd.close() : openAv()));
  $('#settingsAvatar').addEventListener('click', () => { $('#settings').close(); openAv(); });
  $('#avClose').addEventListener('click', () => avEd.close());
  avEd.addEventListener('keydown', (e) => { if (e.key === 'Escape') { avEd.close(); $('#openAvatar').focus(); } });
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  $('#avRandom').addEventListener('click', () => {
    if (vrmMode()) {
      const L = S.vrmLook; L.preset = null;
      for (const [k] of VRM_PARTS) if (avatar.vrmLook.has(k)) L.colors[k] = k === 'skin' || Math.random() < 0.2 ? null : pick(VRM_SW[k]);
      L.glasses = Math.random() < 0.7 ? 'none' : pick(['round', 'square']); L.hat = Math.random() < 0.7 ? 'none' : pick(['beanie', 'cap', 'band']);
      applyLook(); save(); renderAvatarEd(); return;
    }
    for (const [, items] of LOOK_UI) for (const it of items) S.look[it.key] = it.toggle ? Math.random() < 0.3 : pick(it.swatch || it.options.map((o) => o[0]));
    if (Math.random() < 0.7) S.look.hat = 'none';
    if (Math.random() < 0.6) S.look.glasses = 'none';
    S.look.facial = Math.random() < 0.7 ? 'none' : S.look.facial;
    avatar.setLook(S.look); save(); renderAvatarEd();
  });
  $('#avReset').addEventListener('click', () => {
    if (vrmMode()) S.vrmLook = { ...VRM_DEFAULT, colors: {} }; else S.look = { ...DEFAULT_LOOK };
    applyLook(); save(); renderAvatarEd();
  });

  // ---- VRM loading
  let lastVrm = null; // { buf, small }
  function updateCredits() {
    const lic = avatar.rig ? avatar.vrmLicence : null;
    $('#crAvatar').hidden = !lic;
    if (lic) $('#crAvatarText').textContent = `Μοντέλο «${lic.name}» από ${lic.authors} (${/Rocketbox/.test(lic.authors) ? "GLB, άδεια MIT" : "VRM"}).`;
  }
  async function useVrmBuffer(buf, { fresh, realistic, name, author } = {}) {
    const st = $('#vrmStatus');
    st.textContent = 'Φόρτωση μοντέλου…';
    try {
      avatar.vrmLicence = await avatar.useVrm(buf, { realistic, name, author });
      lastVrm = { buf };
      S.avatarKind = 'vrm';
      applyLook(); updateCredits(); save();
      st.textContent = '';
      if (fresh) {
        // keep a smaller copy on the device: faster next start, less storage
        const prog = $('#vrmProg'); prog.hidden = false;
        try { const small = await shrinkVrm(buf, (x) => (prog.value = x)); lastVrm.small = small; await saveVrmFile(small); }
        catch { await saveVrmFile(buf).catch(() => {}); }
        prog.hidden = true;
      }
      renderAvatarEd();
      return true;
    } catch (e) {
      st.textContent = 'Δεν φορτώθηκε: ' + (e.message || e) + ' Δοκίμασε άλλο αρχείο .vrm.';
      return false;
    }
  }
  $('#avKind').addEventListener('click', async (e) => {
    const k = e.target.closest('button')?.dataset.kind; if (!k) return;
    S.avatarKind = k;
    if (k === 'toon') { avatar.clearVrm(); updateCredits(); }
    else if (!avatar.rig) await startVrm();
    applyLook(); save(); renderAvatarEd();
  });
  $('#vrmLoad').addEventListener('click', () => $('#vrmFile').click());
  $('#vrmFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (avEd.open) renderAvatarEd();
    S.vrmLooks[S.vrmSource] = S.vrmLook; S.vrmSource = 'own';
    await useVrmBuffer(await f.arrayBuffer(), { fresh: true });
  });
  // built-in VRM avatars shipped with the app (avatars/…); each keeps its own look
  // Iris/John are the team's own models and are not in the public repository: offer only what is present
  const ALL_BUILTINS = [
    { id: 'iris', name: 'Iris', file: 'avatars/iris.vrm' },
    { id: 'john', name: 'John', file: 'avatars/john.vrm' },
    { id: 'venture', name: 'Venture', file: 'avatars/venture.vrm' },
    { id: 'rb_f', name: 'Ελένη (ρεαλιστική)', file: 'avatars/rocketbox_f.glb', realistic: true },
    { id: 'rb_m', name: 'Νίκος (ρεαλιστικός)', file: 'avatars/rocketbox_m.glb', realistic: true },
  ];
  let BUILTINS = ALL_BUILTINS;
  const hasFile = async (f) => { try { if (await caches.match(f)) return true; } catch {} try { return (await fetch(f, { method: 'HEAD' })).ok; } catch { return false; } };
  const builtinsReady = Promise.all(ALL_BUILTINS.map((b) => hasFile(b.file))).then((ok) => {
    const have = ALL_BUILTINS.filter((b, i) => ok[i]);
    if (have.length) BUILTINS = have;
    if (S.vrmSource !== 'own' && !BUILTINS.some((b) => b.id === S.vrmSource)) S.vrmSource = BUILTINS[0].id;
  });
  S.vrmLooks = S.vrmLooks || {};
  if (!S.vrmSource) S.vrmSource = 'iris';
  async function fetchBuiltin(id) {
    const b = BUILTINS.find((x) => x.id === id) || BUILTINS[0];
    try { const r = await fetch(b.file); if (!r.ok) throw 0; return await r.arrayBuffer(); } catch { return null; }
  }
  let vrmLoading = null;
  async function startVrm() {
    await builtinsReady;
    const src = S.vrmSource;
    if (src === 'own') { const own = await loadVrmFile(); if (own) { await useVrmBuffer(own); return; } }
    const meta = BUILTINS.find((x) => x.id === src) || BUILTINS[0];
    const b = await fetchBuiltin(meta.id);
    if (b) await useVrmBuffer(b, meta.realistic ? { realistic: true, name: meta.name, author: 'Microsoft Rocketbox (MIT)' } : {});
    else { S.avatarKind = 'toon'; save(); }
  }
  async function pickVrm(src) {
    if (vrmLoading) return;
    S.vrmLooks[S.vrmSource] = S.vrmLook;          // remember this model's look
    S.vrmSource = src;
    S.vrmLook = { ...VRM_DEFAULT, ...(S.vrmLooks[src] || {}), colors: { ...(S.vrmLooks[src]?.colors || {}) } };
    S.avatarKind = 'vrm'; save();
    $('#vrmStatus').textContent = 'Φόρτωση μοντέλου…';
    vrmLoading = startVrm(); await vrmLoading; vrmLoading = null;
    applyLook(); renderAvatarEd();
  }
  if (S.avatarKind === 'vrm') startVrm();

  // ------------------------------------------------------------ voices (speaker recognition)
  const book = new VoiceBook();
  const tap = new AudioTap();
  const enrolAudio = new Map();
  function voiceOn() { return S.autoVoice && book.size > 0; }
  async function startTap() {
    const ok = await tap.start();
    if (!ok) { setStatus('Η αναγνώριση ομιλητή χρειάζεται πρόσβαση στο μικρόφωνο.', true); return false; }
    const tick = () => { if (!tap.stream) return; micBtn.style.setProperty('--lvl', listener.want ? tap.level.toFixed(3) : 0); requestAnimationFrame(tick); };
    tick();
    return true;
  }
  async function identify(u, final) {
    if (!tap.stream || !u.el.isConnected) return;
    const to = final ? u.t1 || performance.now() : performance.now();
    const audio = tap.slice(u.t0 - 300, to);
    if (u.fixed) return; // the user already corrected this one
    let r = null;
    try { r = await book.identify(audio); } catch {}
    if (!r) return;
    if (final) u.audio = audio;
    u.who = r.name || 'Άγνωστη φωνή';
    showWho(u, r.name ? `φωνή ${Math.round(r.score * 100)}% · ${r.engine === 'AI' ? 'AI' : 'γρήγορο'}` : r.why === 'tie' ? 'αβέβαιο: πάτα για διόρθωση' : 'δεν αναγνωρίστηκε: πάτα για διόρθωση');
    if (r.name) { const i = S.people.indexOf(r.name); if (i >= 0 && i !== activeSpeaker) { activeSpeaker = i; renderPeople(); } }
  }
  // the speaker label is a button: tap → pick the right person; the app
  // learns from it (that person's voice fingerprint is nudged toward this clip)
  function showWho(u, detail) {
    const w = u.el.querySelector('.who');
    w.textContent = '';
    const b = el('button', 'who-btn', u.who);
    b.type = 'button';
    b.setAttribute('aria-label', `Ομιλητής: ${u.who}. Πάτα για διόρθωση`);
    b.addEventListener('click', () => pickWho(u, w));
    w.append(b);
    if (detail) w.append(el('span', 'det', detail));
  }
  function pickWho(u, w) {
    w.textContent = '';
    const sel = el('select', 'who-pick');
    sel.setAttribute('aria-label', 'Ποιος το είπε;');
    for (const n of [...S.people, 'Άγνωστη φωνή']) { const o = el('option', null, n); o.value = n; o.selected = n === u.who; sel.append(o); }
    const done = async () => {
      const n = sel.value;
      u.who = n; u.fixed = true;
      let learnt = false;
      if (n !== 'Άγνωστη φωνή' && book.people.has(n)) {
        const audio = u.audio || (tap.stream ? tap.slice(u.t0 - 300, u.t1 || performance.now()) : null);
        if (audio) learnt = await book.adapt(n, audio).catch(() => false);
      }
      showWho(u, learnt ? 'διορθώθηκε · η φωνή ενημερώθηκε' : 'διορθώθηκε');
      const i = S.people.indexOf(n); if (i >= 0) { activeSpeaker = i; renderPeople(); }
    };
    sel.addEventListener('change', done);
    sel.addEventListener('blur', () => { if (!u.fixed) showWho(u); });
    w.append(sel);
    sel.focus();
  }
  const vStatus = $('#vStatus');
  function renderVoices() {
    const list = $('#vList');
    list.textContent = '';
    S.people.forEach((p) => {
      const row = el('div', 'vrow');
      row.append(el('b', null, p));
      row.append(el('span', 'note', book.people.has(p) ? '✓ φωνή καταγράφηκε' : 'χωρίς δείγμα'));
      const b = el('button', 'btn', book.people.has(p) ? 'Ξανά' : 'Ηχογράφηση 8″');
      b.type = 'button';
      b.addEventListener('click', () => recordVoice(p, b));
      row.append(b);
      list.append(row);
    });
    $('#vAuto').checked = !!S.autoVoice;
  }
  async function recordVoice(name, btn) {
    if (!(await startTap())) { vStatus.textContent = 'Δεν υπάρχει πρόσβαση στο μικρόφωνο.'; return; }
    const wasListening = listener.want;
    listener.pause();
    btn.disabled = true;
    // 8 s of varied speech: enough sounds for a stable fingerprint
    const PROMPT = '«Σήμερα το πρωί ήπια καφέ με τους φίλους μου στην πλατεία. Μιλήσαμε για το Σάββατο, για το σινεμά και για τις εξετάσεις.»';
    for (let s = 8; s > 0; s--) { vStatus.textContent = `${name}: διάβασε δυνατά, με τη φυσική σου φωνή: ${PROMPT} … ${s}`; await new Promise((r) => setTimeout(r, 1000)); }
    const audio = tap.slice(performance.now() - 8000, performance.now());
    try {
      await book.enrol(name, audio);
      enrolAudio.set(name, audio);
      vStatus.textContent = `Η φωνή του/της ${name} καταγράφηκε.`;
      if (!S.autoVoice) { S.autoVoice = true; save(); }
    } catch (e) { vStatus.textContent = e.message; }
    btn.disabled = false;
    if (wasListening) listener.resume(); else if (!listener.want) tap.stop();
    renderVoices();
  }
  $('#openVoices').addEventListener('click', () => { renderVoices(); $('#voices').showModal(); });
  $('#vClose').addEventListener('click', () => $('#voices').close());
  $('#vAuto').addEventListener('change', (e) => { S.autoVoice = e.target.checked; save(); });
  $('#vLoad').addEventListener('click', async (e) => {
    const btn = e.currentTarget, prog = $('#vProg'), st = $('#vAiState');
    btn.disabled = true; prog.hidden = false; st.textContent = 'Κατέβασμα…';
    const files = new Map();
    try {
      await loadAI((p) => {
        if (p.status === 'progress' && p.total) { files.set(p.file, [p.loaded, p.total]); let a = 0, b = 0; for (const [l, tt] of files.values()) { a += l; b += tt; } prog.value = a / b; }
      });
      st.textContent = 'Έτοιμο: χρησιμοποιείται το μοντέλο AI';
      for (const [n, a] of enrolAudio) await book.enrol(n, a); // re-fingerprint with AI
    } catch (err) {
      st.textContent = 'Δεν φορτώθηκε (χρειάζεται internet, και μέσα στην προεπισκόπηση του Claude μπλοκάρεται). Συνεχίζει το γρήγορο αποτύπωμα.';
      btn.disabled = false;
    }
    prog.hidden = true;
  });

  // ------------------------------------------------------------ custom / validated signs
  const LEGACY_KEY = 'noima.signs'; // old localStorage key (shared by mistake with the camera signs)
  let custom = [];
  const validEntry = (x) => x && typeof x.gloss === 'string' && x.entry && Array.isArray(x.entry.frames) && x.entry.frames.every((f) => f && f.R && Array.isArray(f.R.pos));
  // builtin = signs that ship with the app (pack/enl-pack.json): used, but not copied into this browser's storage
  function loadCustom(list, { builtin = false } = {}) {
    let n = 0;
    for (const x of list.filter((y) => y && y.phrase && y.entry && Array.isArray(y.entry.frames))) {
      const entry = { frames: x.entry.frames, validated: !!x.entry.validated, source: String(x.entry.source || '').slice(0, 300) };
      if (registerPhrase(String(x.phrase).slice(0, 300), entry)) { n++; if (!builtin) custom = custom.filter((c) => c.phrase !== x.phrase).concat([{ phrase: String(x.phrase), entry }]); }
    }
    for (const x of list.filter(validEntry)) {
      const entry = { frames: x.entry.frames, words: (x.entry.words || []).map(String).slice(0, 40), validated: !!x.entry.validated, source: String(x.entry.source || '').slice(0, 300), custom: !builtin, builtin };
      const g = registerSign(String(x.gloss).slice(0, 40), entry);
      n++;
      if (!builtin) custom = custom.filter((c) => c.gloss !== g).concat([{ gloss: g, entry }]);
    }
    return n;
  }
  // ---- storage: the local database (IndexedDB); localStorage only if the browser has no IndexedDB
  const idOf = (c) => (c.gloss ? 'g:' + c.gloss : 'p:' + c.phrase);
  let saved = new Map(), useLS = false;
  const legacyList = () => { try { const j = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); return Array.isArray(j) ? j : null; } catch { return null; } };
  const customReady = (async () => {
    try {
      const recs = await signsDB.all();
      loadCustom(recs.map((r) => (r.gloss ? { gloss: r.gloss, entry: r.entry } : { phrase: r.phrase, entry: r.entry })));
      saved = new Map(custom.map((c) => [idOf(c), c.entry]));
      if (!(await kv.get('mig.custom'))) { const old = legacyList(); if (old) { loadCustom(old); await saveCustom(); } await kv.set('mig.custom', 1); }
      keepData();
    } catch { useLS = true; const old = legacyList(); if (old) loadCustom(old); }
    renderLearnGrid(); updateLibPill(); updateDbInfo();
  })();
  // the dictionary that ships with the app: pack/enl-pack.json next to index.html (made with «Λήψη πακέτου»)
  fetch('pack/enl-pack.json').then((r) => (r.ok ? r.json() : null)).then((list) => {
    if (!Array.isArray(list)) return;
    const mine = new Set(custom.map((c) => c.gloss || c.phrase)); // this user's own recordings win (and override it again if they load later)
    const n = loadCustom(list.filter((x) => x && !mine.has(x.gloss ? String(x.gloss).toUpperCase().trim() : x.phrase)), { builtin: true });
    for (const x of list) if (x?.clip?.src && /^clips\/[\w.-]+\.jpg$/.test(x.clip.src)) PACK_CLIPS.set(x.gloss ? 'g:' + String(x.gloss).toUpperCase().trim() : 'p:' + x.phrase, { ...x.clip, src: 'pack/' + x.clip.src });
    window.noima && (window.noima.pack = n);
    renderLearnGrid(); updateLibPill();
  }).catch(() => {});
  // writes only what changed since the last save (new, changed or deleted signs)
  async function saveCustom() {
    if (useLS) { try { localStorage.setItem(LEGACY_KEY, JSON.stringify(custom)); } catch { iStatus.textContent = 'Δεν χωράει στη μνήμη του browser: κάνε «Λήψη πακέτου» για να μη χαθούν.'; } return; }
    const now = new Map(custom.map((c) => [idOf(c), c]));
    const put = [...now].filter(([id, c]) => saved.get(id) !== c.entry).map(([id, c]) => ({ id, ...c }));
    const del = [...saved.keys()].filter((id) => !now.has(id));
    try { await signsDB.write(put, del); for (const [id, c] of now) saved.set(id, c.entry); for (const id of del) saved.delete(id); if (del.length) { clipsDB.del(del).catch(() => {}); for (const id of del) CLIP_CACHE.delete(id); } updateDbInfo(); }
    catch (err) { iStatus.textContent = 'Δεν αποθηκεύτηκε στη βάση της συσκευής (' + (err?.message || err) + '). Κάνε «Λήψη πακέτου» για να μη χαθούν.'; }
  }
  function saveClip(id, clip) {
    if (!clip || useLS) return;
    CLIP_CACHE.delete(id);
    clipsDB.put(id, clip).catch(() => {});
  }
  async function updateDbInfo() {
    const e = $('#dbInfo'); if (!e) return;
    const mb = await usedMB();
    e.textContent = useLS ? 'Αποθήκευση: μνήμη browser (περιορισμένη).' : `Βάση στη συσκευή: ${custom.length} νοήματα/φράσεις${mb != null ? ` · ${mb < 1 ? '<1' : Math.round(mb)} MB` : ''}. Δεν ανεβαίνει πουθενά.`;
  }
  const iStatus = $('#iStatus');
  let pending = null;
  $('#openImport').addEventListener('click', () => { pending = null; $('#iSave').disabled = $('#iPreview').disabled = true; iStatus.textContent = ''; $('#importer').showModal(); });
  $('#iClose').addEventListener('click', () => $('#importer').close());
  $('#iForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = $('#iFile').files[0];
    if (!file) return;
    const prog = $('#iProg');
    prog.hidden = false; prog.value = 0; $('#iGo').disabled = true;
    iStatus.classList.remove('err');
    iStatus.textContent = 'Φόρτωση μοντέλου MediaPipe και ανάλυση…';
    try {
      const frames = await importVideo(file, { mirror: $('#iMirror').checked, leftHanded: $('#iLeft').checked, onProgress: (p) => (prog.value = p) });
      pending = frames;
      iStatus.textContent = `Έτοιμο: ${frames.length} καρέ κίνησης. Πάτα «Δες το» και μετά «Αποθήκευση».`;
      $('#iSave').disabled = $('#iPreview').disabled = false;
      preview();
    } catch (err) {
      iStatus.textContent = 'Δεν έγινε η ανάλυση: ' + (err.message || err) + ' (Η εφαρμογή πρέπει να τρέχει από server με τον φάκελο mp/ δίπλα, π.χ. npx serve.)';
      iStatus.classList.add('err');
    }
    prog.hidden = true; $('#iGo').disabled = false;
  });
  function preview() { if (!pending) return; player.clear(); player.loopTok = { tok: { gloss: $('#iGloss').value.toUpperCase(), kind: 'sign', word: '' }, frames: [...pending, { ...pending[pending.length - 1], t: 0.1, hold: 0.6 }] }; }
  $('#iPreview').addEventListener('click', preview);
  $('#iSave').addEventListener('click', () => {
    const gloss = $('#iGloss').value.trim();
    if (!gloss || !pending) { iStatus.textContent = 'Γράψε τη λέξη (gloss) πρώτα.'; return; }
    const entry = { frames: pending, words: $('#iWords').value.split(',').map((w) => w.trim()).filter(Boolean), validated: $('#iValid').checked, source: $('#iSource').value.trim(), custom: true };
    const g = registerSign(gloss, entry);
    custom = custom.filter((c) => c.gloss !== g).concat([{ gloss: g, entry }]);
    saveCustom();
    saveClip('g:' + g, pending.clip);
    renderLearnGrid(); updateLibPill();
  updateLibPill();
    player.loopTok = null;
    iStatus.textContent = `Αποθηκεύτηκε το «${g}». Από τώρα χρησιμοποιείται στη μετάφραση.`;
  });
  $('#iCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(custom)); iStatus.textContent = `Αντιγράφηκαν ${custom.length} νοήματα.`; }
    catch { iStatus.textContent = 'Η αντιγραφή δεν επιτράπηκε από τον browser.'; }
  });
  $('#iDownload').addEventListener('click', async () => {
    if (!custom.length) { iStatus.textContent = 'Δεν υπάρχουν ακόμα εισαγμένα νοήματα.'; return; }
    iStatus.textContent = 'Ετοιμάζεται το πακέτο…';
    const files = [], list = [];
    for (const c of custom) {
      const clip = await clipsDB.get(c.gloss ? 'g:' + c.gloss : 'p:' + c.phrase).catch(() => null);
      if (clip?.sheet) { const src = `clips/${files.length + 1}.jpg`; files.push({ name: src, data: clip.sheet }); list.push({ ...c, clip: { src, n: clip.n, cols: clip.cols, w: clip.w, h: clip.h, fps: clip.fps } }); }
      else list.push(c);
    }
    if (!files.length) {
      download('enl-pack.json', JSON.stringify(list), 'application/json');
      iStatus.textContent = `Κατέβηκε το enl-pack.json με ${list.length} νοήματα/φράσεις. Βάλ' το στον φάκελο pack/ δίπλα στο index.html.`;
      return;
    }
    const zip = await makeZip([{ name: 'enl-pack.json', data: JSON.stringify(list) }, ...files]);
    const a = el('a'); a.href = URL.createObjectURL(zip); a.download = 'enl-pack.zip'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    iStatus.textContent = `Κατέβηκε το enl-pack.zip: ${list.length} νοήματα/φράσεις και ${files.length} αρχικά βίντεο. Αποσυμπίεσέ το μέσα στον φάκελο pack/ δίπλα στο index.html.`;
  });
  $('#iJson').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const before = custom.length; loadCustom(JSON.parse(await f.text())); saveCustom(); renderLearnGrid(); updateLibPill(); iStatus.textContent = `Εισήχθησαν ${custom.length - before >= 0 ? custom.length - before : 0} νέα νοήματα.`; }
    catch { iStatus.textContent = 'Το αρχείο δεν είναι έγκυρο λεξικό.'; }
  });

  // ------------------------------------------------------------ GSLW batch import
  let gRows = null, gFind = null, gStop = false;
  const gStatus = $('#gStatus');
  $('#gFolder').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    $('#gGo').disabled = true;
    // annotation files: GSLW.csv, or the train/dev/test lists of GSL (csv or txt)
    const notes = files.filter((f) => /\.(csv|txt|tsv)$/i.test(f.name) && f.size < 30e6 && !/readme|licen/i.test(f.name));
    const videos = files.filter((f) => /\.(mp4|mov|avi|mkv|webm|m4v)$/i.test(f.name)).length;
    const images = files.filter((f) => /\.(jpe?g|png|bmp|webp)$/i.test(f.name)).length;
    const parts = files.filter((f) => /\.(z\d\d|zip|7z|rar)$/i.test(f.name)).length;
    // say exactly what is missing (GSLW is a 23 GB archive split into 22 parts)
    if (!files.length) { gStatus.textContent = 'Ο φάκελος είναι άδειος.'; return; }
    if (!notes.length) {
      gStatus.textContent = parts && !videos && !images
        ? `Ο φάκελος έχει ${parts} συμπιεσμένα κομμάτια (.z01, .zip…), όχι βίντεο. Πρώτα αποσυμπίεσέ τα: το GSLW θέλει και τα 22 κομμάτια (gslw.z01 έως gslw.z21 και gslw.zip, 23 GB) στον ίδιο φάκελο. Άνοιξε το gslw.zip με 7-Zip ή WinRAR και μετά διάλεξε εδώ τον φάκελο που θα βγει.`
        : videos || images
          ? `Βρέθηκαν ${videos || images} ${videos ? 'βίντεο' : 'εικόνες'}, αλλά όχι το αρχείο με τις λέξεις (GSLW.csv). Χωρίς αυτό δεν ξέρουμε ποιο νόημα δείχνει κάθε βίντεο. Συνήθως λείπει όταν δεν αποσυμπιέστηκαν όλα τα κομμάτια του GSLW (χρειάζονται και τα 22, 23 GB).`
          : 'Δεν βρέθηκαν ούτε βίντεο ούτε το αρχείο με τις λέξεις (GSLW.csv). Διάλεξε τον φάκελο που βγήκε από την αποσυμπίεση.';
      return;
    }
    try {
      gRows = [];
      for (const f of notes) { try { gRows.push(...parseCsv(await f.text())); } catch {} }
      gFind = indexFiles(files);
      const found = gRows.filter((r) => gFind(r.path)).length;
      const asFrames = gRows.filter((r) => Array.isArray(gFind(r.path))).length;
      let msg = `Βρέθηκαν ${gRows.length} γραμμές σε ${notes.length} αρχεία, ${found} με βίντεο στον φάκελο${asFrames ? ` (${asFrames} ως φάκελοι με καρέ)` : ''}.`;
      if (!gRows.length) msg = 'Το αρχείο με τις λέξεις βρέθηκε, αλλά δεν διαβάζεται (άγνωστη μορφή). Γράψε μας τις 2 πρώτες γραμμές του.';
      else if (!found && !videos && !images) msg += ' Δεν υπάρχουν βίντεο στον φάκελο: μάλλον δεν αποσυμπιέστηκαν όλα τα κομμάτια του GSLW (χρειάζονται και τα 22, 23 GB).';
      else if (!found) msg += ` Υπάρχουν ${videos || images} αρχεία βίντεο/εικόνων, αλλά τα ονόματά τους δεν ταιριάζουν με το αρχείο λέξεων. Διάλεξε τον πάνω φάκελο, αυτόν που έχει και το GSLW.csv.`;
      else if (found < gRows.length) msg += ' Τα υπόλοιπα βίντεο λείπουν (μάλλον μερική αποσυμπίεση), αλλά μπορείς να ξεκινήσεις με όσα βρέθηκαν: πάτα «Ξεκίνα».';
      else msg += ' Πάτα «Ξεκίνα».';
      gStatus.textContent = msg;
      $('#gGo').disabled = found === 0;
    } catch (err) { gStatus.textContent = err.message; }
  });
  $('#gGo').addEventListener('click', async () => {
    const max = Math.max(1, Math.min(2000, +$('#gMax').value || 40));
    const flt = $('#gFilter').value.trim().toLowerCase();
    const todo = gRows.filter((r) => gFind(r.path) && (!flt || r.glosses.join(' ').toLowerCase().includes(flt) || r.sentence.toLowerCase().includes(flt))).slice(0, max);
    const prog = $('#gProg');
    gStop = false; prog.hidden = false; $('#gGo').disabled = true; $('#gStop').disabled = false;
    let signs = 0, phrases = 0, failed = 0, dup = 0;
    const why = new Map(); let firstBad = '';
    for (let i = 0; i < todo.length && !gStop; i++) {
      const r = todo[i];
      gStatus.textContent = `${i + 1}/${todo.length}: ${r.glosses.join(' ') || r.sentence || r.path}`;
      try {
        const src = gFind(r.path);
        const frames = await (Array.isArray(src) ? importFrames : importVideo)(src, { onProgress: (p) => (prog.value = (i + p) / todo.length) });
        const entry = { frames, validated: true, source: Array.isArray(src) ? GSL_CREDIT : GSLW_CREDIT, custom: true };
        if (r.glosses.length === 1) {
          const words = r.sentence ? [r.sentence] : [];
          const g = registerSign(r.glosses[0], { ...entry, words });
          custom = custom.filter((c) => c.gloss !== g).concat([{ gloss: g, entry: { ...entry, words } }]);
          saveClip('g:' + g, frames.clip);
          signs++;
        } else if (r.sentence && registerPhrase(r.sentence, entry)) {
          custom = custom.filter((c) => c.phrase !== r.sentence).concat([{ phrase: r.sentence, entry }]);
          saveClip('p:' + r.sentence, frames.clip);
          phrases++;
        } else dup++;
        saveCustom();
      } catch (err) {
        failed++;
        const m = String(err?.message || err || 'άγνωστο σφάλμα');
        why.set(m, (why.get(m) || 0) + 1); firstBad ||= r.path;
        console.warn('import failed', r.path, err);
      }
    }
    prog.hidden = true; $('#gGo').disabled = false; $('#gStop').disabled = true;
    renderLearnGrid(); updateLibPill();
    // say WHY videos failed (codec, no person found, …) instead of only how many
    const reasons = [...why].sort((a, b) => b[1] - a[1]).map(([m, n]) => `«${m}» (${n})`).join(' · ');
    const codecHint = [...why.keys()].some((m) => /διαβάζεται|decode|format|supported/i.test(m))
      ? ' Ο browser δεν μπορεί να διαβάσει αυτή τη μορφή βίντεο (συνήθως HEVC/H.265 από κινητό). Μετάτρεψέ τα σε H.264 με το tools/gslw_convert.sh και ξαναδοκίμασε.' : '';
    gStatus.textContent = `Τέλος: ${signs} νοήματα και ${phrases} φράσεις από το dataset${dup ? `, ${dup} ήδη υπήρχαν` : ''}${failed ? `, ${failed} απέτυχαν. Αιτία: ${reasons}. Πρώτο: ${firstBad}.${codecHint}` : '.'} Τα βίντεο του GSLW είναι κυρίως ολόκληρες προτάσεις, γι' αυτό γίνονται «φράσεις»: παίζουν όταν ειπωθεί σχεδόν η ίδια πρόταση.`;
  });
  $('#gStop').addEventListener('click', () => (gStop = true));
  function updateLibPill() {
    const v = Object.values(LEXICON).filter((e) => e.validated).length;
    const full = v || PHRASES.length ? `${v} επικυρωμένα νοήματα και ${PHRASES.length} φράσεις ΕΝΓ· τα υπόλοιπα είναι δείγματα` : 'Πρωτότυπο: τα νοήματα είναι δείγματα, όχι επικυρωμένη ΕΝΓ';
    $('#libPill').textContent = v ? `✓ ${v} νοήματα ΕΝΓ` : 'ⓘ Πρωτότυπο';
    $('#libPill').title = full; $('#libPill').setAttribute('aria-label', full + '. Πάτα για πηγές.');
  }

  // ------------------------------------------------------------ credits
  const openCredits = () => { if ($('#settings').open) $('#settings').close(); $('#credits').showModal(); };
  $('#openCredits').addEventListener('click', openCredits);
  $('#openCredits2').addEventListener('click', openCredits);
  $('#crClose').addEventListener('click', () => $('#credits').close());
  // neural Greek voice: download once, then test
  $('#neuralTry').addEventListener('click', async () => {
    const st = $('#neuralStatus'), btn = $('#neuralTry');
    btn.disabled = true; st.textContent = 'Φορτώνει τη φωνή…';
    try {
      await loadNeural((got, total) => { st.textContent = total ? `Κατεβαίνει η φωνή: ${Math.round(got / total * 100)}% (${(got / 1048576).toFixed(0)} από ${(total / 1048576).toFixed(0)} MB)` : `Κατεβαίνει η φωνή: ${(got / 1048576).toFixed(0)} MB`; });
      try { localStorage.setItem('noima.neural', '1'); } catch {}
      st.textContent = 'Έτοιμη. Ακούς δοκιμή…';
      const ok = await speakNeural('Γεια σου! Είμαι η φωνή της εφαρμογής. Ό,τι γράφεις ή κάνεις με νοήματα, το λέω εγώ.', { listener });
      st.textContent = ok ? '✓ Η φυσική φωνή είναι έτοιμη και δουλεύει χωρίς internet.' : 'Δεν έπαιξε ο ήχος: ' + neural.error;
      if (ok && S.voiceEngine === 'auto') { S.voiceEngine = 'neural'; save(); fillForm(); applySettings(); }
    } catch (e) { st.textContent = 'Δεν κατέβηκε η φωνή: ' + (e.message || e) + ' Δοκίμασε με internet ή βάλε το αρχείο στον φάκελο voice/ της εφαρμογής.'; }
    btn.disabled = false;
  });
  $('#libPill').addEventListener('click', openCredits);
  // keyboard shortcuts (screen-reader and switch users, Bluetooth keyboards): Alt+M mic, Alt+R reply
  document.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.code;
    if (k === 'KeyM') { e.preventDefault(); $('#mic').click(); }
    else if (k === 'KeyR') { e.preventDefault(); $('#replyToggle').click(); }
  });
  $('#goLearn').addEventListener('click', () => { $('#settings').close(); $('#tab-learn').click(); });
  // straight to the dataset import (GSL / GSLW), already expanded
  $('#goGsl').addEventListener('click', () => {
    $('#settings').close(); $('#tab-learn').click(); $('#openImport').click();
    const d = $('#bulkGsl'); d.open = true; d.scrollIntoView({ block: 'start' }); d.querySelector('summary').focus();
  });
  // reply tools stay one tap away (less on screen until the Deaf user wants to answer)
  const setReply = (open) => { $('#replyPanel').hidden = !open; $('#replyToggle').setAttribute('aria-expanded', String(open)); $('#replyToggle').classList.toggle('primary', !open); $('.dock').classList.toggle('is-open', open); S.replyOpen = open; save(); };
  $('#replyToggle').addEventListener('click', () => { const open = $('#replyPanel').hidden; setReply(open); if (open) { $('#replyIn').focus({ preventScroll: true }); $('#replyPanel').scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } });
  setReply(!!S.replyOpen);
  for (const c of CONVENTIONS) {
    const li = el('li');
    li.append(el('b', null, (c.status === 'enl' ? '✓ ' : '~ ') + c.rule), document.createElement('br'), el('span', null, c.source));
    $('#crGrammar').append(li);
  }
  $('#crGrammar').append(el('li', null, NOT_YET));

  // ------------------------------------------------------------ start
  applySettings();
  renderPeople();
  renderLearnGrid();
  const h = location.hash.slice(1);
  setMode(['talk', 'group', 'learn'].includes(h) ? h : 'talk'); // the lecture mode (Αμφιθέατρο) was removed from the app
  if (!speechSupported) setStatus('Αυτός ο browser (π.χ. Firefox) δεν έχει αναγνώριση φωνής. Γράψε το κείμενο ή άνοιξε την εφαρμογή στο Google Chrome ή στο Edge.', true);
  // ---- view: captions first, signs, or both
  function applyView() {
    const b = document.body;
    b.dataset.view = S.view; b.dataset.mini = S.miniAvatar ? 'on' : 'off';
    document.documentElement.style.setProperty('--cap', S.capScale || 1.4);
    document.querySelectorAll('.view-bar [data-view]').forEach((x) => x.setAttribute('aria-checked', x.dataset.view === S.view ? 'true' : 'false'));
    $('#miniToggle').setAttribute('aria-pressed', S.miniAvatar ? 'true' : 'false');
    $('#miniToggle').textContent = S.miniAvatar ? 'Μικρό avatar: ναι' : 'Μικρό avatar: όχι';
    const dock = document.querySelector('.dock'); if (dock) document.documentElement.style.setProperty('--dockH', dock.offsetHeight + 'px');
    requestAnimationFrame(() => avatar.resize());
  }

  // ------------------------------------------------------------ needs (combinable, one app for everyone)
  // Each need adjusts a few settings when switched on (and only those it changed are undone when off),
  // plus CSS adaptations through data-need-* on <html>. Conflicts are resolved so both people are served:
  // Deaf + calm → the name alert stays, but as a steady highlight + vibration instead of flashing.
  const NEEDS = [
    { id: 'deaf', ico: '', name: 'Κωφός ή βαρήκοος', what: 'Νοήματα και υπότιτλοι, δόνηση στις ειδοποιήσεις', set: { vibrate: true, flash: true, nameAlert: true } },
    { id: 'colour', ico: '', name: 'Δυσχρωματοψία', what: 'Ασφαλή χρώματα, ποτέ μόνο χρώμα για πληροφορία', set: {} },
    { id: 'calm', ico: '', name: 'ΔΕΠΥ, αυτισμός, δυσλεξία', what: 'Ήρεμη οθόνη, χωρίς κίνηση και αναβοσβήσματα, εύκολο διάβασμα', set: { motion: 'off', spacing: true } },
    { id: 'blind', ico: '', name: 'Τυφλός (αναγνώστης οθόνης)', what: 'Ήχοι και δόνηση για κάθε ενέργεια, το κινητό διαβάζει φωναχτά τον Κωφό', set: {} },
    { id: 'vision', ico: '', name: 'Χαμηλή όραση', what: 'Μεγάλα γράμματα, υψηλή αντίθεση', set: { theme: 'contrast', textSize: 24, capScale: 1.8 } },
    { id: 'motor', ico: '', name: 'Δυσκολία στις κινήσεις', what: 'Μεγάλα κουμπιά, χωρίς χρονικά όρια', set: {} },
  ];
  // Accessibility is built in, not a menu: colour-blind-safe colours and screen-reader-friendly
  // behaviour (sounds for the microphone, no live text read over the conversation) are always on.
  S.needs = ['colour', 'blind'];
  S.needSaved = S.needSaved || {};
  const hasNeed = (id) => S.needs.includes(id);
  function applyNeeds() {
    const r = document.documentElement;
    for (const n of NEEDS) { if (hasNeed(n.id)) r.setAttribute('data-need-' + n.id, ''); else r.removeAttribute('data-need-' + n.id); }
    document.querySelectorAll('.needs button').forEach((b) => b.setAttribute('aria-pressed', String(hasNeed(b.dataset.need))));
    // blind: the person hears the other side directly and hears the Deaf person through the phone's voice,
    // so the screen reader must not echo the live transcript (it would talk over everyone); the avatar is decoration for them
    const blind = hasNeed('blind');
    $('#transcript').setAttribute('aria-live', blind ? 'off' : 'polite');
    $('#avatar').setAttribute('aria-hidden', blind ? 'true' : 'false');
    $('#avatar').tabIndex = blind ? -1 : 0;
    $('#glossNow').setAttribute('aria-live', blind ? 'off' : 'polite');
  }
  function toggleNeed(id) {
    const n = NEEDS.find((x) => x.id === id);
    if (hasNeed(id)) {
      S.needs = S.needs.filter((x) => x !== id);
      // undo only what this need changed and nobody changed since
      for (const [k, v] of Object.entries(S.needSaved[id] || {})) if (JSON.stringify(S[k]) === JSON.stringify(n.set[k])) S[k] = v;
      delete S.needSaved[id];
    } else {
      S.needs = [...S.needs, id];
      S.needSaved[id] = {};
      for (const [k, v] of Object.entries(n.set)) { S.needSaved[id][k] = S[k]; S[k] = v; }
    }
    applyNeeds(); applySettings(); if ($('#settings').open) fillForm();
  }
  document.querySelectorAll('.needs').forEach((box) => {
    for (const n of NEEDS) {
      const b = el('button'); b.type = 'button'; b.dataset.need = n.id;
      b.append(el('span', 'ni', n.ico), el('b', null, n.name), el('span', 'tick'), el('small', null, n.what));
      b.querySelector('.ni').setAttribute('aria-hidden', 'true'); b.querySelector('.tick').setAttribute('aria-hidden', 'true');
      b.addEventListener('click', () => toggleNeed(n.id));
      box.append(b);
    }
  });
  applyNeeds();

  function setView(v) { S.view = v; S.viewChosen = true; save(); applyView(); }
  document.querySelectorAll('.view-bar [data-view]').forEach((x) => x.addEventListener('click', () => setView(x.dataset.view)));
  $('#miniToggle').addEventListener('click', () => { S.miniAvatar = !S.miniAvatar; save(); applyView(); });
  $('#viewDlg').querySelectorAll('[data-view]').forEach((x) => x.addEventListener('click', () => { setView(x.dataset.view); $('#viewDlg').close(); }));
  window.addEventListener('resize', () => { const d = document.querySelector('.dock'); if (d) document.documentElement.style.setProperty('--dockH', d.offsetHeight + 'px'); });
  applyView();
  if (!S.viewChosen) setTimeout(() => { if (!document.querySelector('dialog[open]')) $('#viewDlg').showModal(); }, 600);

  // ---- sign → speech (camera)
  const SIGN_KEY = 'noima.signs';
  const signBook = new SignBook();
  let bookLS = false;
  const legacyBook = () => { try { const j = JSON.parse(localStorage.getItem(SIGN_KEY) || 'null'); return j && !Array.isArray(j) ? j : null; } catch { return null; } };
  (async () => {
    try {
      let j = await kv.get('signbook');
      if (!(await kv.get('mig.book'))) { const old = legacyBook(); if (old && !j) { j = old; await kv.set('signbook', j); } await kv.set('mig.book', 1); }
      if (j) signBook.load(j);
    } catch { bookLS = true; try { const old = legacyBook(); if (old) signBook.load(old); } catch {} }
    vocab = [...new Set([...vocab, ...signBook.glosses()])];
    renderSignGrid();
  })();
  const saveSigns = () => {
    if (bookLS) { try { localStorage.setItem(SIGN_KEY, JSON.stringify(signBook.toJSON())); } catch {} return; }
    kv.set('signbook', signBook.toJSON()).catch(() => camState('Δεν αποθηκεύτηκε στη βάση της συσκευής.'));
  };
  let vocab = [...new Set([...STARTER_GLOSSES, ...signBook.glosses()])];
  const signDlg = $('#signDlg'), cam = $('#camVideo'), ov = $('#camOverlay'), og = ov.getContext('2d');
  let camStream = null, camRun = false, teaching = null, chips = [], autoT = 0, lastResult = null;
  const camState = (t, rec) => { const e = $('#camState'); e.textContent = t; e.classList.toggle('rec', !!rec); };
  const segm = new Segmenter({
    onState: (st) => { if (teaching?.armed) camState(st === 'rec' ? '● Καταγράφω το «' + teaching.gloss + '»…' : 'Κάνε το νόημα «' + teaching.gloss + '»', st === 'rec'); else camState(st === 'rec' ? '● Βλέπω νόημα…' : st === 'held' ? 'Επόμενο νόημα…' : 'Περιμένω νόημα', st === 'rec'); },
    onSign: (seq) => onSignSeq(seq),
  });
  function onSignSeq(seq) {
    if (teaching?.armed) {
      const gl = teaching.gloss;
      signBook.add(gl, seq); saveSigns(); teaching.armed = false;
      const n = signBook.count(gl);
      camState(`✓ Αποθηκεύτηκε (${n}/3)`); renderSignGrid();
      if (n < 3 && camRun) setTimeout(() => { if (teaching?.gloss === gl) teachArm(gl); }, 900); else teaching = null;
      return;
    }
    if (teaching) return;
    const r = signBook.classify(seq);
    if (!r) { camState('Δεν έχει διδαχτεί κανένα νόημα ακόμα'); return; }
    chips.push(r.gloss ? { g: r.gloss } : { g: null, best: r.best });
    renderChips();
    clearTimeout(autoT);
    if ($('#signAuto').checked && r.gloss) autoT = setTimeout(() => $('#signSpeak').click(), 2000);
  }
  function renderChips() {
    const host = $('#signChips'); host.textContent = '';
    chips.forEach((c, i) => {
      const b = el('button', 'chip' + (c.g ? '' : ' unk'), c.g ? c.g + ' ✕' : '? δεν το κατάλαβα ✕');
      b.type = 'button'; b.setAttribute('aria-label', (c.g ? c.g : 'άγνωστο νόημα') + ': αφαίρεση');
      b.addEventListener('click', () => { chips.splice(i, 1); renderChips(); });
      host.append(b);
    });
    if (!chips.length) host.append(el('span', 'note', 'Ακόμα τίποτα.'));
    $('#signText').value = glossesToGreek(chips.filter((c) => c.g).map((c) => c.g));
  }
  function drawOverlay(r) {
    const w = (ov.width = cam.videoWidth || 640), h = (ov.height = cam.videoHeight || 480);
    og.clearRect(0, 0, w, h);
    for (const [hand, col] of [[r.rightHandLandmarks, '#f2c14e'], [r.leftHandLandmarks, '#7fd1c7']]) {
      if (!hand) continue; og.fillStyle = col;
      for (const p of hand) { og.beginPath(); og.arc(p.x * w, p.y * h, 4, 0, 7); og.fill(); }
    }
    const P = r.poseLandmarks; if (P) { og.strokeStyle = 'rgba(255,255,255,.7)'; og.lineWidth = 3; og.beginPath(); for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16]]) { if (!P[a] || !P[b]) continue; og.moveTo(P[a].x * w, P[a].y * h); og.lineTo(P[b].x * w, P[b].y * h); } og.stroke(); }
  }
  // one entry point for every frame (camera, or a test feeding results)
  function feedResult(r, t = performance.now(), aspect = (cam.videoWidth || 4) / (cam.videoHeight || 3)) {
    lastResult = r;
    segm.push(frameFeatures(r, aspect), t);
  }
  async function camStartFn() {
    if (camRun) return camStop();
    camState('Φορτώνω το μοντέλο… (την πρώτη φορά λίγα δευτερόλεπτα)');
    let holistic;
    try {
      [camStream, holistic] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }), getHolistic()]);
    } catch (e) { camState('Δεν άνοιξε η κάμερα: ' + (e.message || e)); return; }
    cam.srcObject = camStream; await cam.play().catch(() => {});
    holistic.onResults((r) => { if (!camRun) return; drawOverlay(r); feedResult(r); });
    camRun = true; document.body.dataset.signing = 'on';
    $('#camStart').textContent = '■ Κλείσε κάμερα';
    camState(signBook.items.length ? 'Περιμένω νόημα' : 'Πρώτα δίδαξε μερικά νοήματα («Δίδαξε νοήματα»)');
    (async () => { while (camRun) { try { if (cam.readyState >= 2) await holistic.send({ image: cam }); } catch {} await new Promise((r) => setTimeout(r, 30)); } })();
  }
  function camStop() {
    camRun = false; document.body.dataset.signing = 'off';
    camStream?.getTracks().forEach((t) => t.stop()); camStream = null;
    $('#camStart').textContent = 'Άνοιξε κάμερα'; camState('Η κάμερα είναι κλειστή'); segm.reset();
  }
  function renderSignGrid() {
    const g = $('#signGrid'); g.textContent = '';
    for (const gl of vocab) {
      const n = signBook.count(gl);
      const b = el('button', n >= 3 ? 'full' : ''); b.type = 'button';
      b.append(document.createTextNode(gl), el('small', null, n >= 3 ? `✓ ${n} δείγματα` : `${n}/3`));
      b.setAttribute('aria-label', `${gl}: ${n} δείγματα. Πάτα για να καταγράψεις`);
      if (teaching?.gloss === gl) b.classList.add('capturing');
      b.addEventListener('click', () => teachArm(gl));
      g.append(b);
    }
    const total = signBook.glosses().length; $('#signCount').textContent = total ? `(${total})` : '';
  }
  async function teachArm(gl) {
    if (!camRun) await camStartFn();
    if (!camRun) return;
    teaching = { gloss: gl, armed: false }; renderSignGrid(); segm.reset();
    for (let i = 3; i > 0; i--) { $('#camCount').textContent = i; await new Promise((r) => setTimeout(r, 700)); if (teaching?.gloss !== gl) { $('#camCount').textContent = ''; return; } }
    $('#camCount').textContent = '';
    teaching.armed = true; camState('Κάνε το νόημα «' + gl + '»');
  }
  function signTab(teach) {
    $('#signUse').hidden = teach; $('#signTeach').hidden = !teach;
    $('#signTabUse').setAttribute('aria-selected', teach ? 'false' : 'true'); $('#signTabTeach').setAttribute('aria-selected', teach ? 'true' : 'false');
    teaching = null; if (teach) renderSignGrid();
  }
  $('#signTabUse').addEventListener('click', () => signTab(false));
  $('#signTabTeach').addEventListener('click', () => signTab(true));
  $('#signBtn').addEventListener('click', () => { renderChips(); signTab(!signBook.items.length); signDlg.showModal(); });
  $('#signClose').addEventListener('click', () => signDlg.close());
  signDlg.addEventListener('close', () => { camStop(); teaching = null; });
  $('#camStart').addEventListener('click', camStartFn);
  $('#signSpeak').addEventListener('click', async () => { clearTimeout(autoT); const t = $('#signText').value.trim(); if (!t) return; await reply(t); chips = []; renderChips(); });
  $('#signBig').addEventListener('click', () => { const t = $('#signText').value.trim(); if (t) showBig(t); });
  $('#signClear').addEventListener('click', () => { chips = []; renderChips(); });
  $('#signAdd').addEventListener('click', () => { const g = $('#signNew').value.trim().toUpperCase(); if (!g) return; if (!vocab.includes(g)) vocab.push(g); $('#signNew').value = ''; renderSignGrid(); });
  $('#signExport').addEventListener('click', () => download('noimata-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(signBook.toJSON()), 'application/json'));
  $('#signImport').addEventListener('click', () => $('#signImportFile').click());
  $('#signImportFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { signBook.load(JSON.parse(await f.text())); saveSigns(); vocab = [...new Set([...vocab, ...signBook.glosses()])]; renderSignGrid(); camState('Εισήχθησαν τα νοήματα ✓'); } catch (err) { camState('Σφάλμα: ' + (err.message || err)); }
  });

  // ---- microphone test (accuracy per situation + log for the dev team)
  const MIC_REF = ['Το Σάββατο θα πάμε σινεμά με τους φίλους μου.', 'Τι ώρα θέλεις να βρεθούμε για καφέ στην πλατεία;', 'Η Μαρία είπε ότι το λεωφορείο αργεί δέκα λεπτά.'];
  const micDlg = $('#micDlg');
  const NUMW = ['μηδεν', 'ενα', 'δυο', 'τρια', 'τεσσερα', 'πεντε', 'εξι', 'επτα', 'οκτω', 'εννια', 'δεκα', 'εντεκα', 'δωδεκα'];
  const nw = (t) => t.replace(/\b(\d{1,2})\b/g, (m, d) => NUMW[+d] || m).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  function wordAcc(ref, hyp) {
    // word accuracy = 1 − (substitutions + deletions + insertions) / words in reference
    const a = nw(ref), b = nw(hyp), d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return Math.max(0, 1 - d[a.length][b.length] / a.length);
  }
  const micRuns = [];
  const ua = navigator.userAgent, chromeV = (ua.match(/(?:Chrome|Edg)\/(\d+)/) || [])[1];
  function renderMicRuns() {
    const host = $('#micRuns'); host.textContent = '';
    if (!micRuns.length) return;
    const t = el('table', 'mic-runs');
    t.innerHTML = '<thead><tr><th>Συνθήκη</th><th>Λέξεις σωστές</th><th>Καθυστέρηση</th><th>Ήχος</th><th>Επανεκκ.</th></tr></thead>';
    const tb = el('tbody');
    for (const r of micRuns) { const tr = el('tr'); for (const v of [r.situation, Math.round(r.accuracy * 100) + '%', r.latencyMs != null ? (r.latencyMs / 1000).toFixed(1) + '″' : '—', r.boost ? '×' + r.boost : 'κανονικός', r.restarts]) tr.append(el('td', null, String(v))); tb.append(tr); }
    t.append(tb); host.append(t);
  }
  micDiag = {
    running: false, heard: [], t0: 0, firstSpeech: 0, lats: [], restarts0: 0,
    onEvent(ev) {
      if (!this.running) return;
      if (ev.type === 'speechstart' || ev.type === 'soundstart') this.firstSpeech = this.firstSpeech || ev.t;
      if (ev.type === 'interim' && this.firstSpeech && !this.firstInterim) { this.firstInterim = ev.t; this.lats.push(ev.t - this.firstSpeech); }
      if (ev.type === 'interim') $('#micHeard').textContent = [...this.heard, ev.text].join(' ').slice(-220) || '…';
      if (ev.type === 'final') { this.heard.push(ev.text); this.firstSpeech = 0; this.firstInterim = 0; $('#micHeard').textContent = this.heard.join(' ').slice(-220);
        const hyp = this.heard.join(' '); const hw = new Set(nw(hyp)); [...$('#micRef').children].forEach((li, i) => { const r = nw(MIC_REF[i]); li.classList.toggle('done', r.filter((w) => hw.has(w)).length / r.length > 0.6); }); }
    },
  };
  function openMicTest() {
    $('#micInfo').textContent = `${isMobile ? 'Κινητό' : 'Υπολογιστής'} · ${chromeV ? 'Chrome/Edge ' + chromeV : 'όχι Chrome'} · αναγνώριση φωνής: ${speechSupported ? 'ναι' : 'όχι'}${trackInputSupported ? ' · βελτιωμένος ήχος διαθέσιμος' : ''}`;
    const ol = $('#micRef'); ol.textContent = ''; MIC_REF.forEach((r) => ol.append(el('li', null, r)));
    $('#micBoostRow').hidden = !trackInputSupported; $('#micBoost').value = String(S.voiceBoost || 0);
    $('#micHeard').textContent = '—'; $('#micResult').textContent = '';
    renderMicRuns();
    if (!micDlg.open) micDlg.showModal();
  }
  $('#openMicTest').addEventListener('click', () => { $('#noiseDlg').close(); openMicTest(); });
  $('#settingsMicTest').addEventListener('click', () => { $('#settings').close(); openMicTest(); });
  $('#micDlgClose').addEventListener('click', () => micDlg.close());
  $('#micBoost').addEventListener('change', (e) => { S.voiceBoost = +e.target.value; save(); });
  $('#micTest').addEventListener('click', async () => {
    if (!speechSupported) { $('#micResult').textContent = ERR.unsupported; return; }
    Object.assign(micDiag, { running: true, heard: [], firstSpeech: 0, firstInterim: 0, lats: [], restarts0: listener.stats.restarts, t0: performance.now() });
    [...$('#micRef').children].forEach((li) => li.classList.remove('done'));
    $('#micHeard').textContent = '…'; $('#micResult').textContent = 'Διάβασε τις προτάσεις δυνατά.';
    $('#micTest').disabled = true; $('#micEnd').disabled = false;
    if (!listener.want) { if (!noiseLast) { try { showNoise(await noise.start(null, { ms: 1000 })); } catch {} } await startListening(); }
  });
  $('#micEnd').addEventListener('click', () => {
    micDiag.running = false;
    $('#micTest').disabled = false; $('#micEnd').disabled = true;
    const hyp = micDiag.heard.join(' ');
    const accs = MIC_REF.map((r) => wordAcc(r, hyp));
    const acc = wordAcc(MIC_REF.join(' '), hyp);
    const lat = micDiag.lats.length ? Math.round(micDiag.lats.reduce((a, b) => a + b, 0) / micDiag.lats.length) : null;
    micRuns.push({ situation: $('#micSit').value, accuracy: acc, perSentence: accs, latencyMs: lat, boost: +S.voiceBoost || 0, restarts: listener.stats.restarts - micDiag.restarts0, heard: hyp, noise: noiseLast ? { floorDb: Math.round(noiseLast.floor), cls: noiseLast.cls } : null, at: new Date().toISOString() });
    $('#micResult').textContent = `Σωστές λέξεις: ${Math.round(acc * 100)}%` + (lat != null ? ` · πρώτες λέξεις σε ${(lat / 1000).toFixed(1)}″` : '') + (acc < 0.7 ? ' · Δοκίμασε πιο κοντά ή με λιγότερο θόρυβο.' : '');
    renderMicRuns();
  });
  $('#micExport').addEventListener('click', () => {
    const data = { app: 'SignBridge', at: new Date().toISOString(), device: { ua, mobile: isMobile, chrome: chromeV || null, trackInput: trackInputSupported, screen: [screen.width, screen.height] },
      settings: { mode: S.mode, voiceBoost: S.voiceBoost, view: S.view }, noise: noiseLast, stats: listener.stats, runs: micRuns, events: micLog.slice(-400) };
    download('mic-test-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json', JSON.stringify(data, null, 1), 'application/json');
  });
  $('#micRecord').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (listener.want) { $('#micResult').textContent = 'Κλείσε πρώτα το μικρόφωνο της εφαρμογής (κάτω αριστερά).'; return; }
    let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { $('#micResult').textContent = 'Δεν δόθηκε πρόσβαση στο μικρόφωνο.'; return; }
    const rec = new MediaRecorder(st); const parts = [];
    rec.ondataavailable = (ev) => parts.push(ev.data);
    rec.onstop = () => { st.getTracks().forEach((t) => t.stop()); const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' }); const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'deigma-' + $('#micSit').value.replace(/[^\p{L}\p{N}]+/gu, '_') + (blob.type.includes('mp4') ? '.m4a' : '.webm'); document.body.append(a); a.click(); a.remove(); btn.disabled = false; btn.textContent = '● Ηχογράφηση δείγματος 10″'; $('#micResult').textContent = 'Το δείγμα κατέβηκε.'; };
    rec.start(); btn.disabled = true;
    for (let i = 10; i > 0; i--) { btn.textContent = `● Ηχογραφώ… ${i}`; await new Promise((r) => setTimeout(r, 1000)); }
    rec.stop();
  });

  // ---- installable app (PWA)
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
  $('#installBtn').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('#installBtn').hidden = true; });
  if (matchMedia('(display-mode: standalone)').matches) $('#installNote').textContent = 'Η εφαρμογή είναι εγκατεστημένη.';

  // hook for testing and demos
  window.noima = { nv: { phonemize, synth, neural }, toggleNeed, say, avatar, player, SHAPES, setMode, LEXICON, framesFor, voices: book, tap, lec, S, noise, sign: { feed: (r, t, a) => feedResult(r, t, a), book: signBook, teach: (g) => { teaching = { gloss: g, armed: true }; }, get chips() { return chips; } } };
}
