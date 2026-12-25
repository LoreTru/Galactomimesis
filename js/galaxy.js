/* =============================================================================
   galaxy.js — struttura procedurale della galassia (bracci di spirale, barra)

   Verso di avvolgimento dei bracci: VERIFICATO (non solo assunto) — antiorario
   visto dal polo nord galattico. Coerente con più fonti dirette (NASA/Chandra:
   "corkscrewing counterclockwise"; Scientific American sul braccio
   Scutum-Centaurus; astronoo.com) e con una deduzione fisica indipendente:
   rotazione della Galassia in senso orario vista da nord (arXiv:2501.04075,
   esplicito) + bracci a trascinamento/"trailing" (arXiv:0910.0757, esplicito
   per la Via Lattea) + rotazione differenziale (raggio interno più veloce di
   quello esterno) implicano matematicamente proprio un phi crescente col
   raggio. Cautela residua: alcune fonti secondarie di qualità inferiore danno
   il verso di ROTAZIONE (non della spirale) come antiorario invece che
   orario — le fonti dirette sul verso della spirale restano comunque
   concordi tra loro indipendentemente da questo dettaglio.
   ============================================================================= */
import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.185.1/three.module.min.js";
import { LY_PER_KPC, R_SUN_LY, raDecDistToCartesian, galacticDirToSceneDir, galacticPointToScenePosition } from './coords.js';

/* =============================================================================
   BRACCI: NOMI, CALIBRAZIONE E ANCORAGGIO DELLE ETICHETTE  (rivisti nella v0.8)

   Il modello genera 4 spirali logaritmiche identiche (pitch 12°, r da 3 a 13
   kpc) sfasate di 90° in azimut. L'idea dei 4 bracci a 90° viene da Vallée
   2017, "A guided map to the spiral arms in the galactic disk of the Milky
   Way" (Astron. Rev.): nel testo recuperato in revisione il suo modello ha
   m=4 bracci con offset di 90°, ma pitch 13° (il 12° usato qui è una scelta
   del progetto, non quella dell'articolo).

   COSA ERA SBAGLIATO NELLE v0.6/0.7. I nomi erano assegnati nell'ordine
   Norma, Scutum-Centaurus, Sagittario, Perseo, e l'offset 29,61° era stato
   ricavato portando «Norma» a l ≈ −33° "nel punto a r = 8 kpc". Quel punto
   non è la tangenza di Norma, che sta a R ≈ R0·sin(33°) ≈ 4,5 kpc: la
   calibrazione usava un proxy sbagliato. Lo scarto di ~55° su Perseo, a
   suo tempo descritto come "limite intrinseco del modello a spaziatura
   fissa", dipendeva da quel proxy e dall'assegnazione dei nomi: non era un
   limite del modello. (Anche il valore "Perseo −22,5°" usato come
   riferimento era l'INIZIO del braccio secondo Vallée 2017, non una
   tangenza.)

   VERIFICA (v0.8). Per ciascun braccio ho calcolato, sulla geometria qui
   sotto (che NON è cambiata rispetto alla v0.7), le direzioni di tangenza
   (estremi della longitudine galattica l lungo il braccio, solo r < R0) e il
   raggio con cui incrocia la linea Sole-Centro dal lato opposto al Centro.
   La replica Python di questo calcolo coincide con l'esecuzione di questo
   file (posizione delle etichette uguale a 0,1° / 0,01 kpc).

     braccio (indice)   tangenze nel modello         riferimento
     0  Scutum-Centaurus  +31,9° ; 310,4°            Vallée: Scutum ~31°, Crux-Centaurus ~310°;
                                                      Reid 2019: Sct-Cen 306,1°
     1  Norma             324,9°  (+21,3° è l'inizio) Reid 2019: Norma 327,5°; Vallée ~329°
     3  Sagittario        +52,9° ; 284,8°            Vallée: Sagittarius ~50°, Carina ~284°;
                                                      Reid 2019: Sgr-Car 285,6°
     2  Perseo            (nessuna di riferimento)   raggio a β=0: 10,2 kpc contro ~10,1 kpc
                                                      (Reid, estrapolato) — confronto debole

   Gli scarti sulle tangenze sono ≤ 4,3°. Riferimenti: estratti con WebFetch
   dal testo dei paper (Reid et al. 2019, ApJ 885, 131, Tab. 2; Vallée 2017,
   arXiv:1711.05228), NON riletti a mano sul PDF. L'estrapolazione di Reid a
   β=0 usa R = R_kink·exp[−(β−β_kink)·tanψ]: forma dell'equazione dalla
   conoscenza dell'autore della revisione, non riletta ([Inferenza]).

   Le etichette sono ancorate dove l'identificazione è più solida:
   - Norma, Scutum-Centaurus, Sagittario: sulla tangenza del IV quadrante
     (l negativa, r < R0);
   - Perseo: nella direzione dell'anticentro (l = 180°), dove il braccio
     incrocia r ≈ 10,2 kpc, cioè ~2 kpc oltre il Sole.
   Prima erano a metà sviluppo (t = 0,5), che per due bracci cadeva sul lato
   lontano della Galassia.

   LIMITI CHE RESTANO: 4 bracci identici con pitch costante e r da 3 a 13 kpc
   (i bracci reali sono segmenti con raggi diversi); manca il braccio
   Locale / Sperone di Orione; l'identificazione di «Perseo» poggia su un
   solo confronto.
   ============================================================================= */
const ARM_DEFS = [
  { name: "Scutum-Centaurus", anchor: 'tangent-IV' },   // indice 0
  { name: "Norma",            anchor: 'tangent-IV' },   // indice 1
  { name: "Perseo",           anchor: 'anticentre' },   // indice 2
  { name: "Sagittario",       anchor: 'tangent-IV' }    // indice 3
];
const NUM_ARMS = ARM_DEFS.length;
const BASE_OFFSET_DEG = 29.61; // valore invariato dalla v0.7; vedi sopra: NON è la calibrazione di "Norma"
const PITCH_RAD = THREE.MathUtils.degToRad(12);
const R_START_KPC = 3, R_END_KPC = 13;
const THETA_SPAN = Math.log(R_END_KPC / R_START_KPC) / Math.tan(PITCH_RAD);
const R0_KPC = R_SUN_LY / LY_PER_KPC;

function armRadiusKpc(theta) {
  return R_START_KPC * Math.exp(theta * Math.tan(PITCH_RAD));
}
function armPhi(armIndex, theta) {
  return theta + THREE.MathUtils.degToRad(BASE_OFFSET_DEG) + (armIndex / NUM_ARMS) * Math.PI * 2;
}

/** Parametro theta del punto dove ancorare l'etichetta del braccio. */
function findArmAnchorTheta(armIndex, kind) {
  if (kind === 'anticentre') {
    // phi = π: direzione Centro -> Sole prolungata oltre il Sole (l = 180°)
    const phi0 = armPhi(armIndex, 0);
    for (let n = -3; n <= 4; n++) {
      const theta = Math.PI - phi0 + 2 * Math.PI * n;
      if (theta >= 0 && theta <= THETA_SPAN) return theta;
    }
  } else if (kind === 'tangent-IV') {
    // minimo locale della longitudine eliocentrica l tra i punti interni
    // (r < R0) con l in (−90°, 0): tangenza nel IV quadrante
    const N = 4000;
    const sample = i => {
      const theta = (i / N) * THETA_SPAN;
      const r = armRadiusKpc(theta);
      const phi = armPhi(armIndex, theta);
      return { theta, r, l: Math.atan2(r * Math.sin(phi), r * Math.cos(phi) + R0_KPC) };
    };
    let prev = sample(0), cur = sample(1), best = null;
    for (let i = 1; i < N; i++) {
      const next = sample(i + 1);
      const isMin = cur.l < prev.l && cur.l <= next.l;
      if (isMin && cur.r < R0_KPC && cur.l < 0 && cur.l > -Math.PI / 2 && (best === null || cur.l < best.l)) best = cur;
      prev = cur; cur = next;
    }
    if (best) return best.theta;
  }
  return THETA_SPAN * 0.5; // ripiego: metà sviluppo (comportamento della v0.7)
}

function generateSpiralArms() {
  const pointsPerArm = 900;

  const positions = [];
  const arms = [];
  for (let arm = 0; arm < NUM_ARMS; arm++) {
    for (let i = 0; i < pointsPerArm; i++) {
      const t = i / pointsPerArm;
      const theta = t * THETA_SPAN;
      const rKpc = armRadiusKpc(theta);

      // scatter per dare "spessore" visivo al braccio — non è un dato osservativo
      const angleScatter = (Math.random() - 0.5) * 0.25;
      const radiusScatter = 1 + (Math.random() - 0.5) * 0.15;
      const phi = armPhi(arm, theta) + angleScatter;
      const r = rKpc * radiusScatter * LY_PER_KPC;

      const Xc = r * Math.cos(phi);
      const Yc = r * Math.sin(phi);
      const scaleHeight = r * 0.02; // spessore del disco, scelta illustrativa
      const Zc = (Math.random() - 0.5) * scaleHeight * 2;

      // coordinate galattocentriche, ruotate (l'origine della scena E' il
      // Centro Galattico, quindi nessuna traslazione, solo rotazione)
      const { pos } = galacticPointToScenePosition(Xc, Yc, Zc);
      positions.push(pos.x, pos.y, pos.z);
    }

    // punto di ancoraggio dell'etichetta: sulla curva senza scatter
    const thetaA = findArmAnchorTheta(arm, ARM_DEFS[arm].anchor);
    const rA = armRadiusKpc(thetaA) * LY_PER_KPC;
    const phiA = armPhi(arm, thetaA);
    const { pos: anchorPos } = galacticPointToScenePosition(rA * Math.cos(phiA), rA * Math.sin(phiA), 0);
    arms.push({ name: ARM_DEFS[arm].name, position: anchorPos });
  }
  return { positions: new Float32Array(positions), arms };
}

function addSpiralBackground(scene, positions) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0x5b7fb5, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.75 });
  const points = new THREE.Points(geo, mat);
  points.renderOrder = -1;
  scene.add(points);
}

/* =============================================================================
   BARRA CENTRALE (spirale barrata)

   La Via Lattea è considerata una spirale barrata: una struttura allungata di
   stelle al centro, non un bulge sferico. Ellissoide allungato, orientato
   secondo l'angolo di inclinazione della barra rispetto alla linea
   Sole-Centro Galattico.

   Dati verificati (più fonti indipendenti concordano):
   - Angolo della barra rispetto alla linea Sole-Centro: ~20-30°, con stime
     più recenti e precise intorno a 27° (Wegg & Gerhard 2013: 27°±2°; un
     articolo del 2026 in ADS conferma 27,4°±1,5° per la componente "long
     bar"). Uso 27°.
   - Verso: l'estremo vicino della barra punta verso longitudini galattiche
     POSITIVE (Gonzalez & Gadotti; Li et al. 2022, IOPscience). Verificato
     NUMERICAMENTE (script separato) quale segno di rotazione nel sistema di
     coordinate riproduce questo verso, non assunto.
   - Semiasse maggiore: ~5 kpc (Wegg et al. 2015 per la "long bar"; la barra
     reale ha probabilmente due componenti sovrapposte, qui ne uso una sola
     come semplificazione).
   - Rapporto tra gli assi: 1 : 0,4 : 0,3 (Gonzalez & Gadotti review).

   Cosa NON è verificato: la barra reale ha probabilmente una forma "a
   arachide/scatola" vista di taglio, non un ellissoide liscio — qui è
   un'approssimazione grossolana della forma, non della sola
   orientazione/dimensione (quelle sono citate sopra).
   ============================================================================= */
function addBar(scene) {
  const barAngle = THREE.MathUtils.degToRad(27);

  // Il Centro Galattico è l'origine della scena: la barra resta centrata a
  // (0,0,0), non serve calcolare la sua posizione.
  const ngpDir = raDecDistToCartesian(192.85948, 27.12825, 1).normalize();

  const barLongDirGalactic = [Math.cos(barAngle), -Math.sin(barAngle), 0];
  const barLongDirScene = galacticDirToSceneDir(...barLongDirGalactic).normalize();
  const barShortDirScene = new THREE.Vector3().crossVectors(ngpDir, barLongDirScene).normalize();

  const basis = new THREE.Matrix4().makeBasis(barLongDirScene, barShortDirScene, ngpDir);
  const barQuaternion = new THREE.Quaternion().setFromRotationMatrix(basis);

  const semiLong = 5.0 * LY_PER_KPC;
  const semiInPlane = semiLong * 0.4;
  const semiVertical = semiLong * 0.3;

  const geo = new THREE.SphereGeometry(1, 32, 24);

  const barMat = new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0.28 });
  const bar = new THREE.Mesh(geo, barMat);
  bar.scale.set(semiLong, semiInPlane, semiVertical);
  bar.quaternion.copy(barQuaternion);
  scene.add(bar);

  const nucleusMat = new THREE.MeshBasicMaterial({ color: 0xffe6b3, transparent: true, opacity: 0.55 });
  const nucleus = new THREE.Mesh(geo, nucleusMat);
  const nucleusSize = semiLong * 0.12;
  nucleus.scale.setScalar(nucleusSize);
  scene.add(nucleus);

  // nube di punti entro il volume della barra, per un aspetto granulare
  // invece di un blob liscio — densità maggiore verso il centro
  const count = 1600;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    let u, v, w, r2;
    do {
      u = (Math.random() * 2 - 1);
      v = (Math.random() * 2 - 1);
      w = (Math.random() * 2 - 1);
      r2 = u*u + v*v + w*w;
    } while (r2 > 1);
    const bias = Math.pow(Math.random(), 0.6); // 0..1, concentra punti verso il centro
    const local = new THREE.Vector3(u, v, w).normalize().multiplyScalar(bias);
    local.set(local.x * semiLong, local.y * semiInPlane, local.z * semiVertical);
    local.applyQuaternion(barQuaternion);
    positions[i*3] = local.x; positions[i*3+1] = local.y; positions[i*3+2] = local.z;
  }
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pmat = new THREE.PointsMaterial({ color: 0xffdca8, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.8 });
  scene.add(new THREE.Points(pgeo, pmat));
}

/** Costruisce l'intera struttura procedurale (bracci + barra) e la aggiunge
    alla scena. Restituisce i dati dei bracci (nome + posizione), usati per
    le etichette. */
export function buildGalaxy(scene) {
  const { positions, arms } = generateSpiralArms();
  addSpiralBackground(scene, positions);
  addBar(scene);
  return { arms };
}
