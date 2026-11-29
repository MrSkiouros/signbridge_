// Νόημα — sign lexicon, Greek → gloss translation and the sign player.
//
// IMPORTANT: the sign movements below are PLACEHOLDERS designed for the
// prototype. They are not validated Greek Sign Language (ΕΝΓ). Every entry
// must be checked by a native ΕΝΓ signer, and ideally replaced with motion
// extracted (e.g. MediaPipe Holistic) from the GSL / SL-ReDu datasets.
// The data format is designed so that swap is a data change, not a code change.
import { SHAPES, cloneShape, ANCHORS } from './avatar.js';

// ---------------------------------------------------------------- DSL
// A hand key: [pos [lat,y,z], shape, F, N]   (lat > 0 = outward on that hand's side)
// A frame: { R, L, t (s to reach), hold (s), face, head }
const P = {
  neutral: [0.1, 1.27, 0.32], high: [0.18, 1.4, 0.35], low: [0.1, 1.14, 0.3],
  chest: [0.0, 1.3, 0.23], spell: [0.13, 1.36, 0.33], ...ANCHORS,
};
const off = (p, dx = 0, dy = 0, dz = 0) => [p[0] + dx, p[1] + dy, p[2] + dz];
const H = (pos, shape, F, N) => ({ pos, shape, F, N });
const f = (R, L, t = 0.28, extra = {}) => ({ R, L, t, ...extra });

const Q = { face: { frown: 1, brow: 0 }, head: { tilt: 0.3 } };       // wh-question face: frown (Koraka 2021)
const YN = { face: { brow: 1 }, head: { nod: -0.25 } };               // yes/no question face (typology, not yet verified for ΕΝΓ)

// ---------------------------------------------------------------- documented conventions
// What the translator does with grammar, and where each rule comes from.
// status: 'enl' = documented for Greek Sign Language in peer-reviewed / academic work,
//         'typ' = common across sign languages (typology), NOT yet confirmed for ΕΝΓ.
export const CONVENTIONS = [
  { id: 'wh-final', status: 'enl', rule: 'Οι ερωτηματικές λέξεις (ΤΙ, ΠΟΙΟΣ, ΠΟΥ, ΓΙΑΤΙ…) μπαίνουν στο τέλος της πρότασης.',
    source: 'Koraka, M. (2021). On word order in Greek Sign Language. FEAST 4:113–126. doi:10.31009/FEAST.i4.09' },
  { id: 'wh-face', status: 'enl', rule: 'Στις ερωτήσεις ΤΙ/ΠΟΙΟΣ/ΠΟΥ: συνοφρυωμένο πρόσωπο και κίνηση κεφαλιού δεξιά-αριστερά πάνω στο ερωτηματικό νόημα.',
    source: 'Koraka (2021), ενότητα για μη χειρομορφικούς δείκτες στις ερωτήσεις' },
  { id: 'neg-post', status: 'enl', rule: 'Η άρνηση (ΟΧΙ/ΔΕΝ) μπαίνει μετά το ρήμα, και το κούνημα κεφαλιού συνοδεύει το κατηγόρημα.',
    source: 'Antzakas, K. (2006). Aspects of morphology and syntax of negation in Greek Sign Language. PhD, City University London' },
  { id: 'neg-nmm', status: 'enl', rule: 'Η άρνηση μπορεί να δηλωθεί και μόνο με κίνηση κεφαλιού, χωρίς χειρονομία.',
    source: 'Antzakas (2006)' },
  { id: 'yn-brow', status: 'typ', rule: 'Στις ερωτήσεις ναι/όχι: ανασηκωμένα φρύδια σε όλη την πρόταση.',
    source: 'Zeshan, U. (ed.) (2006). Interrogative and Negative Constructions in Sign Languages. Ishara Press · ΕΚΚΡΕΜΕΙ επιβεβαίωση για ΕΝΓ' },
  { id: 'time-first', status: 'typ', rule: 'Οι χρονικές εκφράσεις (ΑΥΡΙΟ, ΣΗΜΕΡΑ…) μπαίνουν πρώτες.',
    source: 'Τυπολογία νοηματικών γλωσσών · ΕΚΚΡΕΜΕΙ επιβεβαίωση για ΕΝΓ' },
  { id: 'mouthing', status: 'typ', rule: 'Το avatar αρθρώνει τη λέξη με τα χείλη όσο κάνει το νόημα.',
    source: 'SignGram Blueprint (Quer κ.ά., 2017), ενότητα Mouthings' },
];
export const NOT_YET = 'Δεν εφαρμόζεται ακόμα: σειρά SOV/SVO ανάλογα με το είδος του ρήματος (Koraka 2021), συμφωνία ρημάτων στο χώρο, ταξινομητές (classifiers).';
const SMILE = { face: { smile: 1 } };

// Non-dominant hand "base" used by two-handed signs
const baseFlatUp = H([0.06, 1.22, 0.3], 'flat', 'fwd', 'up');
const baseFist = H([0.04, 1.2, 0.3], 'S', 'in', 'down');

export const LEXICON = {
  'ΓΕΙΑ': { words: ['γεια', 'γειασου', 'γειασας', 'χαιρετε', 'χαιρε', 'αντιο'], frames: [
    f(H([0.25, 1.64, 0.2], 'flat', 'up', 'fwd'), null, 0.3, SMILE),
    f(H([0.3, 1.65, 0.22], 'flat', ['up', 'out'], 'fwd'), null, 0.16, SMILE),
    f(H([0.23, 1.65, 0.22], 'flat', ['up', 'in'], 'fwd'), null, 0.16, SMILE),
    f(H([0.29, 1.65, 0.22], 'flat', ['up', 'out'], 'fwd'), null, 0.16, SMILE)] },
  'ΚΑΛΗΜΕΡΑ': { words: ['καλημερα'], frames: [
    f(H(P.chin, 'flat', 'up', 'back'), null, 0.3, SMILE),
    f(H([0.16, 1.55, 0.36], 'open5', 'up', 'fwd'), null, 0.35, SMILE)] },
  'ΚΑΛΗΣΠΕΡΑ': { words: ['καλησπερα', 'καληνυχτα'], frames: [
    f(H(P.chin, 'flat', 'up', 'back'), null, 0.3),
    f(H([0.16, 1.2, 0.34], 'open5', 'fwd', 'down'), null, 0.35)] },
  'ΕΥΧΑΡΙΣΤΩ': { words: ['ευχαριστω', 'ευχαριστουμε', 'ευχαριστω πολυ', 'merci', 'μερσι'], frames: [
    f(H(P.chin, 'flat', 'up', 'back'), null, 0.3, SMILE),
    f(H([0.07, 1.3, 0.36], 'flat', 'fwd', 'up'), null, 0.3, { face: { smile: 1 }, head: { nod: 0.4 } })] },
  'ΠΑΡΑΚΑΛΩ': { words: ['παρακαλω'], frames: [
    f(H(P.chest, 'flat', ['up', 'in'], 'back'), null, 0.28),
    f(H(off(P.chest, 0.04, 0.03), 'flat', ['up', 'in'], 'back'), null, 0.16),
    f(H(off(P.chest, 0.0, 0.06), 'flat', ['up', 'in'], 'back'), null, 0.16),
    f(H(off(P.chest, -0.04, 0.03), 'flat', ['up', 'in'], 'back'), null, 0.16)] },
  'ΣΥΓΓΝΩΜΗ': { words: ['συγγνωμη', 'συγνωμη', 'συγχωρεστε', 'συγχωρα'], frames: [
    f(H(P.chest, 'S', 'up', 'back'), null, 0.28, { face: { frown: 0.6, smile: 0 } }),
    f(H(off(P.chest, 0.04, 0.03), 'S', 'up', 'back'), null, 0.16),
    f(H(off(P.chest, 0, 0.06), 'S', 'up', 'back'), null, 0.16),
    f(H(off(P.chest, -0.04, 0.03), 'S', 'up', 'back'), null, 0.16)] },
  'ΝΑΙ': { words: ['ναι', 'μαλιστα', 'σωστα', 'βεβαια', 'βεβαιως'], frames: [
    f(H(P.neutral, 'S', 'up', 'fwd'), null, 0.22, { head: { nod: 0.6 } }),
    f(H(off(P.neutral, 0, -0.03, 0.02), 'S', 'fwd', 'down'), null, 0.14, { head: { nod: -0.1 } }),
    f(H(P.neutral, 'S', 'up', 'fwd'), null, 0.14, { head: { nod: 0.6 } }),
    f(H(off(P.neutral, 0, -0.03, 0.02), 'S', 'fwd', 'down'), null, 0.14)] },
  'ΟΧΙ': { words: ['οχι', 'μη', 'δεν', 'μην'], frames: [
    f(H(P.high, 'point', 'up', 'fwd'), null, 0.22, { head: { shake: 0.6 } }),
    f(H(off(P.high, 0.06), 'point', 'up', 'fwd'), null, 0.14, { head: { shake: -0.6 } }),
    f(H(off(P.high, -0.03), 'point', 'up', 'fwd'), null, 0.14, { head: { shake: 0.6 } }),
    f(H(off(P.high, 0.05), 'point', 'up', 'fwd'), null, 0.14, { head: { shake: 0 } })] },
  'ΕΓΩ': { words: ['εγω', 'μου', 'με', 'εμενα'], frames: [
    f(H([0.03, 1.3, 0.3], 'point', 'back', 'in'), null, 0.24),
    f(H([0.03, 1.3, 0.26], 'point', 'back', 'in'), null, 0.12)] },
  'ΕΣΥ': { words: ['εσυ', 'σου', 'εσενα', 'εσεις', 'σας'], frames: [
    f(H([0.08, 1.33, 0.36], 'point', 'fwd', 'down'), null, 0.24),
    f(H([0.08, 1.33, 0.41], 'point', 'fwd', 'down'), null, 0.12)] },
  'ΑΥΤΟΣ': { words: ['αυτος', 'αυτη', 'αυτο', 'αυτοι', 'αυτα'], frames: [
    f(H([0.2, 1.3, 0.34], 'point', ['fwd', 'out'], 'down'), null, 0.24),
    f(H([0.22, 1.3, 0.38], 'point', ['fwd', 'out'], 'down'), null, 0.12)] },
  'ΕΜΕΙΣ': { words: ['εμεις', 'μας'], frames: [
    f(H([0.12, 1.3, 0.24], 'point', 'back', 'in'), null, 0.24),
    f(H([-0.04, 1.3, 0.24], 'point', 'back', 'in'), null, 0.3)] },
  'ΦΙΛΟΣ': { words: ['φιλος', 'φιλη', 'φιλοι', 'φιλες', 'φιλε', 'φιλαρακι', 'κολλητος', 'κολλητη'], frames: [
    f(H([0.07, 1.3, 0.32], 'point', 'in', 'down'), H([0.07, 1.33, 0.32], 'point', 'in', 'up'), 0.28, SMILE),
    f(H([0.02, 1.3, 0.32], 'point', 'in', 'down'), H([0.02, 1.33, 0.32], 'point', 'in', 'up'), 0.18, SMILE),
    f(H([0.07, 1.3, 0.32], 'point', 'in', 'down'), H([0.07, 1.33, 0.32], 'point', 'in', 'up'), 0.16, SMILE),
    f(H([0.02, 1.3, 0.32], 'point', 'in', 'down'), H([0.02, 1.33, 0.32], 'point', 'in', 'up'), 0.16, SMILE)] },
  'ΠΑΡΕΑ': { words: ['παρεα', 'ομαδα', 'ολοι', 'ολες'], frames: [
    f(H([0.14, 1.3, 0.3], 'open5', 'up', 'fwd'), H([0.14, 1.3, 0.3], 'open5', 'up', 'fwd'), 0.28),
    f(H([0.06, 1.3, 0.4], 'open5', 'up', 'in'), H([0.06, 1.3, 0.4], 'open5', 'up', 'in'), 0.35)] },
  'ΠΗΓΑΙΝΩ': { words: ['παω', 'πας', 'παει', 'παμε', 'πατε', 'πανε', 'πηγαινω', 'πηγαινεις', 'πηγαινουμε', 'πηγα', 'πηγαμε', 'φευγω', 'φευγουμε'], frames: [
    f(H([0.08, 1.3, 0.24], 'point', 'fwd', 'in'), null, 0.22),
    f(H([0.15, 1.34, 0.46], 'point', 'fwd', 'in'), null, 0.3)] },
  'ΕΡΧΟΜΑΙ': { words: ['ερχομαι', 'ερχεσαι', 'ερχεται', 'ερχομαστε', 'ελα', 'ελατε', 'ηρθα', 'ηρθες'], frames: [
    f(H([0.15, 1.34, 0.46], 'point', 'back', 'in'), null, 0.22),
    f(H([0.06, 1.3, 0.25], 'point', 'back', 'in'), null, 0.3)] },
  'ΣΙΝΕΜΑ': { words: ['σινεμα', 'κινηματογραφο', 'κινηματογραφος', 'ταινια', 'ταινιες'], frames: [
    f(H([0.0, 1.38, 0.33], 'open5', 'up', 'back'), H([0.02, 1.36, 0.31], 'flat', 'up', 'fwd'), 0.3),
    f(H([0.03, 1.38, 0.33], 'open5', ['up', 'out'], 'back'), H([0.02, 1.36, 0.31], 'flat', 'up', 'fwd'), 0.14),
    f(H([-0.01, 1.38, 0.33], 'open5', ['up', 'in'], 'back'), H([0.02, 1.36, 0.31], 'flat', 'up', 'fwd'), 0.14),
    f(H([0.03, 1.38, 0.33], 'open5', ['up', 'out'], 'back'), H([0.02, 1.36, 0.31], 'flat', 'up', 'fwd'), 0.14)] },
  'ΣΑΒΒΑΤΟ': { words: ['σαββατο', 'σαββατοκυριακο'], frames: [
    f(H(P.neutral, 'S', 'up', 'fwd'), null, 0.24),
    f(H(off(P.neutral, 0.04, 0.04), 'S', 'up', 'fwd'), null, 0.16),
    f(H(off(P.neutral, 0, 0.08), 'S', 'up', 'fwd'), null, 0.16),
    f(H(off(P.neutral, -0.04, 0.04), 'S', 'up', 'fwd'), null, 0.16)] },
  'ΚΥΡΙΑΚΗ': { words: ['κυριακη'], frames: [
    f(H(P.high, 'flat', 'up', 'fwd'), H(P.high, 'flat', 'up', 'fwd'), 0.28),
    f(H(off(P.high, 0.05, -0.03), 'flat', 'up', 'fwd'), H(off(P.high, 0.05, -0.03), 'flat', 'up', 'fwd'), 0.2),
    f(H(P.high, 'flat', 'up', 'fwd'), H(P.high, 'flat', 'up', 'fwd'), 0.2)] },
  'ΤΙ': { q: true, words: ['τι'], frames: [
    f(H([0.15, 1.22, 0.3], 'open5', 'fwd', 'up'), H([0.15, 1.22, 0.3], 'open5', 'fwd', 'up'), 0.26, Q),
    f(H([0.19, 1.22, 0.3], 'open5', ['fwd', 'out'], 'up'), H([0.19, 1.22, 0.3], 'open5', ['fwd', 'out'], 'up'), 0.15, Q),
    f(H([0.14, 1.22, 0.3], 'open5', 'fwd', 'up'), H([0.14, 1.22, 0.3], 'open5', 'fwd', 'up'), 0.15, Q)] },
  'ΠΟΥ': { q: true, words: ['που'], frames: [
    f(H(P.high, 'point', 'up', 'fwd'), null, 0.22, Q),
    f(H(off(P.high, 0.05), 'point', ['up', 'out'], 'fwd'), null, 0.14, Q),
    f(H(off(P.high, -0.02), 'point', ['up', 'in'], 'fwd'), null, 0.14, Q),
    f(H(off(P.high, 0.05), 'point', ['up', 'out'], 'fwd'), null, 0.14, Q)] },
  'ΠΟΤΕ': { q: true, words: ['ποτε'], frames: [
    f(H(P.neutral, 'point', 'fwd', 'down'), baseFist, 0.24, Q),
    f(H(off(P.neutral, -0.06, -0.03), 'point', 'fwd', 'down'), baseFist, 0.2, Q),
    f(H([0.0, 1.25, 0.3], 'point', 'down', 'back'), baseFist, 0.18, Q)] },
  'ΠΩΣ': { q: true, words: ['πως'], frames: [
    f(H([0.05, 1.27, 0.3], 'bent', 'fwd', 'down'), H([0.05, 1.27, 0.3], 'bent', 'fwd', 'down'), 0.26, Q),
    f(H([0.1, 1.27, 0.34], 'bent', 'fwd', 'up'), H([0.1, 1.27, 0.34], 'bent', 'fwd', 'up'), 0.3, Q)] },
  'ΓΙΑΤΙ': { q: true, words: ['γιατι', 'γιατιι'], frames: [
    f(H(P.forehead, 'flat', ['up', 'in'], 'back'), null, 0.26, Q),
    f(H([0.18, 1.55, 0.36], 'Y', 'up', 'fwd'), null, 0.28, Q)] },
  'ΠΟΙΟΣ': { q: true, words: ['ποιος', 'ποια', 'ποιο', 'ποιοι', 'ποιες', 'ποιον'], frames: [
    f(H(off(P.mouth, 0.02, -0.02, 0.06), 'point', 'up', 'back'), null, 0.24, Q),
    f(H(off(P.mouth, 0.05, -0.0, 0.08), 'point', 'up', 'back'), null, 0.14, Q),
    f(H(off(P.mouth, 0.02, -0.02, 0.06), 'point', 'up', 'back'), null, 0.14, Q)] },
  'ΩΡΑ': { words: ['ωρα', 'ωρες', 'ρολοι'], frames: [
    f(H([0.02, 1.3, 0.32], 'point', 'down', 'back'), baseFist, 0.26),
    f(H([0.02, 1.25, 0.31], 'point', 'down', 'back'), baseFist, 0.12),
    f(H([0.02, 1.3, 0.32], 'point', 'down', 'back'), baseFist, 0.12),
    f(H([0.02, 1.25, 0.31], 'point', 'down', 'back'), baseFist, 0.12)] },
  'ΚΑΦΕΣ': { words: ['καφε', 'καφες', 'καφεδακι', 'καφεδες', 'πινω', 'πιουμε', 'ποτο'], frames: [
    f(H([0.06, 1.42, 0.33], 'C', 'fwd', 'in'), null, 0.26),
    f(H(off(P.mouth, 0.03, -0.05, 0.03), 'C', ['fwd', 'up'], 'in'), null, 0.24),
    f(H([0.06, 1.42, 0.33], 'C', 'fwd', 'in'), null, 0.2)] },
  'ΝΕΡΟ': { words: ['νερο', 'νερα'], frames: [
    f(H(off(P.chin, 0.0, 0.0, 0.03), 'W', 'up', 'in'), null, 0.26),
    f(H(off(P.chin, 0.0, 0.0, 0.0), 'W', 'up', 'in'), null, 0.12),
    f(H(off(P.chin, 0.0, 0.0, 0.03), 'W', 'up', 'in'), null, 0.12),
    f(H(off(P.chin, 0.0, 0.0, 0.0), 'W', 'up', 'in'), null, 0.12)] },
  'ΦΑΓΗΤΟ': { words: ['φαγητο', 'φαι', 'τρωω', 'τρως', 'τρωμε', 'φαμε', 'φαγαμε', 'πεινω', 'πειναω', 'πεινας'], frames: [
    f(H(off(P.mouth, 0.02, -0.02, 0.1), 'O', 'back', 'down'), null, 0.26),
    f(H(off(P.mouth, 0.02, -0.02, 0.06), 'O', 'back', 'down'), null, 0.12, { face: { open: 0.7 } }),
    f(H(off(P.mouth, 0.02, -0.02, 0.1), 'O', 'back', 'down'), null, 0.12, { face: { open: 0 } }),
    f(H(off(P.mouth, 0.02, -0.02, 0.06), 'O', 'back', 'down'), null, 0.12, { face: { open: 0.7 } })] },
  'ΣΠΙΤΙ': { words: ['σπιτι', 'σπιτια', 'σπιτακι'], frames: [
    f(H([0.08, 1.42, 0.34], 'flat', ['up', 'in'], ['down', 'in']), H([0.08, 1.42, 0.34], 'flat', ['up', 'in'], ['down', 'in']), 0.3),
    f(H([0.13, 1.36, 0.3], 'flat', 'up', 'in'), H([0.13, 1.36, 0.3], 'flat', 'up', 'in'), 0.25),
    f(H([0.13, 1.24, 0.3], 'flat', 'up', 'in'), H([0.13, 1.24, 0.3], 'flat', 'up', 'in'), 0.22)] },
  'ΣΧΟΛΕΙΟ': { words: ['σχολειο', 'σχολη', 'πανεπιστημιο', 'ταξη', 'μαθημα', 'μαθηματα', 'σχολεια'], frames: [
    f(H([0.05, 1.34, 0.3], 'flat', 'fwd', 'down'), baseFlatUp, 0.28),
    f(H([0.05, 1.255, 0.3], 'flat', 'fwd', 'down'), baseFlatUp, 0.12),
    f(H([0.05, 1.33, 0.3], 'flat', 'fwd', 'down'), baseFlatUp, 0.12),
    f(H([0.05, 1.255, 0.3], 'flat', 'fwd', 'down'), baseFlatUp, 0.12)] },
  'ΔΟΥΛΕΙΑ': { words: ['δουλεια', 'δουλευω', 'δουλευεις', 'δουλευει', 'εργασια', 'γραφειο', 'δουλειες'], frames: [
    f(H([0.03, 1.3, 0.3], 'S', 'fwd', 'down'), H([0.05, 1.2, 0.3], 'S', 'fwd', 'down'), 0.28),
    f(H([0.03, 1.245, 0.3], 'S', 'fwd', 'down'), H([0.05, 1.2, 0.3], 'S', 'fwd', 'down'), 0.12),
    f(H([0.03, 1.3, 0.3], 'S', 'fwd', 'down'), H([0.05, 1.2, 0.3], 'S', 'fwd', 'down'), 0.12),
    f(H([0.03, 1.245, 0.3], 'S', 'fwd', 'down'), H([0.05, 1.2, 0.3], 'S', 'fwd', 'down'), 0.12)] },
  'ΑΓΑΠΩ': { words: ['αγαπω', 'αγαπας', 'αγαπαει', 'αγαπη', 'σαγαπω'], frames: [
    f(H([-0.05, 1.31, 0.22], 'S', 'up', 'back'), H([-0.05, 1.29, 0.24], 'S', 'up', 'back'), 0.34, { face: { smile: 1 }, head: { tilt: 0.4 } }),
    f(H([-0.05, 1.31, 0.21], 'S', 'up', 'back'), H([-0.05, 1.29, 0.23], 'S', 'up', 'back'), 0.3, { face: { smile: 1 } })] },
  'ΚΑΛΑ': { words: ['καλα', 'καλο', 'καλη', 'καλος', 'τελεια', 'ωραια', 'ωραιο', 'ωραιος', 'ωραια', 'μπραβο', 'σουπερ', 'τελειο'], frames: [
    f(H([0.1, 1.33, 0.3], 'good', 'fwd', 'in'), null, 0.26, SMILE),
    f(H([0.1, 1.35, 0.36], 'good', 'fwd', 'in'), null, 0.18, { face: { smile: 1 }, head: { nod: 0.3 } })] },
  'ΑΣΧΗΜΑ': { words: ['ασχημα', 'ασχημο', 'χαλια', 'κακο', 'κακα', 'κακος'], frames: [
    f(H([0.1, 1.3, 0.3], 'good', 'fwd', 'out'), null, 0.26, { face: { frown: 0.8, smile: 0 } }),
    f(H([0.1, 1.25, 0.34], 'good', 'fwd', 'out'), null, 0.18, { face: { frown: 0.8, smile: 0 } })] },
  'ΒΟΗΘΕΙΑ': { words: ['βοηθεια', 'βοηθας', 'βοηθησεις', 'βοηθηστε', 'βοηθω', 'βοηθα'], frames: [
    f(H([0.05, 1.26, 0.3], 'good', 'fwd', 'in'), baseFlatUp, 0.28),
    f(H([0.05, 1.36, 0.32], 'good', 'fwd', 'in'), H([0.06, 1.32, 0.32], 'flat', 'fwd', 'up'), 0.3)] },
  'ΑΥΡΙΟ': { words: ['αυριο'], frames: [
    f(H(P.cheek, 'good', 'fwd', 'in'), null, 0.26),
    f(H([0.16, 1.5, 0.34], 'good', 'fwd', 'in'), null, 0.26)] },
  'ΧΘΕΣ': { words: ['χθες', 'χτες', 'προχθες'], frames: [
    f(H(P.cheek, 'good', 'fwd', 'in'), null, 0.26),
    f(H([0.21, 1.56, 0.03], 'good', 'back', 'in'), null, 0.26)] },
  'ΣΗΜΕΡΑ': { words: ['σημερα', 'αποψε', 'σημερινο'], frames: [
    f(H([0.12, 1.32, 0.3], 'flat', 'fwd', 'up'), H([0.12, 1.32, 0.3], 'flat', 'fwd', 'up'), 0.26),
    f(H([0.12, 1.22, 0.3], 'flat', 'fwd', 'up'), H([0.12, 1.22, 0.3], 'flat', 'fwd', 'up'), 0.2)] },
  'ΤΩΡΑ': { words: ['τωρα', 'αμεσως', 'γρηγορα'], frames: [
    f(H([0.12, 1.32, 0.3], 'Y', 'fwd', 'up'), H([0.12, 1.32, 0.3], 'Y', 'fwd', 'up'), 0.24),
    f(H([0.12, 1.22, 0.3], 'Y', 'fwd', 'up'), H([0.12, 1.22, 0.3], 'Y', 'fwd', 'up'), 0.18)] },
  'ΜΕΤΑ': { words: ['μετα', 'αργοτερα', 'επειτα', 'μετς'], frames: [
    f(H(P.neutral, 'flat', 'up', 'fwd'), null, 0.24),
    f(H(off(P.neutral, 0.02, -0.02, 0.1), 'flat', 'fwd', 'down'), null, 0.24)] },
  'ΘΕΛΩ': { words: ['θελω', 'θελεις', 'θελει', 'θελουμε', 'θελετε', 'θελουν', 'ηθελα', 'θελα'], frames: [
    f(H([0.14, 1.25, 0.4], 'claw', 'fwd', 'up'), H([0.14, 1.25, 0.4], 'claw', 'fwd', 'up'), 0.26),
    f(H([0.12, 1.25, 0.28], 'claw', 'fwd', 'up'), H([0.12, 1.25, 0.28], 'claw', 'fwd', 'up'), 0.24)] },
  'ΜΠΟΡΩ': { words: ['μπορω', 'μπορεις', 'μπορει', 'μπορουμε', 'μπορειτε', 'μπορουν'], frames: [
    f(H([0.12, 1.32, 0.3], 'S', 'fwd', 'down'), H([0.12, 1.32, 0.3], 'S', 'fwd', 'down'), 0.26),
    f(H([0.12, 1.22, 0.3], 'S', 'fwd', 'down'), H([0.12, 1.22, 0.3], 'S', 'fwd', 'down'), 0.18)] },
  'ΞΕΡΩ': { words: ['ξερω', 'ξερεις', 'ξερει', 'ξερουμε', 'γνωριζω', 'καταλαβαινω', 'καταλαβες', 'καταλαβα'], frames: [
    f(H(off(P.temple, 0.04, -0.02, 0.04), 'flat', ['up', 'in'], ['back', 'in']), null, 0.26),
    f(H(off(P.temple, 0.01, -0.02, 0.02), 'flat', ['up', 'in'], ['back', 'in']), null, 0.14),
    f(H(off(P.temple, 0.04, -0.02, 0.04), 'flat', ['up', 'in'], ['back', 'in']), null, 0.14)] },
  'ΟΝΟΜΑ': { words: ['ονομα', 'ονομαζομαι', 'λεγομαι', 'λενε', 'ονοματα'], frames: [
    f(H([0.03, 1.33, 0.3], 'V', 'in', 'back'), H([0.06, 1.3, 0.31], 'V', 'in', 'back'), 0.28),
    f(H([0.03, 1.31, 0.3], 'V', 'in', 'back'), H([0.06, 1.3, 0.31], 'V', 'in', 'back'), 0.12),
    f(H([0.03, 1.33, 0.3], 'V', 'in', 'back'), H([0.06, 1.3, 0.31], 'V', 'in', 'back'), 0.12),
    f(H([0.03, 1.31, 0.3], 'V', 'in', 'back'), H([0.06, 1.3, 0.31], 'V', 'in', 'back'), 0.12)] },
  'ΓΙΑΤΡΟΣ': { words: ['γιατρος', 'γιατρο', 'γιατρου', 'νοσοκομειο', 'ιατρειο', 'γιατρε'], frames: [
    f(H([0.02, 1.27, 0.32], 'V', 'down', 'back'), H([0.04, 1.2, 0.3], 'S', 'in', 'up'), 0.28),
    f(H([0.02, 1.235, 0.31], 'V', 'down', 'back'), H([0.04, 1.2, 0.3], 'S', 'in', 'up'), 0.12),
    f(H([0.02, 1.27, 0.32], 'V', 'down', 'back'), H([0.04, 1.2, 0.3], 'S', 'in', 'up'), 0.12)] },
  'ΦΑΡΜΑΚΟ': { words: ['φαρμακο', 'φαρμακα', 'χαπι', 'χαπια', 'φαρμακειο'], frames: [
    f(H([0.04, 1.27, 0.31], 'point', 'down', 'back'), baseFlatUp, 0.28),
    f(H([0.07, 1.27, 0.3], 'point', 'down', 'back'), baseFlatUp, 0.15),
    f(H([0.04, 1.27, 0.33], 'point', 'down', 'back'), baseFlatUp, 0.15),
    f(H([0.01, 1.27, 0.3], 'point', 'down', 'back'), baseFlatUp, 0.15)] },
  'ΛΕΩΦΟΡΕΙΟ': { words: ['λεωφορειο', 'λεωφορεια', 'μετρο', 'τρενο', 'ταξι', 'αυτοκινητο', 'αμαξι'], frames: [
    f(H([0.14, 1.32, 0.32], 'C', 'up', 'in'), H([0.14, 1.32, 0.32], 'C', 'up', 'in'), 0.28),
    f(H([0.12, 1.36, 0.32], 'C', ['up', 'in'], 'in'), H([0.15, 1.28, 0.32], 'C', ['up', 'out'], 'in'), 0.2),
    f(H([0.15, 1.28, 0.32], 'C', ['up', 'out'], 'in'), H([0.12, 1.36, 0.32], 'C', ['up', 'in'], 'in'), 0.22)] },
  'ΣΤΑΣΗ': { words: ['σταση', 'σταματα', 'σταματαω', 'σταματησε', 'σταματαμε', 'στοπ', 'περιμενε', 'περιμενω'], frames: [
    f(H([0.04, 1.4, 0.3], 'flat', 'fwd', 'in'), baseFlatUp, 0.26),
    f(H([0.04, 1.255, 0.3], 'flat', 'fwd', 'in'), baseFlatUp, 0.14)] },
  'ΚΩΦΟΣ': { words: ['κωφος', 'κωφη', 'κωφοι', 'κουφος', 'κουφη', 'βαρηκοος', 'βαρηκοη'], frames: [
    f(H(off(P.ear, 0.07, -0.01, 0.03), 'point', 'in', 'back'), null, 0.26),
    f(H(off(P.mouth, 0.03, -0.03, 0.1), 'point', ['back', 'in'], 'in'), null, 0.24)] },
  'ΑΚΟΥΩ': { words: ['ακουω', 'ακους', 'ακουει', 'ακουστε', 'ακουσε', 'ακουσα'], frames: [
    f(H(off(P.ear, 0.04, 0, 0.04), 'C', 'up', 'in'), null, 0.3),
    f(H(off(P.ear, 0.02, 0, 0.03), 'C', 'up', 'in'), null, 0.2)] },
  'ΜΙΛΑΩ': { words: ['μιλαω', 'μιλας', 'μιλαει', 'μιλαμε', 'λεω', 'λες', 'λεει', 'ειπα', 'ειπες', 'ειπε', 'πες', 'συζητηση', 'κουβεντα'], frames: [
    f(H(off(P.mouth, 0.02, 0, 0.03), 'point', 'fwd', 'down'), null, 0.24),
    f(H(off(P.mouth, 0.05, -0.03, 0.17), 'point', 'fwd', 'down'), null, 0.22)] },
  'ΕΝΤΑΞΕΙ': { words: ['ενταξει', 'οκ', 'οκει', 'ok', 'okay'], frames: [
    f(H(P.neutral, 'F', 'up', 'fwd'), null, 0.26, SMILE),
    f(H(off(P.neutral, 0, 0.02, 0.04), 'F', 'up', 'fwd'), null, 0.16, SMILE)] },
};

// numbers 0–5 by finger count
const NUM = { '0': 'O', '1': 'point', '2': 'V', '3': 'W', '4': 'four', '5': 'open5' };
const NUMWORDS = { 'μηδεν': '0', 'δυο': '2', 'τρια': '3', 'τρεις': '3', 'τεσσερα': '4', 'τεσσερις': '4', 'πεντε': '5' };
for (const [d, sh] of Object.entries(NUM)) {
  LEXICON[d] = { num: true, words: [], frames: [f(H(P.high, sh, 'up', 'fwd'), null, 0.24), f(H(off(P.high, 0, 0, 0.03), sh, 'up', 'fwd'), null, 0.22)] };
}
for (const [w, d] of Object.entries(NUMWORDS)) LEXICON[d].words.push(w);

// Greek letters → placeholder handshape (NOT the real ΕΝΓ fingerspelling alphabet)
const LETTER_SHAPE = {
  α: ['fist', 'fwd'], β: ['flat', 'fwd'], γ: ['L', 'fwd'], δ: ['point', 'in'], ε: ['bent', 'fwd'], ζ: ['point', 'down'],
  η: ['V', 'in'], θ: ['O', 'in'], ι: ['I', 'fwd'], κ: ['V', 'fwd'], λ: ['L', 'in'], μ: ['W', 'down'], ν: ['V', 'down'],
  ξ: ['claw', 'fwd'], ο: ['O', 'fwd'], π: ['four', 'down'], ρ: ['F', 'fwd'], σ: ['S', 'fwd'], τ: ['point', 'fwd'],
  υ: ['Y', 'fwd'], φ: ['F', 'in'], χ: ['claw', 'in'], ψ: ['W', 'fwd'], ω: ['C', 'fwd'],
};

// ---------------------------------------------------------------- text → gloss
export function normalise(w) {
  return w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ς/g, 'σ').replace(/[^a-zα-ω0-9]/g, '');
}
const STOP = new Set(['ο', 'η', 'το', 'οι', 'τα', 'τον', 'την', 'τη', 'των', 'στο', 'στη', 'στην', 'στον', 'στα', 'στις', 'στους', 'στου', 'στης',
  'να', 'θα', 'και', 'κι', 'με', 'για', 'απο', 'ειναι', 'ειμαι', 'εισαι', 'ειμαστε', 'ειστε', 'ηταν', 'ενα', 'μια', 'ενας', 'ενος', 'μιας', 'ας',
  'α', 'ε', 'ρε', 'σε', 'του', 'της', 'τους', 'λοιπον', 'δηλαδη', 'ποσο', 'πολυ', 'λιγο', 'που', 'αν', 'οτι', 'πως', 'ως', 'ειχα', 'εχει', 'εχω']);
// words that are stop-words in statements but questions when they lead
const KEEP_IF_QUESTION = new Set(['που', 'πως']);
const INDEX = new Map();
for (const [g, e] of Object.entries(LEXICON)) for (const w of e.words) INDEX.set(normalise(w), g);
// multi-word expressions (checked first)
const MWE = [['γεια σου', 'ΓΕΙΑ'], ['γεια σας', 'ΓΕΙΑ'], ['τι κανεις', 'ΤΙ-ΚΑΝΕΙΣ'], ['τι καντε', 'ΤΙ-ΚΑΝΕΙΣ'], ['τι γινεται', 'ΤΙ-ΚΑΝΕΙΣ'], ['καλη ορεξη', 'ΦΑΓΗΤΟ']];
LEXICON['ΤΙ-ΚΑΝΕΙΣ'] = { q: true, words: [], frames: [...LEXICON['ΚΑΛΑ'].frames.map((x) => ({ ...x, ...YN })), ...LEXICON['ΕΣΥ'].frames.map((x) => ({ ...x, ...YN }))] };
const TIME = new Set(['ΣΗΜΕΡΑ', 'ΑΥΡΙΟ', 'ΧΘΕΣ', 'ΤΩΡΑ', 'ΜΕΤΑ', 'ΣΑΒΒΑΤΟ', 'ΚΥΡΙΑΚΗ']);

// Validated signs (from a dataset such as GSL/GSLW) are the standard: once any are
// loaded, words without a validated sign are fingerspelled instead of using a sample.
export const LEX_OPTS = { validOnly: true };
let nValid = 0;
export const validCount = () => nValid;
const useSign = (g) => !LEX_OPTS.validOnly || !nValid || !!LEXICON[g]?.validated || !!LEXICON[g]?.num;

function lookup(n) {
  if (INDEX.has(n)) return INDEX.get(n);
  if (NUMWORDS[n]) return NUMWORDS[n];
  // light stemming: strip common Greek endings, then compare
  for (const suf of ['ουμε', 'ετε', 'ουν', 'εις', 'ει', 'ες', 'ας', 'ος', 'ου', 'α', 'η', 'ο', 'ι', 'ω', 'σ']) {
    if (n.length > suf.length + 3 && n.endsWith(suf)) {
      const stem = n.slice(0, -suf.length);
      for (const [w, g] of INDEX) if (w.length > 3 && w.startsWith(stem) && w.length - stem.length <= 4) return g;
    }
  }
  return null;
}

// Translate a chunk of committed words into sign tokens.
// token: { gloss, word (original), wid (word id), kind: 'sign'|'spell'|'num' }
export function toTokens(words, { question = false, reorder = false } = {}) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const n = normalise(w.text);
    if (!n) continue;
    // multi-word expressions
    let hit = null;
    for (const [phrase, g] of MWE) {
      const parts = phrase.split(' ');
      if (parts.every((p, k) => words[i + k] && normalise(words[i + k].text) === p)) { hit = [g, parts.length]; break; }
    }
    if (hit && useSign(hit[0])) { out.push({ gloss: hit[0], word: words.slice(i, i + hit[1]).map((x) => x.text).join(' '), wid: w.id, kind: 'sign' }); i += hit[1] - 1; continue; }
    if (/^\d+$/.test(n)) { for (const d of n) if (LEXICON[d]) out.push({ gloss: d, word: w.text, wid: w.id, kind: 'num' }); continue; }
    const isQ = KEEP_IF_QUESTION.has(n) && (question || i === 0);
    if (STOP.has(n) && !isQ) continue;
    const g = isQ ? (n === 'που' ? 'ΠΟΥ' : 'ΠΩΣ') : lookup(n);
    if (g && useSign(g)) out.push({ gloss: g, word: w.text, wid: w.id, kind: LEXICON[g]?.num ? 'num' : 'sign' });
    else out.push({ gloss: n.toUpperCase(), word: w.text, wid: w.id, kind: 'spell', letters: [...n].filter((c) => LETTER_SHAPE[c]) });
  }
  if (reorder) {
    // Rules from CONVENTIONS above (each tagged with its source):
    // time first (typ), negation after the predicate (Antzakas 2006), wh-signs last (Koraka 2021).
    const isNeg = (t) => t.gloss === 'ΟΧΙ' && ['δεν', 'μη', 'μην'].includes(normalise(t.word));
    const time = out.filter((t) => TIME.has(t.gloss));
    const wh = out.filter((t) => LEXICON[t.gloss]?.q && !TIME.has(t.gloss));
    const neg = out.filter(isNeg);
    const rest = out.filter((t) => !time.includes(t) && !wh.includes(t) && !neg.includes(t));
    // non-manual markers spread over the clause
    if (neg.length) { for (const t of rest) t.nmm = 'neg'; for (const t of neg) t.nmm = 'neg'; }
    for (const t of wh) t.nmm = 'wh';
    if (question && !wh.length) for (const t of [...time, ...rest, ...neg]) t.nmm = t.nmm === 'neg' ? 'neg' : 'yn';
    return [...time, ...rest, ...neg, ...wh];
  }
  return out.filter(Boolean);
}

// Build animation frames for a token
export function framesFor(tok, opts = {}) {
  if (tok.kind === 'spell') {
    const letters = tok.letters.slice(0, 12);
    const fast = letters.length > 6;
    return letters.map((c, i) => {
      const [sh, F] = LETTER_SHAPE[c];
      return { R: H(off(P.spell, i * 0.004), sh, F === 'fwd' ? 'up' : F, F === 'fwd' ? 'fwd' : 'fwd'), L: null, t: fast ? 0.16 : 0.2, hold: fast ? 0.06 : 0.12, letter: c };
    });
  }
  const e = LEXICON[tok.gloss];
  if (!e) return [];
  let frames = e.frames;
  const nmm = opts.nmm || (opts.question === 'yn' ? 'yn' : null);
  if (nmm === 'yn') frames = frames.map((x) => ({ ...x, face: { ...(x.face || {}), ...YN.face }, head: { ...(x.head || {}), ...YN.head } }));
  // negation: side-to-side headshake over the predicate (Antzakas 2006)
  if (nmm === 'neg') frames = frames.map((x, i) => ({ ...x, face: { ...(x.face || {}), frown: Math.max(0.4, x.face?.frown || 0) }, head: { ...(x.head || {}), shake: i % 2 ? -0.5 : 0.5 } }));
  // wh: frown + small left/right head movement over the wh-sign (Koraka 2021)
  if (nmm === 'wh') frames = frames.map((x, i) => ({ ...x, face: { ...(x.face || {}), frown: 1, brow: 0 }, head: { ...(x.head || {}), tilt: 0.2, shake: i % 2 ? -0.22 : 0.22 } }));
  return frames;
}

// Signs added at runtime (imported from video) — validated ones override samples
export function registerSign(gloss, entry) {
  gloss = gloss.toUpperCase().trim();
  const old = LEXICON[gloss];
  if (entry.validated && !old?.validated) nValid++;
  else if (!entry.validated && old?.validated) nValid--;
  LEXICON[gloss] = { ...entry, words: [...new Set([...(entry.words || []), ...(old?.words || [])])] };
  for (const w of LEXICON[gloss].words) INDEX.set(normalise(w), gloss);
  INDEX.set(normalise(gloss), gloss);
  return gloss;
}

// Whole-sentence recordings (e.g. GSLW): played as one validated phrase when
// what was said matches closely enough.
export const PHRASES = [];
const phraseKey = (text) => [...new Set(text.split(/\s+/).map(normalise).filter((w) => w && !STOP.has(w)))];
export function registerPhrase(text, entry) {
  const key = phraseKey(text);
  if (key.length < 2) return null;
  const i = PHRASES.findIndex((p) => p.text === text);
  const rec = { text, key, entry };
  if (i >= 0) PHRASES[i] = rec; else PHRASES.push(rec);
  return rec;
}
export function matchPhrase(text) {
  const q = phraseKey(text);
  if (q.length < 2) return null;
  let best = null;
  for (const p of PHRASES) {
    const inter = p.key.filter((w) => q.includes(w)).length;
    const j = inter / (new Set([...p.key, ...q]).size);
    if (!best || j > best.score) best = { ...p, score: j };
  }
  return best && best.score >= 0.75 ? best : null;
}

export function allSigns() {
  return Object.keys(LEXICON).filter((g) => !/^\d$/.test(g) && g !== 'ΤΙ-ΚΑΝΕΙΣ');
}

// ---------------------------------------------------------------- player
const DIR_LAT = { up: [0, 1, 0], down: [0, -1, 0], fwd: [0, 0, 1], back: [0, 0, -1], out: [1, 0, 0], in: [-1, 0, 0] };
function latVec(v) {
  if (typeof v === 'string') v = [v];
  if (typeof v[0] === 'string') {
    const o = [0, 0, 0];
    for (const n of v) { const d = DIR_LAT[n]; o[0] += d[0]; o[1] += d[1]; o[2] += d[2]; }
    return norm(o);
  }
  return norm([...v]);
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t);

function shapeObj(s) { return cloneShape(typeof s === 'string' ? SHAPES[s] : s); }
function fingerPair(c) { return Array.isArray(c) ? c : [c, c]; }
function lerpShape(a, b, t) {
  return {
    f: a.f.map((c, i) => { const x = fingerPair(c), y = fingerPair(b.f[i]); return [lerp(x[0], y[0], t), lerp(x[1], y[1], t)]; }),
    spread: lerp(a.spread, b.spread, t),
    t: { abd: lerp(a.t.abd, b.t.abd, t), opp: lerp(a.t.opp, b.t.opp, t), curl: lerp(a.t.curl, b.t.curl, t), up: lerp(a.t.up || 0, b.t.up || 0, t) },
  };
}
function normHand(h) { return { pos: [...h.pos], F: latVec(h.F), N: latVec(h.N), shape: shapeObj(h.shape) }; }
function lerpHand(a, b, t) { return { pos: lerp3(a.pos, b.pos, t), F: norm(lerp3(a.F, b.F, t)), N: norm(lerp3(a.N, b.N, t)), shape: lerpShape(a.shape, b.shape, t) }; }
const FACE0 = { brow: 0, frown: 0, smile: 0.35, open: 0 };
const HEAD0 = { nod: 0, shake: 0, tilt: 0 };
function lerpObj(a, b, t) { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k] ?? a[k], t); return o; }

export class Player {
  constructor(avatar) {
    this.avatar = avatar;
    const rest = avatar.restPose();
    this.rest = { R: normHand(rest.R), L: normHand(rest.L), face: { ...FACE0 }, head: { ...HEAD0 } };
    this.cur = structuredClone(this.rest);
    this.queue = [];      // { frames, tok }
    this.seg = null;      // active interpolation
    this.speed = 1;
    this.idleTime = 0;
    this.onToken = () => {};
    this.onLetter = () => {};
    this.onIdle = () => {};
    this.loopTok = null;
  }
  enqueue(tok, frames) { if (frames.length) this.queue.push({ tok, frames: frames.slice() }); }
  clear() { this.queue = []; this.seg = null; this.loopTok = null; }
  // drop the backlog, keep only the newest n signs
  skipToLatest(n = 2) { this.queue = this.queue.slice(-n); }
  get backlog() { return this.queue.reduce((n, q) => n + q.frames.length, 0); }

  target(fr) {
    const R = fr.R ? normHand(fr.R) : this.rest.R;
    // non-dominant: keep a relaxed "waiting" hand low in front when the dominant hand signs alone
    const L = fr.L ? normHand(fr.L) : (fr.R ? normHand({ pos: [0.16, 1.08, 0.18], shape: 'relaxed', F: ['down', 'fwd'], N: 'in' }) : this.rest.L);
    return { R, L, face: { ...FACE0, ...(fr.face || {}) }, head: { ...HEAD0, ...(fr.head || {}) } };
  }

  next() {
    if (!this.queue.length) {
      if (this.loopTok) { this.queue.push({ tok: this.loopTok.tok, frames: this.loopTok.frames.slice(), loop: true }); }
      else return false;
    }
    const item = this.queue[0];
    if (item.first !== false) {
      // mouth the Greek word while the sign plays (mouthing is part of ΕΝΓ)
      const cu = 1 + Math.min(0.9, this.backlog * 0.06);
      const dur = item.frames.reduce((n, f) => n + (f.t + (f.hold ?? 0.05)), 0) / (this.speed * cu);
      if (item.tok?.word && item.tok.kind !== 'spell') this.avatar.mouth?.(item.tok.word, dur);
    }
    const fr = item.frames.shift();
    if (item.first !== false) { item.first = false; this.onToken(item.tok); }
    if (fr.letter) this.onLetter(fr.letter);
    if (!item.frames.length) this.queue.shift();
    // auto catch-up: speed up when the speaker is ahead of the avatar
    const catchUp = 1 + Math.min(0.9, this.backlog * 0.06);
    const sp = this.speed * catchUp;
    this.seg = { from: structuredClone(this.cur), to: this.target(fr), dur: Math.max(0.06, fr.t / sp), hold: (fr.hold ?? 0.05) / sp, t: 0 };
    return true;
  }

  update(dt) {
    if (!this.seg && !this.next()) {
      this.idleTime += dt;
      if (this.idleTime > 0.7) {
        // drift back to rest
        const k = Math.min(1, dt * 3);
        this.cur = { R: lerpHand(this.cur.R, this.rest.R, k), L: lerpHand(this.cur.L, this.rest.L, k), face: lerpObj(this.cur.face, this.rest.face, k), head: lerpObj(this.cur.head, this.rest.head, k) };
        if (this.idleTime > 0.7 && this.idleTime - dt <= 0.7) this.onIdle();
      }
      this.push();
      return;
    }
    this.idleTime = 0;
    const s = this.seg;
    s.t += dt;
    const p = ease(Math.min(1, s.t / s.dur));
    this.cur = { R: lerpHand(s.from.R, s.to.R, p), L: lerpHand(s.from.L, s.to.L, p), face: lerpObj(s.from.face, s.to.face, p), head: lerpObj(s.from.head, s.to.head, p) };
    if (s.t >= s.dur + s.hold) this.seg = null;
    this.push();
  }
  push() { this.avatar.applyPose(this.cur); }
}
