// Full Table — Greek hackathon pitch deck
const pptxgen = require('pptxgenjs');
const React = require('react');
const ReactDOMServer = require('react-dom/server');
const sharp = require('sharp');
const fa = require('react-icons/fa6');
const fs = require('fs');
const path = require('path');
const { applyTheme } = require('/root/.claude/skills/synced/3d79320f-92df-4d4c-aa02-54c28da1e572_4c9c12ea-c6c3-4a1e-8a37-a9d82fefdad6/pptx/scripts/apply_theme.js');

const HEX = { plum: '3D2350', ink: '1D1622', coral: 'C7361B', sun: 'F2C14E', mist: 'F4F0F7', mid: '6B4C80', teal: '2E7D7A', grey: '5A5062', white: 'FFFFFF' };
const THEME = {
  name: 'Full Table', headFontFace: 'Calibri', bodyFontFace: 'Calibri',
  colors: { dk1: HEX.ink, lt1: HEX.white, dk2: HEX.plum, lt2: HEX.mist, accent1: HEX.coral, accent2: HEX.sun, accent3: HEX.mid, accent4: HEX.teal, accent5: 'B8562A', accent6: HEX.grey, hlink: HEX.plum, folHlink: HEX.mid },
};
const IMG = (f) => path.join(__dirname, 'img', f);

async function icon(name, color, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(fa[name], { color: '#' + color, size }));
  const buf = await sharp(Buffer.from(svg)).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return 'image/png;base64,' + buf.toString('base64');
}
async function dims(f) { const m = await sharp(IMG(f)).metadata(); return { w: m.width, h: m.height }; }

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5
  pres.title = 'Full Table — Pitch';
  pres.author = 'Full Table';
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  // ---------------------------------------------------------------- layouts
  pres.defineSlideMaster({
    title: 'DARK_TITLE', background: { color: HEX.plum },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.7, y: 1.7, w: 7.2, h: 1.6, fontSize: 66, bold: true, color: C.background1, valign: 'bottom', align: 'left', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: 0.7, y: 3.45, w: 7.0, h: 1.9, fontSize: 26, color: C.background1, valign: 'top', margin: 0 }, text: '' } },
    ],
  });
  pres.defineSlideMaster({
    title: 'DARK_STATEMENT', background: { color: HEX.plum },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.9, y: 1.3, w: 11.5, h: 1.6, fontSize: 56, bold: true, color: C.background1, valign: 'middle', align: 'left', margin: 0 }, text: '' } },
    ],
    slideNumber: { x: 12.3, y: 6.95, w: 0.6, h: 0.3, fontSize: 10, color: 'C9B6D6', align: 'right' },
  });
  pres.defineSlideMaster({
    title: 'CONTENT', background: { color: HEX.white },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.4, w: 12.1, h: 0.95, fontSize: 36, bold: true, color: C.text2, valign: 'middle', align: 'left', margin: 0 }, text: '' } },
      { text: { text: 'Full Table · Hackathon Προσβασιμότητας 2026', options: { x: 0.6, y: 6.95, w: 6, h: 0.3, fontSize: 10, color: C.accent6, margin: 0 } } },
    ],
    slideNumber: { x: 12.3, y: 6.95, w: 0.4, h: 0.3, fontSize: 10, color: HEX.grey, align: 'right' },
  });

  const add = (master, section) => pres.addSlide({ masterName: master, sectionTitle: section });
  const T = (s, t) => s.addText(t, { placeholder: 'title' });
  const txt = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, fontSize: 16, color: C.text1, valign: 'top', ...o });
  const circleIcon = async (s, name, x, y, d, bg, fg, objectName) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { color: bg }, objectName: objectName + '_c' });
    s.addImage({ data: await icon(name, fg), x: x + d * 0.24, y: y + d * 0.24, w: d * 0.52, h: d * 0.52, objectName: objectName + '_i', altText: '' });
  };
  const card = (s, x, y, w, h, objectName, fill = HEX.mist) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: fill }, objectName });

  const hero = await dims('hero_c.png');

  // ---------------------------------------------------------------- 1 Title
  pres.addSection({ title: 'Άνοιγμα' });
  let s = add('DARK_TITLE', 'Άνοιγμα');
  T(s, 'Full Table');
  s.addText([
    { text: 'Κανείς δεν μένει εκτός συζήτησης', options: { bold: true, breakLine: true } },
    { text: 'Ζωντανή μετάφραση ομιλίας σε Ελληνική Νοηματική Γλώσσα, με AI avatar', options: { fontSize: 18, color: 'E3D6EC' } },
  ], { placeholder: 'body' });
  {
    const h = 6.4, w = (h * hero.w) / hero.h;
    s.addImage({ path: IMG('hero_c.png'), x: 12.9 - w, y: 7.5 - h, w, h, objectName: 'a1_hero', altText: 'Το avatar του Full Table χαιρετά σε νοηματική' });
  }
  s.addNotes('Γεια σας. Είμαστε η ομάδα του Full Table. Θα σας δείξουμε πώς ένας Κωφός μπορεί να είναι μέρος της παρέας, της τάξης και της δουλειάς, όχι θεατής.');

  // ---------------------------------------------------------------- 2 Hook
  s = add('DARK_STATEMENT', 'Άνοιγμα');
  T(s, '«Θα σου πω μετά.»');
  txt(s, 'Η φράση που κάθε Κωφός έχει ακούσει: στο τραπέζι, στην τάξη, στη δουλειά.', { x: 0.9, y: 3.2, w: 11.3, h: 0.8, fontSize: 26, color: 'E3D6EC', objectName: 'a1_line' });
  txt(s, [{ text: 'Έχει και όνομα: ', options: { color: C.background1 } }, { text: 'Dinner Table Syndrome', options: { color: HEX.sun, bold: true } }], { x: 0.9, y: 4.25, w: 11.3, h: 0.8, fontSize: 30, objectName: 'a2_name' });
  txt(s, 'Είσαι στο τραπέζι, αλλά εκτός συζήτησης.', { x: 0.9, y: 5.1, w: 11.3, h: 0.6, fontSize: 22, italic: true, color: 'C9B6D6', objectName: 'a3_tag' });
  s.addNotes('Φανταστείτε ένα τραπέζι με φίλους. Όλοι γελάνε. Εσείς ρωτάτε τι είπαν και ακούτε «θα σου πω μετά». Αυτό ζουν καθημερινά οι Κωφοί. Η κοινότητα των Κωφών το λέει Dinner Table Syndrome.');

  // ---------------------------------------------------------------- 3 Problem
  pres.addSection({ title: 'Πρόβλημα' });
  s = add('CONTENT', 'Πρόβλημα');
  T(s, 'Το πρόβλημα σε αριθμούς');
  const stats = [
    ['~40.600', 'χρήστες Ελληνικής Νοηματικής Γλώσσας (εκτίμηση)'],
    ['10–11', 'διερμηνείς ΕΝΓ για όλη τη Θεσσαλονίκη'],
    ['15–20 ώρες', 'διερμηνείας δικαιούται συνολικά ένας Κωφός πολίτης'],
    ['90–95%', 'των κωφών παιδιών έχουν ακούοντες γονείς'],
  ];
  stats.forEach(([n, l], i) => {
    const x = 0.6 + i * 3.1, k = `a${i + 1}`;
    card(s, x, 1.85, 2.8, 3.7, `${k}_card`);
    txt(s, n, { x: x + 0.25, y: 2.25, w: 2.3, h: 1.2, fontSize: i === 2 ? 36 : 44, bold: true, color: C.text2, valign: 'middle', objectName: `${k}_num`, fit: 'shrink' });
    txt(s, l, { x: x + 0.25, y: 3.6, w: 2.3, h: 1.7, fontSize: 16, color: C.text1, objectName: `${k}_lbl` });
  });
  txt(s, 'Πηγές: Wikipedia (Ελληνική Νοηματική Γλώσσα) · Ερώτηση στη Βουλή, Ιαν. 2026 · Boston University 2017', { x: 0.6, y: 5.9, w: 12, h: 0.4, fontSize: 11, color: C.accent6, objectName: 'src' });
  s.addNotes('Περίπου 40.000 άνθρωποι χρησιμοποιούν την Ελληνική Νοηματική. Για όλη τη Θεσσαλονίκη υπάρχουν μόλις 10 με 11 διερμηνείς. Και κάθε Κωφός δικαιούται μόνο 15 με 20 ώρες διερμηνείας. Οι διερμηνείς καλύπτουν τα επίσημα ραντεβού. Κανείς δεν καλύπτει τον καφέ με τους φίλους, την ομαδική εργασία, το διάλειμμα στη δουλειά.');

  // ---------------------------------------------------------------- 4 Solution
  pres.addSection({ title: 'Λύση' });
  s = add('CONTENT', 'Λύση');
  T(s, 'Μιλάς. Το avatar το λέει σε νοηματική.');
  const steps = [
    ['FaMicrophone', 'Ο ακούων μιλάει', 'στο κινητό, όπως σε έναν φίλο'],
    ['FaWandMagicSparkles', 'Το AI ακούει ελληνικά', 'κάθε λέξη «κλειδώνει» μόλις σταθεροποιηθεί'],
    ['FaHandsAslInterpreting', 'Το avatar κάνει νοήματα', 'με υπότιτλους που φωτίζουν κάθε λέξη'],
    ['FaVolumeHigh', 'Ο Κωφός απαντά', 'με κουμπιά ή κείμενο, το κινητό μιλάει'],
  ];
  for (let i = 0; i < steps.length; i++) {
    const [ic, h, d] = steps[i], x = 0.6 + i * 3.15, k = `a${i + 1}`;
    await circleIcon(s, ic, x + 0.85, 1.95, 1.1, i === 2 ? HEX.coral : HEX.plum, 'FFFFFF', `${k}_ic`);
    txt(s, h, { x, y: 3.25, w: 2.8, h: 0.8, fontSize: 19, bold: true, color: C.text2, align: 'center', objectName: `${k}_h` });
    txt(s, d, { x, y: 4.1, w: 2.8, h: 0.9, fontSize: 16, color: C.text1, align: 'center', objectName: `${k}_d` });
    if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.6, y: 2.35, w: 0.5, h: 0.3, fill: { color: 'C9B6D6' }, line: { color: 'C9B6D6' }, objectName: `${k}_arr` });
  }
  card(s, 0.6, 5.15, 12.1, 1.1, 'a5_band', HEX.mist);
  txt(s, [{ text: 'Υπότιτλοι και νοηματική μαζί · ', options: { bold: true, color: C.text2 } }, { text: 'το avatar μένει περίπου μία λέξη πίσω από τον ομιλητή' }], { x: 0.9, y: 5.35, w: 11.5, h: 0.7, fontSize: 18, valign: 'middle', objectName: 'a5_txt' });
  s.addNotes('Η λύση μας: ο ακούων μιλάει, το AI αναγνωρίζει τα ελληνικά λέξη-λέξη και το avatar τα κάνει σε νοηματική, με υπότιτλους ταυτόχρονα. Ο Κωφός απαντά με γρήγορα κουμπιά ή κείμενο και το κινητό το λέει φωναχτά.');

  // ---------------------------------------------------------------- 5 Modes
  s = add('CONTENT', 'Λύση');
  T(s, 'Τρεις λειτουργίες, μία εφαρμογή');
  const modes = [
    ['FaComments', 'Συζήτηση', 'Ένας προς έναν: φίλος, ταξί, μαγαζί.'],
    ['FaUserGroup', 'Παρέα', 'Το AI αναγνωρίζει ποιος μιλάει. «Τι είπαν;» για να προλάβεις, «Θέλω να μιλήσω» για να πάρεις τον λόγο.'],
    ['FaGraduationCap', 'Μάθε μου', 'Οι φίλοι μαθαίνουν τα νοήματα της δικής τους παρέας.'],
  ];
  for (let i = 0; i < modes.length; i++) {
    const [ic, h, d] = modes[i], y = 1.75 + i * 1.6, k = `a${i + 1}`;
    await circleIcon(s, ic, 0.6, y, 0.85, i === 1 ? HEX.coral : HEX.plum, 'FFFFFF', `${k}_ic`);
    txt(s, h, { x: 1.7, y: y - 0.05, w: 4.3, h: 0.45, fontSize: 22, bold: true, color: C.text2, objectName: `${k}_h` });
    txt(s, d, { x: 1.7, y: y + 0.42, w: 4.3, h: 1.05, fontSize: 15, color: C.text1, objectName: `${k}_d` });
  }
  {
    const g = await dims('group.png'), w = 6.4, h = (w * g.h) / g.w;
    s.addImage({ path: IMG('group.png'), x: 6.3, y: 1.75, w, h, rounding: false, objectName: 'a4_shot', altText: 'Η λειτουργία Παρέα: υπότιτλοι με ονόματα και το avatar', shadow: { type: 'outer', color: '000000', opacity: 0.25, blur: 12, offset: 4, angle: 90 } });
    txt(s, 'Πραγματική οθόνη από το πρωτότυπο', { x: 6.3, y: 1.75 + h + 0.12, w, h: 0.35, fontSize: 11, color: C.accent6, objectName: 'a4_cap' });
  }
  s.addNotes('Τρεις λειτουργίες. Η Συζήτηση για ένας προς έναν. Η Παρέα είναι η καρδιά μας: το AI αναγνωρίζει από τη φωνή ποιος μιλάει, το κουμπί «Τι είπαν;» δίνει περίληψη για να προλάβεις και το «Θέλω να μιλήσω» δείχνει στους άλλους ότι θες τον λόγο. Και το Μάθε μου, όπου οι φίλοι μαθαίνουν τα νοήματα που χρησιμοποιεί η παρέα τους.');

  // ---------------------------------------------------------------- 6 Demo
  s = add('DARK_STATEMENT', 'Λύση');
  T(s, 'Live demo');
  const demo = ['Τρεις φοιτητές στο κυλικείο κανονίζουν σινεμά', 'Το avatar κάνει τα νοήματα, με όνομα για όποιον μιλάει', 'Ο Κωφός πατάει «Τι είπαν;» και προλαβαίνει', 'Πατάει «Θέλω να μιλήσω» και απαντά με φωνή'];
  demo.forEach((d, i) => {
    const y = 3.05 + i * 0.85, k = `a${i + 1}`;
    s.addShape(pres.shapes.OVAL, { x: 0.9, y, w: 0.6, h: 0.6, fill: { color: HEX.sun }, line: { color: HEX.sun }, objectName: `${k}_n` });
    txt(s, String(i + 1), { x: 0.9, y, w: 0.6, h: 0.6, fontSize: 20, bold: true, color: C.text2, align: 'center', valign: 'middle', objectName: `${k}_nt` });
    txt(s, d, { x: 1.75, y, w: 7.2, h: 0.6, fontSize: 22, color: C.background1, valign: 'middle', objectName: `${k}_t` });
  });
  {
    const l = await dims('look1_c.png'), h = 5.2, w = (h * l.w) / l.h;
    s.addImage({ path: IMG('look1_c.png'), x: 12.6 - w, y: 2.0, w, h, objectName: 'a5_av', altText: 'Avatar κάνει νόημα' });
  }
  s.addNotes('Ώρα για demo. Τρία άτομα στη σκηνή. Η Μαρία ρωτά «Πάμε σινεμά το Σάββατο;» και το avatar το κάνει σε νοηματική. Ο Νίκος απαντά. Ο «Κωφός» πατάει «Τι είπαν;», διαβάζει την περίληψη, πατάει «Θέλω να μιλήσω» και απαντά «Ναι! Τι ώρα;» που το κινητό λέει φωναχτά. Σύνολο 40 δευτερόλεπτα.');

  // ---------------------------------------------------------------- 7 Why sign
  pres.addSection({ title: 'Γιατί εμείς' });
  s = add('CONTENT', 'Γιατί εμείς');
  T(s, 'Γιατί νοήματα και όχι μόνο κείμενο');
  card(s, 0.6, 1.7, 5.85, 3.9, 'a1_l', HEX.mist);
  txt(s, 'Μόνο υπότιτλοι', { x: 0.95, y: 1.95, w: 5.2, h: 0.5, fontSize: 22, bold: true, color: C.accent6, objectName: 'a1_lh' });
  const cons = ['Το κείμενο τρέχει γρήγορα και μπερδεύει ομιλητές', 'Για πολλούς Κωφούς τα ελληνικά είναι δεύτερη γλώσσα', 'Χάνονται η έκφραση και ο τόνος'];
  card(s, 6.85, 1.7, 5.85, 3.9, 'a2_r', HEX.plum);
  txt(s, 'Full Table', { x: 7.2, y: 1.95, w: 5.2, h: 0.5, fontSize: 22, bold: true, color: HEX.sun, objectName: 'a2_rh' });
  const pros = ['Η ΕΝΓ είναι η πρώτη τους γλώσσα (Ν. 2817/2000)', 'Πρόσωπο και κίνηση μεταφέρουν νόημα', 'Υπότιτλοι και νοηματική μαζί: διαλέγει ο χρήστης'];
  for (let i = 0; i < 3; i++) {
    const y = 2.75 + i * 0.9;
    s.addImage({ data: await icon('FaXmark', HEX.grey), x: 0.95, y: y + 0.07, w: 0.32, h: 0.32, objectName: `a1_x${i}`, altText: '' });
    txt(s, cons[i], { x: 1.45, y, w: 4.7, h: 0.8, fontSize: 17, color: C.text1, objectName: `a1_c${i}` });
    s.addImage({ data: await icon('FaCheck', HEX.sun), x: 7.2, y: y + 0.07, w: 0.32, h: 0.32, objectName: `a2_v${i}`, altText: '' });
    txt(s, pros[i], { x: 7.7, y, w: 4.7, h: 0.8, fontSize: 17, color: C.background1, objectName: `a2_p${i}` });
  }
  txt(s, '«Οι υπότιτλοι βοηθούν όσους διαβάζουν καλά ελληνικά. Εμείς μιλάμε στην πρώτη τους γλώσσα.»', { x: 0.6, y: 5.85, w: 12.1, h: 0.6, fontSize: 20, italic: true, color: C.text2, objectName: 'a3_q' });
  s.addNotes('Γιατί νοήματα; Για πολλούς Κωφούς τα ελληνικά είναι δεύτερη γλώσσα, και ο νόμος αναγνωρίζει την ΕΝΓ ως πρώτη γλώσσα των κωφών μαθητών. Στη νοηματική, το πρόσωπο είναι μέρος της γραμματικής. Δεν πετάμε τους υπότιτλους: δείχνουμε και τα δύο και διαλέγει ο χρήστης.');

  // ---------------------------------------------------------------- 8 Tech
  s = add('CONTENT', 'Γιατί εμείς');
  T(s, 'Πώς δουλεύει');
  const row = (y, items, k, fill, ink) => items.forEach((t, i) => {
    const w = 2.75, x = 0.6 + i * 3.12;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 1.15, rectRadius: 0.1, fill: { color: fill }, line: { color: fill }, objectName: `${k}_b${i}` });
    txt(s, [{ text: t[0], options: { bold: true, breakLine: true } }, { text: t[1], options: { fontSize: 13 } }], { x: x + 0.18, y: y + 0.12, w: w - 0.36, h: 0.95, fontSize: 16, color: ink, valign: 'middle', objectName: `${k}_t${i}` });
    if (i < items.length - 1) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + w + 0.05, y: y + 0.45, w: 0.27, h: 0.25, fill: { color: 'C9B6D6' }, line: { color: 'C9B6D6' }, objectName: `${k}_a${i}` });
  });
  txt(s, 'Ζωντανά', { x: 0.6, y: 1.6, w: 4, h: 0.35, fontSize: 14, bold: true, color: C.accent1, objectName: 'a1_lbl' });
  row(2.0, [['Μικρόφωνο', 'αναγνώριση ελληνικών, λέξη-λέξη'], ['Μετάφραση', 'ελληνικά → glosses ΕΝΓ'], ['3D avatar', 'IK χεριών, 17 σχήματα χεριού, εκφράσεις'], ['Παρέα', 'WavLM: ποιος μιλάει, στη συσκευή']], 'a1', HEX.plum, 'FFFFFF');
  txt(s, 'Βιβλιοθήκη νοημάτων', { x: 0.6, y: 3.5, w: 4, h: 0.35, fontSize: 14, bold: true, color: C.accent1, objectName: 'a2_lbl' });
  row(3.9, [['GSLW (CC BY 4.0)', 'βίντεο φυσικών νοηματιστών'], ['MediaPipe Holistic', 'σώμα, χέρια, πρόσωπο'], ['Κίνηση στο avatar', 'θέση, δάχτυλα, φρύδια'], ['Έλεγχος από Κωφούς', '✓ επικυρωμένο νόημα']], 'a2', HEX.mist, HEX.ink);
  card(s, 0.6, 5.45, 12.1, 0.95, 'a3_band', 'FBEAE5');
  txt(s, [{ text: 'Όλα τρέχουν στο κινητό: ', options: { bold: true, color: C.accent1 } }, { text: 'σχεδόν μηδενικό κόστος ανά χρήστη, και η φωνή δεν φεύγει από τη συσκευή' }], { x: 0.9, y: 5.6, w: 11.5, h: 0.65, fontSize: 18, valign: 'middle', objectName: 'a3_t' });
  s.addNotes('Για τους μηχανικούς: συνεχής αναγνώριση ομιλίας, όπου κάθε λέξη κλειδώνει μόλις μείνει ίδια σε δύο υποθέσεις. Μετατροπή σε glosses ΕΝΓ, avatar σε Three.js με IK για τα χέρια. Τα νοήματα τα παίρνουμε από βίντεο φυσικών νοηματιστών του GSLW, με MediaPipe, και τα ελέγχουν Κωφοί. Η αναγνώριση ομιλητή με WavLM τρέχει πάνω στη συσκευή.');

  // ---------------------------------------------------------------- 9 Avatar
  s = add('CONTENT', 'Γιατί εμείς');
  T(s, 'Ένα avatar που σου μοιάζει');
  const looks = ['look0_c.png', 'look1_c.png', 'look2_c.png', 'look3_c.png', 'look4_c.png'];
  for (let i = 0; i < looks.length; i++) {
    const d = await dims(looks[i]), h = 2.85, w = Math.min(2.3, (h * d.w) / d.h), hh = (w * d.h) / d.w;
    s.addImage({ path: IMG(looks[i]), x: 0.75 + i * 2.45 + (2.3 - w) / 2, y: 1.5 + (2.85 - hh), w, h: hh, objectName: `a1_l${i}`, altText: 'Παραλλαγή avatar' });
  }
  card(s, 0.6, 4.6, 5.85, 1.95, 'a2_c1', HEX.mist);
  await circleIcon(s, 'FaPalette', 0.85, 4.8, 0.6, HEX.plum, 'FFFFFF', 'a2_ic1');
  txt(s, 'Εξατομίκευση', { x: 1.6, y: 4.82, w: 4.6, h: 0.45, fontSize: 20, bold: true, color: C.text2, objectName: 'a2_h1' });
  txt(s, 'Δέρμα, μαλλιά, ρούχα, γυαλιά, καπέλα, γένια. Το avatar γίνεται «δικό σου».', { x: 1.6, y: 5.3, w: 4.6, h: 1.1, fontSize: 15, objectName: 'a2_d1' });
  card(s, 6.85, 4.6, 5.85, 1.95, 'a3_c2', HEX.mist);
  await circleIcon(s, 'FaUniversalAccess', 7.1, 4.8, 0.6, HEX.coral, 'FFFFFF', 'a3_ic2');
  txt(s, 'Προσβασιμότητα', { x: 7.85, y: 4.82, w: 4.6, h: 0.45, fontSize: 20, bold: true, color: C.text2, objectName: 'a3_h2' });
  txt(s, 'WCAG 2.2 AA, υψηλή αντίθεση, μέγεθος κειμένου, λιγότερη κίνηση, δόνηση και οπτικό σήμα.', { x: 7.85, y: 5.3, w: 4.6, h: 1.1, fontSize: 15, objectName: 'a3_d2' });
  s.addNotes('Το avatar το διαλέγει ο χρήστης: δέρμα, μαλλιά, ρούχα, αξεσουάρ. Μεγάλα χέρια και σκούρα ρούχα για να διαβάζονται καθαρά τα νοήματα. Και η εφαρμογή πληροί το WCAG 2.2 AA, με θέματα υψηλής αντίθεσης, μέγεθος κειμένου και οπτικές ειδοποιήσεις αντί για ήχους.');

  // ---------------------------------------------------------------- 10 Trust
  s = add('CONTENT', 'Γιατί εμείς');
  T(s, 'Τίποτα για εμάς χωρίς εμάς');
  const trust = [
    ['FaUsers', 'Κωφοί στην ομάδα', 'Συνδιαμόρφωση από την πρώτη μέρα, με πληρωμένους Κωφούς testers.'],
    ['FaCircleCheck', 'Επικυρωμένα νοήματα', 'Από φυσικούς νοηματιστές (GSLW), με έλεγχο από Κωφούς και royalties στους νοηματιστές.'],
    ['FaLock', 'Ιδιωτικότητα', 'Η φωνή και η αναγνώριση ομιλητή μένουν στη συσκευή.'],
    ['FaHandshake', 'Μαζί με τους διερμηνείς', 'Για την καθημερινότητα. Ιατρικά και νομικά θέλουν άνθρωπο.'],
  ];
  for (let i = 0; i < 4; i++) {
    const [ic, h, d] = trust[i], x = 0.6 + (i % 2) * 6.25, y = 1.7 + Math.floor(i / 2) * 2.4, k = `a${i + 1}`;
    card(s, x, y, 5.85, 2.1, `${k}_card`, HEX.mist);
    await circleIcon(s, ic, x + 0.3, y + 0.3, 0.8, i % 3 === 0 ? HEX.plum : HEX.coral, 'FFFFFF', `${k}_ic`);
    txt(s, h, { x: x + 1.35, y: y + 0.3, w: 4.3, h: 0.5, fontSize: 21, bold: true, color: C.text2, objectName: `${k}_h` });
    txt(s, d, { x: x + 1.35, y: y + 0.85, w: 4.3, h: 1.1, fontSize: 16, objectName: `${k}_d` });
  }
  s.addNotes('Ξέρουμε ότι πολλά προϊόντα φτιάχτηκαν για τους Κωφούς χωρίς τους Κωφούς. Εμείς δουλεύουμε μαζί τους, πληρώνουμε τους νοηματιστές, κρατάμε τη φωνή στη συσκευή και λέμε καθαρά ότι δεν αντικαθιστούμε τους διερμηνείς.');

  // ---------------------------------------------------------------- 11 Competition
  s = add('CONTENT', 'Γιατί εμείς');
  T(s, 'Κανείς άλλος δεν κάνει ΕΝΓ για ζωντανή συζήτηση');
  const Y = { text: '✓', options: { color: '1F7A4D', bold: true, align: 'center', fontSize: 22 } };
  const N = { text: '✗', options: { color: 'B0A6B8', align: 'center', fontSize: 22 } };
  const hdr = (t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: HEX.plum }, align: 'center', fontSize: 16 } });
  const name = (t, us) => ({ text: t, options: { bold: true, color: us ? 'FFFFFF' : HEX.ink, fill: { color: us ? HEX.coral : HEX.mist }, fontSize: 17 } });
  const what = (t, us) => ({ text: t, options: { color: us ? 'FFFFFF' : HEX.ink, fill: { color: us ? HEX.coral : HEX.white }, fontSize: 14 } });
  const mark = (v, us) => ({ text: v ? '✓' : '✗', options: { ...(v ? Y.options : N.options), ...(us ? { color: 'FFFFFF', fill: { color: HEX.coral } } : {}) } });
  const comp = [
    ['Full Table', 'Ομιλία → avatar ΕΝΓ + υπότιτλοι, φωνή, ποιος μιλάει', 1, 1, 1, true],
    ['Signapse', 'AI νοηματιστής για σταθμούς και βίντεο (BSL, ASL, DGS)', 0, 0, 0],
    ['Ava', 'Υπότιτλοι με ονόματα ομιλητών', 0, 1, 1],
    ['SignVrse', 'Ομιλία → 3D avatar (όχι ΕΝΓ)', 0, 1, 0],
    ['gov.gr relay', 'Άνθρωπος διερμηνέας μέσω βίντεο, με εγγραφή', 1, 1, 0],
  ];
  s.addTable([[hdr('Προϊόν'), hdr('Τι κάνει'), hdr('ΕΝΓ'), hdr('Ζωντανή συζήτηση'), hdr('Παρέα')], ...comp.map((r) => [name(r[0], r[5]), what(r[1], r[5]), mark(r[2], r[5]), mark(r[3], r[5]), mark(r[4], r[5])])],
    { x: 0.6, y: 1.7, w: 12.1, colW: [2.2, 5.5, 1.3, 1.9, 1.2], rowH: 0.72, valign: 'middle', border: { type: 'solid', pt: 1, color: 'E3DDE7' }, margin: 0.1, objectName: 'a1_table' });
  txt(s, 'Δεν βρήκαμε κανένα προϊόν με Ελληνική Νοηματική για ζωντανή συζήτηση. Το gov.gr καλύπτει επίσημες κλήσεις με διερμηνέα, όχι την παρέα.', { x: 0.6, y: 6.15, w: 12.1, h: 0.6, fontSize: 15, color: C.accent6, objectName: 'a2_note' });
  s.addNotes('Υπάρχουν εταιρείες AI νοηματικής, όπως η Signapse, αλλά καμία δεν κάνει ελληνικά και καμία δεν κάνει ζωντανή συζήτηση σε παρέα. Το Ava κάνει υπότιτλους, όχι νοήματα. Το gov.gr έχει άνθρωπο διερμηνέα για επίσημες κλήσεις. Εμείς καλύπτουμε την καθημερινότητα.');

  // ---------------------------------------------------------------- 12 Business model
  pres.addSection({ title: 'Βιωσιμότητα' });
  s = add('CONTENT', 'Βιωσιμότητα');
  T(s, 'Δωρεάν εφαρμογή, πληρωμένη μηχανή');
  card(s, 0.6, 1.7, 4.6, 3.0, 'a1_app', HEX.plum);
  await circleIcon(s, 'FaMobileScreen', 0.9, 1.95, 0.75, HEX.sun, HEX.plum, 'a1_ic');
  txt(s, 'Η εφαρμογή', { x: 1.85, y: 2.0, w: 3.2, h: 0.6, fontSize: 24, bold: true, color: C.background1, valign: 'middle', objectName: 'a1_h' });
  txt(s, 'Δωρεάν για πάντα, για Κωφούς, φίλους, οικογένεια και φοιτητές. Κανείς δεν πληρώνει για να συμμετέχει.', { x: 0.9, y: 2.9, w: 4.0, h: 1.6, fontSize: 16, color: C.background1, objectName: 'a1_d' });
  card(s, 8.1, 1.7, 4.6, 3.0, 'a2_eng', HEX.mist);
  await circleIcon(s, 'FaBuilding', 8.4, 1.95, 0.75, HEX.coral, 'FFFFFF', 'a2_ic');
  txt(s, 'Η μηχανή ΕΝΓ', { x: 9.35, y: 2.0, w: 3.2, h: 0.6, fontSize: 24, bold: true, color: C.text2, valign: 'middle', objectName: 'a2_h' });
  txt(s, 'Οι οργανισμοί πληρώνουν για να βάλουν σε νοηματική τις δικές τους ανακοινώσεις, βίντεο και σελίδες.', { x: 8.4, y: 2.9, w: 4.0, h: 1.6, fontSize: 16, objectName: 'a2_d' });
  // flywheel arrows between the two cards
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 5.55, y: 2.35, w: 2.2, h: 0.45, fill: { color: 'C9B6D6' }, line: { color: 'C9B6D6' }, objectName: 'a3_f1' });
  txt(s, 'καλύτερη βιβλιοθήκη νοημάτων', { x: 5.4, y: 1.8, w: 2.5, h: 0.5, fontSize: 13, align: 'center', color: C.accent6, objectName: 'a3_f1t' });
  s.addShape(pres.shapes.LEFT_ARROW, { x: 5.55, y: 3.6, w: 2.2, h: 0.45, fill: { color: 'C9B6D6' }, line: { color: 'C9B6D6' }, objectName: 'a3_f2' });
  txt(s, 'χρηματοδοτεί την εφαρμογή', { x: 5.4, y: 4.1, w: 2.5, h: 0.5, fontSize: 13, align: 'center', color: C.accent6, objectName: 'a3_f2t' });
  txt(s, 'Ποιος πληρώνει', { x: 0.6, y: 5.0, w: 6, h: 0.4, fontSize: 16, bold: true, color: C.accent1, objectName: 'a4_h' });
  const payers = ['Τράπεζες, τηλεπικοινωνίες, μεταφορές, ΜΜΕ: European Accessibility Act από 28/6/2025', 'Δημόσια άδεια ή χορηγός: δωρεάν εφαρμογή για κάθε Κωφό πολίτη', 'Μαθήματα για ακούοντες φίλους (προαιρετικά) · Επιχορηγήσεις ΕΕ και ΕΣΠΑ'];
  s.addText(payers.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < payers.length - 1 } })), { x: 0.6, y: 5.4, w: 12.1, h: 1.3, fontSize: 15, color: C.text1, paraSpaceAfter: 4, isTextBox: true, margin: 0, valign: 'top', objectName: 'a4_list' });
  s.addNotes('Οι Κωφοί δεν πληρώνουν ποτέ για να συμμετέχουν. Η ίδια τεχνολογία πουλιέται σε οργανισμούς για το δικό τους περιεχόμενο: το μετρό για τις ανακοινώσεις του, η τράπεζα για τα βίντεό της. Ο European Accessibility Act τους το ζητά από τον Ιούνιο του 2025. Η χρήση της δωρεάν εφαρμογής βελτιώνει τη βιβλιοθήκη νοημάτων και η μηχανή χρηματοδοτεί την εφαρμογή.');

  // ---------------------------------------------------------------- 13 Market & costs
  s = add('CONTENT', 'Βιωσιμότητα');
  T(s, 'Αγορά και κόστος');
  // nested circles (not to scale)
  s.addShape(pres.shapes.OVAL, { x: 0.6, y: 1.55, w: 5.2, h: 5.2, fill: { color: 'E7DEEE' }, line: { color: 'E7DEEE' }, objectName: 'a1_tam' });
  txt(s, [{ text: 'TAM  ~€10,8M', options: { bold: true, breakLine: true } }, { text: 'οργανισμοί σε όλη την ΕΕ', options: { fontSize: 13 } }], { x: 1.4, y: 1.85, w: 3.6, h: 0.8, fontSize: 18, color: C.text2, align: 'center', objectName: 'a1_tamt' });
  s.addShape(pres.shapes.OVAL, { x: 1.5, y: 2.85, w: 3.4, h: 3.4, fill: { color: HEX.mid }, line: { color: HEX.mid }, objectName: 'a2_sam' });
  txt(s, [{ text: 'SAM  €0,25M', options: { bold: true, breakLine: true } }, { text: '~50 οργανισμοί στην Ελλάδα', options: { fontSize: 12 } }], { x: 1.75, y: 3.05, w: 2.9, h: 0.9, fontSize: 17, color: C.background1, align: 'center', objectName: 'a2_samt' });
  s.addShape(pres.shapes.OVAL, { x: 2.3, y: 4.1, w: 1.8, h: 1.8, fill: { color: HEX.coral }, line: { color: HEX.coral }, objectName: 'a3_som' });
  txt(s, [{ text: 'SOM', options: { bold: true, breakLine: true } }, { text: '~€80k', options: { bold: true, breakLine: true } }, { text: 'έτος 3', options: { fontSize: 11 } }], { x: 2.3, y: 4.35, w: 1.8, h: 1.3, fontSize: 16, color: C.background1, align: 'center', valign: 'middle', objectName: 'a3_somt' });
  txt(s, '≈ €0', { x: 6.6, y: 1.6, w: 6, h: 1.1, fontSize: 66, bold: true, color: C.accent1, objectName: 'a4_zero' });
  txt(s, 'κόστος ανά χρήστη: avatar, φωνή και αναγνώριση τρέχουν στο κινητό', { x: 6.6, y: 2.7, w: 6, h: 0.8, fontSize: 18, color: C.text1, objectName: 'a4_zl' });
  const costs = [['Φιλοξενία εφαρμογής', '€0–20 / μήνα'], ['Άδεια GSLW', 'Δωρεάν (CC BY 4.0)'], ['App stores', '€99 / έτος + $25 εφάπαξ'], ['Το πραγματικό κόστος', 'άνθρωποι: developers, Κωφοί νοηματιστές']];
  s.addTable(costs.map((r, i) => [{ text: r[0], options: { bold: i === 3, color: HEX.ink, fill: { color: i === 3 ? 'FBEAE5' : HEX.mist } } }, { text: r[1], options: { bold: i === 3, color: i === 3 ? HEX.coral : HEX.ink, fill: { color: i === 3 ? 'FBEAE5' : HEX.mist } } }]),
    { x: 6.6, y: 3.75, w: 6.1, colW: [2.6, 3.5], rowH: 0.55, fontSize: 15, valign: 'middle', border: { type: 'solid', pt: 2, color: 'FFFFFF' }, margin: 0.1, objectName: 'a5_costs' });
  txt(s, 'Εκτιμήσεις της ομάδας· οι κύκλοι δεν είναι υπό κλίμακα', { x: 6.6, y: 6.15, w: 6.1, h: 0.4, fontSize: 11, color: C.accent6, objectName: 'a5_note' });
  s.addNotes('Μετράμε την αγορά από τους οργανισμούς που πληρώνουν τη μηχανή: περίπου 50 μεγάλοι οργανισμοί στην Ελλάδα, στα 5.000 ευρώ τον χρόνο, δηλαδή 250.000. Σε όλη την ΕΕ περίπου 11 εκατομμύρια. Και επειδή όλα τρέχουν στο κινητό, το κόστος ανά χρήστη είναι σχεδόν μηδέν. Το πραγματικό κόστος είναι οι άνθρωποι.');

  // ---------------------------------------------------------------- 14 Roadmap
  s = add('CONTENT', 'Βιωσιμότητα');
  T(s, 'Από το hackathon στο λανσάρισμα');
  const phases = [
    ['Hackathon', 'Νοε–Δεκ 2026', 'Πρωτότυπο · 15–20 νοήματα GSLW · demo', 'Πύλη 1: οι Κωφοί testers διαβάζουν τα νοήματα'],
    ['Συνδιαμόρφωση', 'Α΄ τρίμηνο 2027', 'Κωφοί testers (ΟΜΚΕ) · 300 επικυρωμένα νοήματα · ΙΕΛ', 'Πύλη 2: στόχος 80% κατανόηση'],
    ['Πιλοτικό', 'Β΄–Γ΄ τρίμηνο 2027', '1 τράπεζα ή πάροχος · 1 δημόσιος φορέας · Παρέα με QR', 'Πύλη 3: ο πελάτης ανανεώνει'],
    ['Λανσάρισμα', 'Δ΄ τρίμηνο 2027 →', 'iOS & Android · πωλήσεις μηχανής · Κύπρος, μετά ΕΕ', ''],
  ];
  phases.forEach(([n, d, w, g], i) => {
    const x = 0.6 + i * 3.05, k = `a${i + 1}`;
    s.addShape(pres.shapes.CHEVRON, { x, y: 1.9, w: 2.95, h: 0.95, fill: { color: i === 0 ? HEX.coral : HEX.plum }, line: { color: 'FFFFFF', width: 2 }, objectName: `${k}_ch` });
    txt(s, n, { x: x + 0.5, y: 1.9, w: 2.1, h: 0.95, fontSize: 18, bold: true, color: C.background1, valign: 'middle', objectName: `${k}_n` });
    txt(s, d, { x: x + 0.1, y: 3.1, w: 2.75, h: 0.4, fontSize: 15, bold: true, color: C.accent1, objectName: `${k}_d` });
    txt(s, w, { x: x + 0.1, y: 3.6, w: 2.7, h: 1.4, fontSize: 16, objectName: `${k}_w` });
    if (g) {
      s.addShape(pres.shapes.DIAMOND, { x: x + 0.1, y: 5.3, w: 0.4, h: 0.4, fill: { color: HEX.sun }, line: { color: HEX.sun }, objectName: `${k}_g` });
      txt(s, g, { x: x + 0.6, y: 5.23, w: 2.25, h: 1.1, fontSize: 14, color: C.accent6, objectName: `${k}_gt` });
    }
  });
  s.addNotes('Ο οδικός χάρτης: μετά το hackathon, συνδιαμόρφωση με Κωφούς και 300 επικυρωμένα νοήματα. Μετά πιλοτικό με έναν οργανισμό και έναν δημόσιο φορέα. Και λανσάρισμα στο τέλος του 2027. Περνάμε σε κάθε φάση μόνο όταν πετύχουμε την πύλη της.');

  // ---------------------------------------------------------------- 15 Close
  pres.addSection({ title: 'Κλείσιμο' });
  s = add('DARK_STATEMENT', 'Κλείσιμο');
  s.addText([{ text: 'Κανείς δεν πρέπει να ξανακούσει «θα σου πω μετά».', options: { fontSize: 44 } }], { placeholder: 'title' });
  txt(s, 'Τι ζητάμε', { x: 0.9, y: 3.35, w: 7, h: 0.5, fontSize: 20, bold: true, color: HEX.sun, objectName: 'a1_ask' });
  const asks = ['Πιλοτικό με Κωφούς φοιτητές μέσω της Μονάδας Προσβασιμότητας του ΕΚΠΑ', 'Κωφούς συνεργάτες για να επικυρώσουν τα νοήματα', 'Συνεργασία με το ΙΕΛ / «Αθηνά» για τη βιβλιοθήκη ΕΝΓ'];
  s.addText(asks.map((a, i) => ({ text: a, options: { bullet: true, breakLine: i < asks.length - 1 } })), { x: 0.9, y: 3.9, w: 7.6, h: 2.0, fontSize: 18, color: 'FFFFFF', paraSpaceAfter: 8, isTextBox: true, margin: 0, valign: 'top', objectName: 'a2_asks' });
  txt(s, 'Ευχαριστούμε!', { x: 0.9, y: 6.1, w: 6, h: 0.7, fontSize: 30, bold: true, color: C.background1, objectName: 'a3_thx' });
  {
    const h = 4.3, w = (h * hero.w) / hero.h;
    s.addImage({ path: IMG('hero_c.png'), x: 12.6 - w, y: 7.5 - h, w, h, objectName: 'a3_hero', altText: 'Το avatar χαιρετά' });
  }
  s.addNotes('Κανείς δεν πρέπει να ξανακούσει «θα σου πω μετά». Ζητάμε ένα πιλοτικό με Κωφούς φοιτητές του ΕΚΠΑ, Κωφούς συνεργάτες για τα νοήματα και συνεργασία με το ΙΕΛ. Ευχαριστούμε.');

  const out = path.join(__dirname, 'FullTable_Pitch.pptx');
  await pres.writeFile({ fileName: out });
  await applyTheme(out, THEME);
  console.log('written', out);
})();
