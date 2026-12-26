/* =============================================================================
   grid.js — griglie di coordinate proiettate sulla sfera attorno alla Terra

   Due griglie, entrambe costruite con la stessa funzione e con lo stesso stile
   (meridiani ogni 30°, paralleli ogni 30°, equatore evidenziato):

   - GALATTICA (l, b)         — verde
   - TERRESTRE (λ, φ)         — rosato. È la proiezione sulla sfera celeste
     dell'asse di rotazione terrestre e dell'equatore terrestre: il polo
     nord terrestre proiettato è (circa) il polo celeste nord, l'equatore
     terrestre proiettato è (circa) l'equatore celeste. Gli assi della scena
     SONO equatoriali J2000 (x → α=0h, z → polo nord celeste, vedi
     raDecDistToCartesian in coords.js): la griglia è costruita come griglia
     (AR, Dec) e poi ORIENTATA in un dato istante (setGridOrientation): è
     ruotata dall'angolo di rotazione terrestre (meridiano 0 = Greenwich) e
     dalla precessione, vedi earth-orientation.js. Le latitudini della griglia
     sono quelle dello ZENIT, cioè GEODETICHE (normale all'ellissoide: quelle di
     GPS e mappe); la direzione dal centro della Terra a un punto della
     superficie (latitudine geocentrica) se ne discosta fino a 0,19°.
     Dalla v0.11 la griglia terrestre è PIÙ PICCOLA di quella galattica: metà
     del raggio (TERRESTRIAL_GRID_RATIO = 0.5, scelta dell'utente) e porta con sé il cerchio dell'orizzonte
     del luogo (setHorizonCircle); i marcatori del luogo e del Sole, creati in
     main.js, stanno sullo stesso raggio. Dalla v0.12 porta anche il
     terminatore giorno/notte (setTerminatorCircle), giallo tenue.

   Ogni griglia è costruita come direzioni unitarie, poi scalata
   dinamicamente in base alla vista corrente (vedi applyGridScale) invece di
   avere un raggio fisso, per restare utile sia per oggetti vicini sia per
   oggetti lontanissimi.

   Ancorate a EARTH_POS, non all'origine della scena (che è il Centro
   Galattico): le coordinate galattiche sono per definizione centrate sul
   Sole/Terra — spostarle sul Centro Galattico le renderebbe fisicamente
   scorrette, non solo esteticamente diverse. Vale a maggior ragione per
   l'equatore/polo terrestre.

   Le etichette seguono l'orientamento del gruppo (vedi updateGridLabels).
   Nome storico: nel codice la griglia terrestre si chiama ancora "equatoriale"
   (buildEquatorialGrid, equatorialGrid, eqLabelEls): v0.9 la disegnava fissa
   rispetto alle stelle, dalla v0.10 è orientata in un istante scelto.
   ============================================================================= */
import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.185.1/three.module.min.js";
import { galacticToEquatorial, raDecDistToCartesian } from './coords.js';
import { projectLabelToScreen } from './label-utils.js';

/* --- funzioni punto: (longitudine, latitudine) in gradi -> direzione unitaria --- */
function galacticGridPoint(lDeg, bDeg) {
  const l = THREE.MathUtils.degToRad(lDeg);
  const b = THREE.MathUtils.degToRad(bDeg);
  const eq = galacticToEquatorial(l, b);
  return raDecDistToCartesian(eq.ra, eq.dec, 1);
}

/* Direzione, nel sistema "statico" (AR, Dec), del punto (lon, lat) della
   griglia terrestre. L'orientamento in un istante viene applicato al gruppo. */
function terrestrialGridPoint(lonDeg, latDeg) {
  return raDecDistToCartesian(lonDeg, latDeg, 1);
}

/* Costruisce meridiani + paralleli per una data funzione punto. Il parallelo
   a latitudine 0° (l'equatore del sistema) usa un materiale più evidente. */
function buildGridGroup(scene, earthPos, pointFn, gridMat, equatorMat) {
  const group = new THREE.Group();

  // meridiani: longitudine costante, ogni 30°, da -90° a +90° di latitudine
  for (let lonDeg = 0; lonDeg < 360; lonDeg += 30) {
    const pts = [];
    for (let latDeg = -90; latDeg <= 90; latDeg += 5) pts.push(pointFn(lonDeg, latDeg));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, gridMat));
  }
  // paralleli: latitudine costante, ogni 30° (poli esclusi, sono punti)
  for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
    const pts = [];
    for (let lonDeg = 0; lonDeg <= 360; lonDeg += 5) pts.push(pointFn(lonDeg, latDeg));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.LineLoop(geo, latDeg === 0 ? equatorMat : gridMat));
  }

  group.position.copy(earthPos);
  scene.add(group);
  return group;
}

/* Etichette: salvate come direzioni unitarie e moltiplicate per il raggio
   corrente della griglia a ogni frame — così restano ancorate ad essa anche
   quando il suo raggio cambia (cambio di oggetto selezionato). */
function buildLabels(labelsContainerEl, defs, pointFn, extraClass) {
  return defs.map(def => {
    const el = document.createElement('div');
    el.className = 'gridLabel' + (extraClass ? ' ' + extraClass : '');
    el.textContent = def.text;
    labelsContainerEl.appendChild(el);
    return { el, unitDir: pointFn(def.lon, def.lat) };
  });
}

/* --- GALATTICA ----------------------------------------------------------- */

/* Longitudine 0°/90°/180°/270° sull'equatore galattico, più i due poli
   (b=+90°/-90°) e un'etichetta esplicita per l'equatore (b=0°) in un punto
   che non si sovrapponga alle etichette di longitudine. */
const GALACTIC_LABEL_DEFS = [
  { lon: 0,   lat: 0,   text: 'l=0°'   },
  { lon: 90,  lat: 0,   text: 'l=90°'  },
  { lon: 180, lat: 0,   text: 'l=180°' },
  { lon: 270, lat: 0,   text: 'l=270°' },
  { lon: 45,  lat: 0,   text: 'b=0°'   },
  { lon: 0,   lat: 90,  text: 'b=+90° (N)' },
  { lon: 0,   lat: -90, text: 'b=−90° (S)' }
];

/** Costruisce griglia + etichette e le aggiunge alla scena/DOM. Restituisce
    tutto ciò che serve per aggiornarla poi (applyGridScale, updateGridLabels). */
export function buildGalacticGrid(scene, earthPos, labelsContainerEl) {
  const gridMat = new THREE.LineBasicMaterial({ color: 0x3e6d3b, transparent: true, opacity: 0.35 });
  const equatorMat = new THREE.LineBasicMaterial({ color: 0x6fbf68, transparent: true, opacity: 0.6 });
  const galacticGrid = buildGridGroup(scene, earthPos, galacticGridPoint, gridMat, equatorMat);
  const gridLabelEls = buildLabels(labelsContainerEl, GALACTIC_LABEL_DEFS, galacticGridPoint, null);
  return { galacticGrid, gridLabelEls };
}

/* --- TERRESTRE (asse e equatore terrestri proiettati) ----------------------- */

/* Longitudine geografica 0° (Greenwich), 90°E, 180°, 90°O sull'equatore, i due
   poli e un'etichetta per l'equatore in un punto libero. Le posizioni (lon,
   lat) sono quelle della griglia nel suo sistema proprio, prima
   dell'orientamento. */
const TERRESTRIAL_LABEL_DEFS = [
  { lon: 0,   lat: 0,   text: 'Greenwich (λ=0°)' },
  { lon: 90,  lat: 0,   text: 'λ=90°E'  },
  { lon: 180, lat: 0,   text: 'λ=180°' },
  { lon: 270, lat: 0,   text: 'λ=90°O' },
  { lon: 45,  lat: 0,   text: 'equatore (φ=0°)' },
  { lon: 0,   lat: 90,  text: 'polo nord terrestre (φ=+90°)' },
  { lon: 0,   lat: -90, text: 'polo sud terrestre (φ=−90°)' }
];

export function buildEquatorialGrid(scene, earthPos, labelsContainerEl) {
  const gridMat = new THREE.LineBasicMaterial({ color: 0x9e3b52, transparent: true, opacity: 0.4 });
  const equatorMat = new THREE.LineBasicMaterial({ color: 0xe66f8c, transparent: true, opacity: 0.7 });
  const equatorialGrid = buildGridGroup(scene, earthPos, terrestrialGridPoint, gridMat, equatorMat);
  const eqLabelEls = buildLabels(labelsContainerEl, TERRESTRIAL_LABEL_DEFS, terrestrialGridPoint, 'eqLabel');
  return { equatorialGrid, eqLabelEls };
}

/** Orienta il gruppo della griglia con una matrice 3×3 (array di 9, riga per
    riga) come quella di earthOrientationMatrix(ms). Le etichette seguono da
    sole (updateGridLabels legge grid.quaternion). */
export function setGridOrientation(grid, m) {
  const m4 = new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  grid.quaternion.setFromRotationMatrix(m4);
}

/* --- orizzonte del luogo (v0.11) --------------------------------------------- */

/** Raggio della griglia terrestre rispetto a quello della galattica: metà
    (0.5, scelta dell'utente), così le due non si sovrappongono e si
    distinguono a colpo d'occhio. Vale anche per cerchio dell'orizzonte e
    marcatori (luogo, Sole), che stanno sul raggio della griglia terrestre. */
export const TERRESTRIAL_GRID_RATIO = 0.5;

const horizonMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });

/** Disegna (o sostituisce, o toglie con null) il cerchio dell'orizzonte come
    figlio della griglia: `directions` sono direzioni unitarie NEL SISTEMA DELLA
    GRIGLIA (solidale alla Terra), quindi ne seguono orientamento e raggio
    come meridiani e paralleli. Rilascia la geometria precedente. */
export function setHorizonCircle(grid, directions) {
  const old = grid.userData.horizon;
  if (old) { grid.remove(old); old.geometry.dispose(); grid.userData.horizon = null; }
  if (!directions) return;
  const geo = new THREE.BufferGeometry().setFromPoints(directions.map(d => new THREE.Vector3(d[0], d[1], d[2])));
  const loop = new THREE.LineLoop(geo, horizonMat);
  grid.add(loop);
  grid.userData.horizon = loop;
}

/* --- terminatore giorno/notte (v0.12) ---------------------------------------- */

/** Giallo tenue (il Sole vero e proprio è il marcatore giallo vivo): distinto
    dal bianco dell'orizzonte, dal rosato della griglia e dal verde della
    galattica. */
const terminatorMat = new THREE.LineBasicMaterial({ color: 0xe0d078, transparent: true, opacity: 0.7 });

/** Disegna, aggiorna o toglie (null) il terminatore: cerchio massimo a 90° dal
    punto sub-solare, figlio della griglia terrestre (ne segue raggio,
    orientamento e visibilità, come l'orizzonte). `directions` sono direzioni
    unitarie NEL SISTEMA DELLA GRIGLIA. A differenza dell'orizzonte (che
    cambia solo col luogo) il terminatore cambia a ogni istante: se esiste già
    con lo stesso numero di vertici se ne riscrivono le posizioni sul posto,
    senza creare né rilasciare geometrie. */
export function setTerminatorCircle(grid, directions) {
  const old = grid.userData.terminator;
  if (!directions) {
    if (old) { grid.remove(old); old.geometry.dispose(); grid.userData.terminator = null; }
    return;
  }
  if (old && old.geometry.attributes.position.count === directions.length) {
    const a = old.geometry.attributes.position;
    directions.forEach((d, i) => a.setXYZ(i, d[0], d[1], d[2]));
    a.needsUpdate = true;
    return;
  }
  if (old) { grid.remove(old); old.geometry.dispose(); }
  const geo = new THREE.BufferGeometry().setFromPoints(directions.map(d => new THREE.Vector3(d[0], d[1], d[2])));
  const loop = new THREE.LineLoop(geo, terminatorMat);
  grid.add(loop);
  grid.userData.terminator = loop;
}

/* --- comuni --------------------------------------------------------------- */

/** Raggio = distanza dell'oggetto selezionato x fattore scelto dal menu. */
export function applyGridScale(grid, distanceLy, factor) {
  grid.scale.setScalar(distanceLy * factor);
}

/** Proietta le etichette di una griglia. Le direzioni unitarie sono ruotate
    con l'orientamento del gruppo (identità per la griglia galattica,
    setGridOrientation per quella terrestre). Se la griglia è nascosta
    nasconde anche le sue etichette. `visible` (v0.13) dice se le etichette
    vanno mostrate: serve perché il gruppo della griglia terrestre resta
    sempre visibile (porta anche orizzonte e terminatore, che si accendono
    per conto loro); senza il parametro vale grid.visible. */
export function updateGridLabels(labelEls, grid, earthPos, camera, container, visible = grid.visible) {
  if (!visible) {
    labelEls.forEach(({ el }) => { el.style.display = 'none'; });
    return;
  }
  const radius = grid.scale.x;
  labelEls.forEach(({ el, unitDir }) => {
    const position = unitDir.clone().applyQuaternion(grid.quaternion).multiplyScalar(radius).add(earthPos);
    projectLabelToScreen(el, position, camera, container);
  });
}
