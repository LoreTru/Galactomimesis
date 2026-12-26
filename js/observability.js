/* =============================================================================
   observability.js — Sole e luogo di osservazione sulla griglia terrestre (v0.11)

   Matematica pura (nessuna dipendenza da Three.js né dal DOM).

   Ogni direzione è un array [x, y, z] di lunghezza 1. Due sistemi:
     - SCENA: equatoriale J2000/ICRS (x → α=0h, z → polo nord celeste, vedi
       coords.js);
     - SOLIDALE ALLA TERRA (quello della griglia terrestre): x → Greenwich
       sull'equatore, y → 90°E, z → polo nord di rotazione.
   Il passaggio è la matrice M di earth-orientation.js:
       scena = M · terra        terra = Mᵀ · scena.

   LUOGO. La direzione dello ZENIT di un luogo di longitudine λ (Est positiva) e
   latitudine φ è, nel sistema solidale alla Terra, (cosφ·cosλ, cosφ·sinλ,
   sinφ) se φ è la latitudine GEODETICA (normale all'ellissoide: quella di GPS e
   mappe). Con la latitudine geocentrica (direzione dal centro della Terra) lo
   zenit sarebbe sbagliato fino a 0,19°.

   SOLE. Posizione geocentrica GEOMETRICA da formule di bassa precisione
   (longitudine eclittica vera, tipo Meeus cap. 25): niente aberrazione, niente
   nutazione, latitudine eclittica 0, orbita non perturbata. Confronto con ERFA
   (erfa.epv00) su 4005 istanti 1900–2100: scarto massimo 35,4″, mediano 9,0″
   (nota di rilascio v0.11). Il punto sub-solare è la direzione del Sole nel
   sistema solidale alla Terra, cioè Mᵀ · s: la sua latitudine è la declinazione
   del Sole, la sua longitudine è l'angolo orario di Greenwich cambiato di segno.

   Nessuna rifrazione, nessun orizzonte reale (montagne): il cerchio
   dell'orizzonte è l'orizzonte geometrico.
   ============================================================================= */
import { precessionMatrix, centuriesTT } from './earth-orientation.js';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const mod360 = (x) => ((x % 360) + 360) % 360;

/* --- Sole ------------------------------------------------------------------- */

/** Direzione geocentrica geometrica del Sole nel sistema della SCENA (J2000),
    all'istante `ms` (millisecondi POSIX, UT1 ≈ UTC, TT = UTC + 69,184 s). */
export function sunDirectionJ2000(ms) {
  const T = centuriesTT(ms);
  const L0 = mod360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);                 // longitudine media
  const Mm = mod360(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R;           // anomalia media
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mm)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * Mm)
          + 0.000289 * Math.sin(3 * Mm);                                              // equazione del centro
  const lam = (L0 + C) * D2R;                                                         // longitudine eclittica vera
  const eps = (23 + 26 / 60 + 21.448 / 3600 - 46.8150 / 3600 * T
               - 0.00059 / 3600 * T * T + 0.001813 / 3600 * T * T * T) * D2R;         // obliquità media
  // equatore medio di data → J2000: Pᵀ · s (P = precessione GCRS → data, riga per riga)
  const s0 = Math.cos(lam), s1 = Math.sin(lam) * Math.cos(eps), s2 = Math.sin(lam) * Math.sin(eps);
  const P = precessionMatrix(ms);
  return [P[0] * s0 + P[3] * s1 + P[6] * s2,
          P[1] * s0 + P[4] * s1 + P[7] * s2,
          P[2] * s0 + P[5] * s1 + P[8] * s2];
}

/* --- cambi di sistema ------------------------------------------------------- */

/** Direzione dello zenit di un luogo (gradi, φ geodetica, λ Est positiva) nel
    sistema solidale alla Terra. */
export function earthFixedDirection(latDeg, lonDeg) {
  const la = latDeg * D2R, lo = lonDeg * D2R;
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
}

/** Mᵀ · v: dal sistema della scena a quello solidale alla Terra (M: array di 9, riga per riga). */
export function sceneToEarthFixed(M, v) {
  return [M[0] * v[0] + M[3] * v[1] + M[6] * v[2],
          M[1] * v[0] + M[4] * v[1] + M[7] * v[2],
          M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
}

/** Direzione nel sistema solidale alla Terra → { latDeg, lonDeg } (lon in (−180, +180]). */
export function directionToLatLon(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return { latDeg: Math.asin(Math.max(-1, Math.min(1, v[2] / len))) * R2D, lonDeg: Math.atan2(v[1], v[0]) * R2D };
}

/* --- cerchio dell'orizzonte ------------------------------------------------- */

/** Punti (direzioni unitarie) del cerchio massimo a 90° da `n` (lo zenit): è
    l'orizzonte geometrico. Stesso sistema di `n`. Con `n` = punto sub-solare
    (v0.12) è il TERMINATORE giorno/notte: i punti della griglia dove il centro
    del Sole è sull'orizzonte geometrico (nessuna rifrazione, nessun raggio del
    disco solare, nessun crepuscolo). */
export function horizonCircle(n, steps = 72) {
  let e1 = [n[1], -n[0], 0];                                // n × z
  let len = Math.hypot(e1[0], e1[1]);
  if (len < 1e-6) { e1 = [0, n[2], -n[1]]; len = Math.hypot(e1[1], e1[2]); }   // n quasi parallelo a z: n × x
  e1 = e1.map(c => c / len);
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];   // n × e1
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = 2 * Math.PI * i / steps, c = Math.cos(t), s = Math.sin(t);
    pts.push([e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s]);
  }
  return pts;
}

/* --- testo delle caselle e delle etichette ---------------------------------- */

/** Testo di una casella → gradi. Vuota → null. Non valida o fuori da ±maxAbs → NaN.
    Accetta virgola o punto decimali, segno + − (anche U+2212) e un ° finale. */
export function parseAngleInput(str, maxAbs) {
  const t = String(str).trim().replace(/\u2212/g, '-');
  if (t === '') return null;
  const m = /^([+-])?(\d+(?:[.,]\d*)?|[.,]\d+)\s*°?$/.exec(t);
  if (!m) return NaN;
  const v = Number(m[2].replace(',', '.')) * (m[1] === '-' ? -1 : 1);
  return Math.abs(v) <= maxAbs ? v : NaN;
}

/** "+45.07°" / "−23.38°" (dopo l'arrotondamento: uno zero non porta segno meno). */
export function formatLat(deg, decimals) {
  const mag = Math.abs(deg).toFixed(decimals);
  return (deg < 0 && Number(mag) !== 0 ? '−' : '+') + mag + '°';
}

/** "7.50°E" / "75.75°O" (Ovest = O, come nelle altre etichette); 0° e 180° senza lettera. */
export function formatLon(deg, decimals) {
  const mag = Math.abs(deg).toFixed(decimals);
  const m = Number(mag);
  return mag + '°' + (m === 0 || m === 180 ? '' : (deg < 0 ? 'O' : 'E'));
}
