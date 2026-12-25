/* =============================================================================
   earth-orientation.js — orientamento della Terra in un dato istante (v0.10)

   Matematica pura (nessuna dipendenza da Three.js né dal DOM).

   Gli assi della scena sono equatoriali J2000/ICRS (x → α=0h, z → polo nord
   celeste, vedi coords.js). Una griglia SOLIDALE ALLA TERRA (meridiano 0 =
   Greenwich, polo = polo di rotazione) è quella statica ruotata da:

        M = Pᵀ · Rz(GMST)

   dove
     - GMST è il tempo siderale medio di Greenwich (IAU 2006): angolo tra
       l'equinozio medio di data e il meridiano di Greenwich;
     - Rz(θ) è la rotazione attiva antioraria attorno a z (visto dal polo
       nord) di un angolo θ;
     - P è la matrice di precessione IAU 2006 (con bias di riferimento, angoli
       di Fukushima-Williams) da J2000/GCRS all'equatore e equinozio medi di
       data: Pᵀ la riporta nel sistema della scena.

   La direzione dello ZENIT di un luogo di longitudine geografica λ (Est positiva)
   e latitudine GEODETICA φ (normale all'ellissoide: quella di GPS e mappe) è,
   nella scena, M · (cosφ·cosλ, cosφ·sinλ, sinφ). (Con la latitudine geocentrica,
   cioè la direzione dal centro della Terra, lo zenit sarebbe sbagliato fino a
   0,19°.)

   Cosa NON è incluso (ordini di grandezza misurati nella nota di rilascio):
     - nutazione (ampiezze fino a ≈19″ in longitudine e ≈10″ in obliquità);
     - moto del polo (≤0,56″);
     - UT1−UTC: si assume UT1 = UTC (la differenza è per definizione di UTC
       ≲0,9 s, cioè ≲13,5″ di rotazione); l'istante è un tempo POSIX (Date),
       quindi senza secondi intercalari: un orario UTC scritto a calendario
       corrisponde esattamente a UTC;
     - TT = UTC + 69,184 s (valido dal 2017: l'errore su precessione e GMST di
       un secondo di differenza è trascurabile).

   Le funzioni prendono l'istante come millisecondi POSIX (Date.getTime()).
   ============================================================================= */

const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);   // JD 2451545.0 (UT1 ≈ UTC)
const DAY_MS = 86400000;
const TT_MINUS_UTC_S = 69.184;                     // 37 s (TAI−UTC) + 32,184 s
const AS2R = Math.PI / 648000;                     // arcsec → rad
const TWO_PI = 2 * Math.PI;

/** Intervallo di anni in cui le formule sono state confrontate con ERFA (vedi
    la nota di rilascio); fuori da qui il widget mostra un avviso. */
export const VALIDATED_YEAR_FROM = 1900;
export const VALIDATED_YEAR_TO = 2100;

export function isWithinValidatedRange(ms) {
  const year = new Date(ms).getUTCFullYear();
  return year >= VALIDATED_YEAR_FROM && year <= VALIDATED_YEAR_TO;
}

/** Earth Rotation Angle (IAU 2000, risoluzione B1.8), radianti in [0, 2π). */
export function era(ms) {
  const tu = (ms - J2000_MS) / DAY_MS;             // giorni da J2000, UT1 ≈ UTC
  const tuInt = Math.trunc(tu), tuFrac = tu - tuInt;   // parte intera a parte: niente perdita di cifre
  let turns = (0.7790572732640 + 0.00273781191135448 * tuInt + tuFrac + 0.00273781191135448 * tuFrac) % 1;
  if (turns < 0) turns += 1;
  return TWO_PI * turns;
}

/** Secoli giuliani TT da J2000. */
export function centuriesTT(ms) {
  return ((ms - J2000_MS) / 1000 + TT_MINUS_UTC_S) / (86400 * 36525);
}

/** Tempo siderale medio di Greenwich, IAU 2006 (ERA + polinomio in t), radianti in [0, 2π). */
export function gmst06(ms) {
  const t = centuriesTT(ms);
  const poly = 0.014506 + (4612.156534 + (1.3915817 + (-0.00000044 + (-0.000029956 + (-0.0000000368) * t) * t) * t) * t) * t;
  let g = (era(ms) + poly * AS2R) % TWO_PI;
  if (g < 0) g += TWO_PI;
  return g;
}

/* matrici 3×3 come array di 9 elementi, riga per riga; rotazioni "passive"
   come in ERFA/SOFA */
const rz = (a) => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const rx = (a) => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)];
function mul(A, B) {
  const C = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[3 * i + j] += A[3 * i + k] * B[3 * k + j];
  return C;
}
function transpose(A) { return [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]]; }

/** Matrice di precessione IAU 2006 (con bias): GCRS → equatore/equinozio medi di data. */
export function precessionMatrix(ms) {
  const t = centuriesTT(ms);
  const gamb = (-0.052928 + (10.556378 + (0.4932044 + (-0.00031238 + (-0.000002788 + 0.0000000260 * t) * t) * t) * t) * t) * AS2R;
  const phib = (84381.412819 + (-46.811016 + (0.0511268 + (0.00053289 + (-0.000000440 + (-0.0000000176) * t) * t) * t) * t) * t) * AS2R;
  const psib = (-0.041775 + (5038.481484 + (1.5584175 + (-0.00018522 + (-0.000026452 + (-0.0000000148) * t) * t) * t) * t) * t) * AS2R;
  const epsa = (84381.406 + (-46.836769 + (-0.0001831 + (0.00200340 + (-0.000000576 + (-0.0000000434) * t) * t) * t) * t) * t) * AS2R;
  // r = Rx(-eps) · Rz(-psi) · Rx(phi) · Rz(gamma)
  return mul(rx(-epsa), mul(rz(-psib), mul(rx(phib), rz(gamb))));
}

/** Matrice M = Pᵀ · Rz(GMST) (array di 9, riga per riga): porta una direzione
    della griglia "statica" (longitudine = AR, latitudine = Dec) nella direzione
    della scena di un punto solidale alla Terra di pari longitudine/latitudine. */
export function earthOrientationMatrix(ms) {
  const g = gmst06(ms);
  const c = Math.cos(g), s = Math.sin(g);
  const rotActive = [c, -s, 0, s, c, 0, 0, 0, 1];
  return mul(transpose(precessionMatrix(ms)), rotActive);
}

/* --- conversione da/verso il valore di <input type="datetime-local"> -------- */

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** Date → "YYYY-MM-DDTHH:MM:SS" in ORA LOCALE (formato del campo datetime-local). */
export function toLocalInputValue(date) {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
         `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** "YYYY-MM-DDTHH:MM[:SS]" (ora locale) → millisecondi POSIX, oppure NaN se
    il testo non è una data/ora valida. Un'ora locale inesistente (salto
    dell'ora legale) viene portata avanti dal browser: la riga UTC mostrata in
    pagina dice quale istante è stato usato. */
export function parseLocalInputValue(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(String(str).trim());
  if (!m) return NaN;
  const [y, mo, d, h, mi, s] = [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0)];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return NaN;
  const date = new Date(0);
  date.setFullYear(y, mo - 1, d);          // setFullYear: anche per anni < 100
  date.setHours(h, mi, s, 0);
  if (date.getMonth() !== mo - 1) return NaN;   // es. 31 aprile → 1 maggio
  return date.getTime();
}

/** Millisecondi POSIX → "YYYY-MM-DD HH:MM:SS UTC". */
export function formatUtc(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
         `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}
