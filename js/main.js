/*
	GALACTOMIMESIS
	Source and license at: https://github.com/LoreTru/Galactomimesis
	Numero di versione: vedi version.js
*/
import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.185.1/three.module.min.js";

import { GM_VER } from './version.js';
import { raDecDistToCartesian, computeEarthPos, R_SUN_LY } from './coords.js';
import { loadCatalog, parseCustomObjectFromQuery, hasCustomQueryParams, resolveStartIndex } from './catalog.js';
import { buildGalaxy } from './galaxy.js';
import { buildGalacticGrid, buildEquatorialGrid, applyGridScale as applyGridScaleTo, updateGridLabels, setGridOrientation, setHorizonCircle, setTerminatorCircle, TERRESTRIAL_GRID_RATIO } from './grid.js';
import { earthOrientationMatrix, parseLocalInputValue, toLocalInputValue, formatUtc, isWithinValidatedRange, VALIDATED_YEAR_FROM, VALIDATED_YEAR_TO } from './earth-orientation.js';
import { sunDirectionJ2000, earthFixedDirection, sceneToEarthFixed, directionToLatLon, horizonCircle, parseAngleInput, formatLat, formatLon } from './observability.js';
import { createOrbitControls } from './controls.js';
import { createEarthMarker, createObjectMarker, updateObjectMarker, updateMarkerLine, removeObjectMarker, computeFraming, clampMarkerToMaxPixels, moveMarker, setMarkerVisible } from './markers.js';
import {
  buildObjectList, filterObjectList, setObjectItemDisplayed, uncheckAllObjectItems,
  updateInfoPanel as renderInfoPanel, showInfoMessage, setupCollapsiblePanel, collapseIfOverlapping, setupResizeHandler, renderDisclaimer
} from './ui.js';
import { projectLabelToScreen } from './label-utils.js';

/* =============================================================================
   CATALOGO
   ============================================================================= */
let CATALOG;
try {
  CATALOG = await loadCatalog('./catalog.json');
} catch (err) {
  // Senza catalogo non si può avviare nulla. Nelle v0.6/0.7 l'errore era
  // visibile solo in console e la pagina restava nera e muta: ora il motivo
  // compare nel pannello info (testo, non HTML) e disclaimer/pannello
  // restano utilizzabili. L'errore viene comunque rilanciato (console).
  renderDisclaimer(document.getElementById('disclaimer'), GM_VER);
  setupCollapsiblePanel(document.getElementById('info'), document.getElementById('infoToggle'));
  showInfoMessage(document.getElementById('infoContent'),
    `Impossibile caricare il catalogo (catalog.json): ${err.message}. ` +
    `Se hai aperto la pagina da un file locale (file://), servila tramite un server http(s).`);
  throw err;
}

/* =============================================================================
   SETUP SCENA
   ============================================================================= */
const container = document.getElementById('container');
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.insertBefore(renderer.domElement, container.firstChild);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.001, 1e9);
camera.up.set(0, 0, 1); // vedi coords.js/riepilogo progetto: allineato al polo dei controlli orbit

/* =============================================================================
   STRUTTURA GALATTICA e POSIZIONE DELLA TERRA
   ============================================================================= */
const { arms } = buildGalaxy(scene);
const EARTH_POS = computeEarthPos();

/* =============================================================================
   ETICHETTE DEI BRACCI
   ============================================================================= */
const armLabelsContainer = document.getElementById('armLabels');
const armLabelEls = arms.map(arm => {
  const el = document.createElement('div');
  el.className = 'armLabel';
  el.textContent = arm.name;
  armLabelsContainer.appendChild(el);
  return { el, position: arm.position };
});

function updateArmLabels() {
  armLabelEls.forEach(({ el, position }) => projectLabelToScreen(el, position, camera, container));
}

/* =============================================================================
   GRIGLIE DI COORDINATE: galattica (l, b) e terrestre (λ, φ — asse ed
   equatore terrestri proiettati sulla sfera celeste, orientati in un istante)
   ============================================================================= */
const { galacticGrid, gridLabelEls } = buildGalacticGrid(scene, EARTH_POS, armLabelsContainer);
const { equatorialGrid, eqLabelEls } = buildEquatorialGrid(scene, EARTH_POS, armLabelsContainer);

/* =============================================================================
   MARCATORE TERRA (fisso) + materiale della linea (condiviso da tutti gli
   oggetti: resta uniforme — vedi nota colori sotto)
   ============================================================================= */
const earthMarker = createEarthMarker(scene, EARTH_POS);
const lineMat = new THREE.LineBasicMaterial({ color: 0xeee8aa }); // giallo paglierino

/* =============================================================================
   MARCATORI DELLA GRIGLIA TERRESTRE (v0.11): luogo di osservazione e Sole

   Stanno sul raggio della griglia terrestre (metà di quello
   della galattica) e seguono la sua visibilità. Il luogo è lo zenit di (lat,
   lon) sulla griglia; il Sole è il PUNTO SUB-SOLARE, cioè le coordinate della
   griglia dove, all'istante scelto, il Sole è esattamente allo zenit: nella
   scena sta nella direzione del Sole, e la sua etichetta riporta le
   coordinate che la griglia gli assegna (Mᵀ · direzione del Sole).
   ============================================================================= */
const SITE_COLOR = 0xffffff;   // bianco: stesso colore del cerchio dell'orizzonte (di cui il luogo è il "polo")
const SUN_COLOR = 0xffe933;    // giallo vivo: fuori dalla palette degli oggetti
const SITE_STORAGE_KEY = 'galactomimesis.site';

function createTerrestrialMarker(color) {
  const marker = createObjectMarker(scene, color);
  const labelEl = document.createElement('div');
  labelEl.className = 'objMarkerLabel';
  labelEl.style.color = '#' + color.toString(16).padStart(6, '0');
  labelEl.style.display = 'none';
  armLabelsContainer.appendChild(labelEl);
  marker.labelEl = labelEl;
  setMarkerVisible(marker, false);
  return marker;
}
const siteMarker = createTerrestrialMarker(SITE_COLOR);
const sunMarker = createTerrestrialMarker(SUN_COLOR);

/* Quattro livelli accesi/spenti in modo indipendente (v0.13; prima c'era il
   menu «Griglie» a 4 modi, in cui luogo e Sole seguivano la griglia terrestre):
   - galactic: griglia delle coordinate galattiche (e le sue etichette)
   - terrestrial: griglia delle coordinate terrestri (e le sue etichette)
   - site: marcatore del luogo e suo cerchio dell'orizzonte
   - sun: marcatore del Sole (sub-solare) e terminatore
   Non sono azzerati da Applica/Reset (preferenza di visualizzazione). */
const layerState = { galactic: true, terrestrial: true, site: true, sun: true };

let gridTimeMs = NaN;      // ultimo istante valido della casella data/ora (NaN finché non c'è)
let siteDir = null;        // zenit del luogo nel sistema della griglia terrestre ([x,y,z]) oppure null
let siteLabelText = '';

/* =============================================================================
   CONTROLLI ORBIT
   ============================================================================= */
const controls = createOrbitControls(camera, renderer.domElement);

/* =============================================================================
   STATO APPLICATIVO — MULTI-OGGETTO

   displayedMarkers: registro dei marcatori attualmente in scena, chiave
   entry.id. currentEntries: l'array corrispondente, usato per ricalcolare
   inquadratura/griglia quando cambia solo il perno o la scala, senza dover
   ricreare i marcatori.
   ============================================================================= */
let displayedMarkers = new Map();  // entry.id -> marker
let currentEntries = [];
let nextColorIndex = 0;
let gridScaleFactor = 1;
let pivotMode = 'earth'; // 'earth' oppure 'gc'

const MAX_MARKER_PIXELS = 6; // vedi clampMarkerToMaxPixels() in markers.js
const FALLBACK_VIEW_LY = 2000;      // inquadratura di default quando è visibile solo la Terra col perno su di essa (altrimenti raggio zero)
const DEFAULT_GRID_DISTANCE_LY = R_SUN_LY; // scala di default della griglia quando nessun oggetto è visualizzato

/* Colori distintivi per marcatore, assegnati in ordine di comparsa (non
   scelta esplicitamente richiesta, ma necessaria per distinguere più
   oggetti a colpo d'occhio). Evitano l'azzurro della Terra (#1ec8ff) e il
   giallo paglierino della linea (#eee8aa). La linea Terra-oggetto resta
   invece uniforme per tutti — è un indicatore di "collegamento alla Terra",
   non di identità dell'oggetto. */
const COLOR_PALETTE = [
  0xff2b2b, 0xffa62b, 0xd42bff, 0x2bff8f, 0x2bffe6,
  0x2bd4ff, 0xff2bb0, 0x8fff2b, 0xa62bff, 0xff6f2b
];

function getMaxDisplayedDistance(entries) {
  return entries.reduce((max, e) => Math.max(max, e.distance_ly), 0);
}

/* Raggio delle griglie = distanza massima degli oggetti visualizzati (o una
   distanza di default se non ce n'è nessuno) x fattore scelto dal menu. Vale
   per entrambe le griglie; dalla v0.11 la terrestre ha in più il rapporto
   TERRESTRIAL_GRID_RATIO (0.5 × la galattica). */
function applyGridScales() {
  const maxDist = getMaxDisplayedDistance(currentEntries);
  const radiusBase = maxDist > 0 ? maxDist : DEFAULT_GRID_DISTANCE_LY;
  applyGridScaleTo(galacticGrid, radiusBase, gridScaleFactor);
  applyGridScaleTo(equatorialGrid, radiusBase, gridScaleFactor * TERRESTRIAL_GRID_RATIO);
  updateTerrestrialMarkers();
}

/* Posizione, dimensione, visibilità ed etichetta dei marcatori del Sole e del
   luogo. Da richiamare a ogni cambio di raggio, di istante, di luogo e di
   modalità delle griglie. */
function updateTerrestrialMarkers() {
  const haveTime = Number.isFinite(gridTimeMs);
  setMarkerVisible(sunMarker, layerState.sun && haveTime);
  setMarkerVisible(siteMarker, layerState.site && siteDir !== null);
  const R = equatorialGrid.scale.x;
  if (haveTime) {
    const s = sunDirectionJ2000(gridTimeMs);
    moveMarker(sunMarker, new THREE.Vector3(s[0], s[1], s[2]).multiplyScalar(R).add(EARTH_POS), R * 0.01);
    const subDir = sceneToEarthFixed(earthOrientationMatrix(gridTimeMs), s);   // punto sub-solare, sistema della griglia
    const sub = directionToLatLon(subDir);
    const text = `Sole allo zenit (φ=${formatLat(sub.latDeg, 2)} λ=${formatLon(sub.lonDeg, 2)})`;
    if (sunMarker.labelEl.textContent !== text) sunMarker.labelEl.textContent = text;
    // terminatore (v0.12): i punti della griglia dove il Sole è sull'orizzonte geometrico = cerchio massimo a 90° dal punto sub-solare
    setTerminatorCircle(equatorialGrid, horizonCircle(subDir));
  } else {
    setTerminatorCircle(equatorialGrid, null);
  }
  if (siteDir) {
    const p = new THREE.Vector3(siteDir[0], siteDir[1], siteDir[2]).applyQuaternion(equatorialGrid.quaternion)
      .multiplyScalar(R).add(EARTH_POS);
    moveMarker(siteMarker, p, R * 0.01);
    if (siteMarker.labelEl.textContent !== siteLabelText) siteMarker.labelEl.textContent = siteLabelText;
  }
  syncTerrestrialChildren();
}

/* Il gruppo della griglia terrestre resta SEMPRE visibile: porta orientamento
   e raggio di tutto ciò che sta sulla sfera terrestre. La visibilità si decide
   per figlio: orizzonte → «Luogo», terminatore → «Sole», tutte le altre linee
   (meridiani e paralleli) → «Terrestre». Va richiamata dopo ogni modifica che
   può creare un figlio nuovo (setHorizonCircle ne crea uno a ogni cambio di
   luogo). */
function syncTerrestrialChildren() {
  equatorialGrid.visible = true;
  const { horizon, terminator } = equatorialGrid.userData;
  for (const child of equatorialGrid.children) {
    child.visible = child === horizon ? layerState.site : child === terminator ? layerState.sun : layerState.terrestrial;
  }
}

/* =============================================================================
   UI: pannello oggetti (filtro + lista a checkbox)
   ============================================================================= */
const objectListEl = document.getElementById('objectList');
const objectItems = buildObjectList(objectListEl, CATALOG);
const objectItemsById = new Map(objectItems.map(item => [item.entry.id, item]));

/* =============================================================================
   VISUALIZZAZIONE — punto centrale: sincronizza scena, camera, griglia e
   pannello info con l'insieme di oggetti passato. Usata sia da Applica sia
   da Reset sia dal cambio di perno (che deve solo ricalcolare l'inquadratura
   sugli oggetti già mostrati, senza ricrearli).
   ============================================================================= */
function setDisplayedEntries(entries) {
  currentEntries = entries;
  const newIds = new Set(entries.map(e => e.id));

  // rimuovi marcatori di oggetti non più nell'insieme
  for (const [id, marker] of displayedMarkers) {
    if (!newIds.has(id)) {
      removeObjectMarker(scene, marker);
      if (marker.labelEl) marker.labelEl.remove();
      displayedMarkers.delete(id);
      const item = objectItemsById.get(id);
      if (item) setObjectItemDisplayed(item, null);
    }
  }

  const allPoints = [EARTH_POS];
  entries.forEach(entry => {
    let marker = displayedMarkers.get(entry.id);
    if (!marker) {
      const color = COLOR_PALETTE[nextColorIndex % COLOR_PALETTE.length];
      nextColorIndex++;
      marker = createObjectMarker(scene, color);
      marker.color = color;

      // etichetta con l'id, colorata come il marcatore — proiettata a ogni
      // frame in animate() usando la posizione corrente della mesh
      const labelEl = document.createElement('div');
      labelEl.className = 'objMarkerLabel';
      labelEl.textContent = entry.id;
      labelEl.style.color = '#' + color.toString(16).padStart(6, '0');
      armLabelsContainer.appendChild(labelEl);
      marker.labelEl = labelEl;

      displayedMarkers.set(entry.id, marker);
    }

    const posFromEarth = raDecDistToCartesian(entry.ra_deg, entry.dec_deg, entry.distance_ly);
    const pos = posFromEarth.clone().add(EARTH_POS);
    const markerScale = entry.distance_ly * 0.01;
    updateObjectMarker(marker, pos, markerScale);
    updateMarkerLine(scene, marker, EARTH_POS, pos, lineMat);
    allPoints.push(pos);

    const item = objectItemsById.get(entry.id);
    if (item) setObjectItemDisplayed(item, marker.color);
  });

  // dimensione marcatore Terra: coerente col più grande tra gli oggetti
  // visualizzati (o un valore neutro se nessuno è selezionato)
  const maxDist = getMaxDisplayedDistance(entries);
  const earthMarkerScale = (maxDist > 0 ? maxDist : DEFAULT_GRID_DISTANCE_LY) * 0.01;
  earthMarker.baseScale = earthMarkerScale;

  // inquadratura camera: perno Terra o Centro Galattico, sfera-limite su
  // TUTTI i punti visualizzati (generalizzazione di computeFraming, vedi
  // markers.js). Caso degenere: perno=Terra e nessun oggetto -> Terra
  // coincide col perno, raggio zero — aggiungo un punto virtuale (non
  // visualizzato) per un'inquadratura di default sensata invece di una
  // camera a distanza zero.
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const pivotTarget = (pivotMode === 'gc') ? new THREE.Vector3(0, 0, 0) : EARTH_POS.clone();

  let framingPoints = allPoints;
  if (allPoints.length === 1 && pivotTarget.distanceTo(EARTH_POS) < 1) {
    framingPoints = [EARTH_POS, EARTH_POS.clone().add(new THREE.Vector3(FALLBACK_VIEW_LY, 0, FALLBACK_VIEW_LY * 0.3))];
  }

  const { fitDistance, theta, phi } = computeFraming(framingPoints, pivotTarget, fovRad);

  controls.target.copy(pivotTarget);
  controls.radius = fitDistance;
  controls.minRadius = fitDistance * 0.02;
  controls.maxRadius = fitDistance * 80;
  controls.theta = theta;
  controls.phi = phi;
  camera.near = fitDistance * 0.0005;
  camera.far = fitDistance * 500;
  camera.updateProjectionMatrix();
  controls.update();

  applyGridScales();

  renderInfoPanel(document.getElementById('infoContent'), entries);
}

/* =============================================================================
   APPLICA / RESET
   ============================================================================= */
function applySelection() {
  gridScaleFactor = 1;
  gridScaleSelect.value = '1';
  const checked = objectItems.filter(item => item.checkboxEl.checked).map(item => item.entry);
  setDisplayedEntries(checked);
}

function resetSelection() {
  uncheckAllObjectItems(objectItems);
  gridScaleFactor = 1;
  gridScaleSelect.value = '1';
  setDisplayedEntries([]);
}

document.getElementById('applyBtn').addEventListener('click', applySelection);
document.getElementById('resetBtn').addEventListener('click', resetSelection);

const objectFilterEl = document.getElementById('objectFilter');
objectFilterEl.addEventListener('input', () => filterObjectList(objectItems, objectFilterEl.value));

/* =============================================================================
   PERNO E SCALA GRIGLIA

   Cambiare il perno o la scala NON tocca l'insieme di oggetti visualizzati
   (currentEntries) — richiama solo il ricalcolo di inquadratura/griglia.
   A differenza della versione a un solo oggetto, qui non serve più
   salvare/ripristinare gridScaleFactor attorno al cambio di perno: quel
   valore non viene più azzerato da setDisplayedEntries (lo azzerano solo
   Applica e Reset, esplicitamente), quindi cambiare perno lo lascia
   semplicemente invariato.
   ============================================================================= */
const pivotSelect = document.getElementById('pivotSelect');
pivotSelect.addEventListener('change', () => {
  pivotMode = pivotSelect.value;
  setDisplayedEntries(currentEntries);
});

const gridScaleSelect = document.getElementById('gridScaleSelect');
gridScaleSelect.addEventListener('change', () => {
  gridScaleFactor = parseFloat(gridScaleSelect.value);
  applyGridScales();
});

/* Interruttori «Galattica», «Terrestre», «Luogo», «Sole» (v0.13): ognuno
   accende o spegne il proprio elemento, indipendentemente dagli altri. Non
   vengono azzerati da Applica/Reset (a differenza della scala): sono una
   preferenza di visualizzazione, non legata all'insieme di oggetti. Le
   etichette di una griglia spenta le nasconde updateGridLabels. Un luogo
   digitato mentre «Luogo» è spento non compare finché non lo si riaccende. */
const layerChips = Array.from(document.querySelectorAll('#gridToggles .chip'));
function applyLayers() {
  galacticGrid.visible = layerState.galactic;
  layerChips.forEach(chip => chip.setAttribute('aria-pressed', String(layerState[chip.dataset.layer])));
  updateTerrestrialMarkers();   // aggiorna anche la visibilità dei figli della griglia terrestre
}
layerChips.forEach(chip => chip.addEventListener('click', () => {
  const name = chip.dataset.layer;
  layerState[name] = !layerState[name];
  applyLayers();
}));
applyLayers();

/* «Luogo e istante»: sezione comprimibile (v0.13). Su schermi bassi parte
   chiusa per lasciare posto alla lista oggetti; poi la decide l'utente.
   Aprendola si controlla che non copra il pannello info, come per l'apertura
   del pannello controlli. */
const whenWherePanelEl = document.getElementById('whenWherePanel');
const LOW_SCREEN = '(max-height: 699px)';
const TWO_COLUMN_SCREEN = '(max-height: 480px) and (min-width: 641px)';   // = media query a due colonne di style.css, con barra in basso affiancata (> 640px)
const defaultWhenWhereOpen = () => !window.matchMedia(LOW_SCREEN).matches || window.matchMedia(TWO_COLUMN_SCREEN).matches;
let whenWhereTouched = false;   // v0.14: true dopo che l'utente ha aperto o chiuso la sezione: da allora decide lui
whenWherePanelEl.open = defaultWhenWhereOpen();
whenWherePanelEl.querySelector('summary').addEventListener('click', () => { whenWhereTouched = true; });
whenWherePanelEl.addEventListener('toggle', () => {
  if (whenWherePanelEl.open) collapseIfOverlapping(topbarPanelEl, infoPanelEl);
});

/* Istante della griglia terrestre. All'apertura il campo è riempito con data e
   ora LOCALI del dispositivo ed è modificabile; la griglia viene orientata
   (rotazione terrestre + precessione, earth-orientation.js) per quell'istante.
   Non c'è aggiornamento continuo: per riportarla all'ora attuale c'è il
   pulsante «Adesso» (o un ricaricamento della pagina). Un valore non valido
   lascia la griglia all'ultimo istante valido. Come la modalità delle griglie,
   non viene azzerato da Applica/Reset. */
const gridTimeInput = document.getElementById('gridTimeInput');
const gridTimeNowBtn = document.getElementById('gridTimeNow');
const gridTimeInfo = document.getElementById('gridTimeInfo');
function applyGridTime() {
  const ms = parseLocalInputValue(gridTimeInput.value);
  if (Number.isNaN(ms)) {
    gridTimeInput.classList.add('invalid');
    gridTimeInfo.textContent = 'Data/ora non valida: la griglia resta all\'ultimo istante valido.';
    return;
  }
  gridTimeInput.classList.remove('invalid');
  gridTimeMs = ms;
  setGridOrientation(equatorialGrid, earthOrientationMatrix(ms));
  updateTerrestrialMarkers();
  gridTimeInfo.textContent = formatUtc(ms) + (isWithinValidatedRange(ms) ? '' :
    ` — fuori da ${VALIDATED_YEAR_FROM}–${VALIDATED_YEAR_TO}: precisione non verificata`);
}
function setGridTimeNow() {
  gridTimeInput.value = toLocalInputValue(new Date());
  applyGridTime();
}
gridTimeInput.addEventListener('input', applyGridTime);
gridTimeInput.addEventListener('change', applyGridTime);
gridTimeNowBtn.addEventListener('click', setGridTimeNow);
setGridTimeNow();

/* Luogo di osservazione: due caselle (latitudine, longitudine) in gradi
   decimali, Nord e Est positivi, latitudine GEODETICA come in GPS e mappe. Il
   luogo compare sulla griglia terrestre come marcatore (il suo zenit) con il
   cerchio dell'orizzonte a 90° da esso. Caselle vuote = nessun luogo. Un valore
   non valido (o una sola casella riempita) toglie il luogo e lo dice qui sotto,
   invece di lasciarne uno vecchio che potrebbe ingannare. Non viene azzerato da
   Applica/Reset. È ricordato SOLO in questo browser (localStorage), non
   nell'indirizzo della pagina: un link condiviso non porta con sé il luogo. */
const siteLatInput = document.getElementById('siteLatInput');
const siteLonInput = document.getElementById('siteLonInput');
const gridSiteInfo = document.getElementById('gridSiteInfo');
function applySite() {
  const lat = parseAngleInput(siteLatInput.value, 90);
  const lon = parseAngleInput(siteLonInput.value, 180);
  const latBad = Number.isNaN(lat), lonBad = Number.isNaN(lon);
  siteLatInput.classList.toggle('invalid', latBad);
  siteLonInput.classList.toggle('invalid', lonBad);
  const messages = [];
  if (latBad) messages.push('Latitudine non valida: gradi decimali da −90 a +90 (Nord positivo).');
  if (lonBad) messages.push('Longitudine non valida: gradi decimali da −180 a +180 (Est positivo).');
  if (!latBad && !lonBad && (lat === null) !== (lon === null)) messages.push('Inserisci entrambe le coordinate del luogo.');
  gridSiteInfo.textContent = messages.join(' ');
  if (typeof lat === 'number' && typeof lon === 'number' && !latBad && !lonBad) {
    siteDir = earthFixedDirection(lat, lon);
    siteLabelText = `Luogo (φ=${formatLat(lat, 3)} λ=${formatLon(lon, 3)})`;
    setHorizonCircle(equatorialGrid, horizonCircle(siteDir));
    saveSite();
  } else {
    siteDir = null;
    siteLabelText = '';
    setHorizonCircle(equatorialGrid, null);
    if (lat === null && lon === null) saveSite();   // caselle svuotate: il luogo ricordato si cancella
  }
  updateTerrestrialMarkers();
}
function saveSite() {
  try { localStorage.setItem(SITE_STORAGE_KEY, JSON.stringify({ lat: siteLatInput.value, lon: siteLonInput.value })); } catch (e) { /* archivio non disponibile: nessun effetto */ }
}
function loadSite() {
  try {
    const saved = JSON.parse(localStorage.getItem(SITE_STORAGE_KEY));
    if (saved && typeof saved.lat === 'string' && typeof saved.lon === 'string' && saved.lat.length < 40 && saved.lon.length < 40) {
      siteLatInput.value = saved.lat;
      siteLonInput.value = saved.lon;
    }
  } catch (e) { /* nessun valore ricordato o archivio non disponibile */ }
}
siteLatInput.addEventListener('input', applySite);
siteLonInput.addEventListener('input', applySite);
loadSite();
applySite();

/* =============================================================================
   PANNELLO INFO COLLASSABILE + RESIZE + DISCLAIMER
   ============================================================================= */
const infoPanelEl = document.getElementById('info');
const topbarPanelEl = document.getElementById('topbar');
// espandere un pannello chiude l'altro solo se i due si coprirebbero (schermi
// piccoli): vedi collapseIfOverlapping in ui.js
setupCollapsiblePanel(infoPanelEl, document.getElementById('infoToggle'), false, 'i', '−',
  () => { scheduleFit(); collapseIfOverlapping(infoPanelEl, topbarPanelEl); });
// avviato COLLASSATO: la lista di 205 oggetti + filtro + pulsanti + due
// select occupa molto spazio — su mobile, se partisse espanso, coprirebbe
// gran parte del canvas e renderebbe difficile ruotare/zoomare finché non
// lo si chiude a mano. L'utente lo apre quando vuole scegliere gli oggetti.
setupCollapsiblePanel(topbarPanelEl, document.getElementById('topbarToggle'), true, '☰', '−',
  () => { scheduleFit(); collapseIfOverlapping(topbarPanelEl, infoPanelEl); });
setupResizeHandler(camera, renderer, container);
renderDisclaimer(document.getElementById('disclaimer'), GM_VER);

/* =============================================================================
   DIMENSIONE DEL TESTO (v0.14) e ALTEZZA DELLA LISTA OGGETTI

   I pulsanti + e − in basso a destra scelgono una scala del testo tra FONT_STEPS
   (1 = dimensione originale). La scala è la variabile CSS --fs su <html>: in
   style.css ogni font-size e la larghezza dei pannelli sono moltiplicati per
   essa, quindi cambiano insieme pannelli, etichette 3D, suggerimento e
   disclaimer. La scelta è ricordata solo in questo browser (localStorage);
   uno script in <head> di index.html la applica prima della prima
   visualizzazione (stessa chiave).

   Con testo più grande il pannello comandi diventa più alto: fino alla 0.13 la
   lista oggetti si accorciava con riserve fisse in px (valide solo a scala 1);
   ora fitTopbar() misura. Il pannello non deve scendere sotto il primo
   elemento della barra in basso che gli sta sotto (disclaimer, pulsanti del
   testo, pulsante «i» del pannello info compresso), meno 4 px: se lo fa,
   accorcia la lista di quanto sborda (minimo 100 px × scala; 80 sui telefoni
   orizzontali con barra impilata). A scala 1 dà le stesse quote delle riserve
   della 0.13 nei layout a due colonne e impilato.
   ============================================================================= */
const FONT_STEPS = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75];
const FONT_STORAGE_KEY = 'galactomimesis.fontScale';
const fontPlusBtn = document.getElementById('fontPlus');
const fontMinusBtn = document.getElementById('fontMinus');
let fontStep = FONT_STEPS.indexOf(1);
try {
  const saved = FONT_STEPS.indexOf(parseFloat(localStorage.getItem(FONT_STORAGE_KEY)));
  if (saved >= 0) fontStep = saved;
} catch (e) { /* archivio non disponibile: scala originale */ }

const discEl = document.getElementById('disclaimer');
const fontScaleEl = document.getElementById('fontScale');
const bottomBarEl = document.getElementById('bottomBar');
const hintEl = document.getElementById('hint');
const COMPACT_STACKED_SCREEN = '(max-height: 480px) and (min-width: 560px) and (max-width: 640px)';
const LIST_MAX_PX = 220, LIST_MIN_PX = 100, LIST_MIN_COMPACT_PX = 80, LIST_COMFORT_PX = 140, FIT_GAP_PX = 4, INFO_BUTTON_PX = 42;

/** Quota (y) che il bordo inferiore del pannello comandi non deve oltrepassare. */
function topbarBottomLimit() {
  const tb = topbarPanelEl.getBoundingClientRect();
  const hOverlap = (r) => r.left < tb.right && tb.left < r.right;
  const tops = [];
  const disc = discEl.getBoundingClientRect(), fonts = fontScaleEl.getBoundingClientRect();
  if (disc.width > 0 && hOverlap(disc)) tops.push(disc.top);
  if (fonts.width > 0 && hOverlap(fonts)) tops.push(fonts.top);
  // pulsante «i» (pannello info compresso), in basso a sinistra; con la barra in
  // colonna (schermi stretti) sta sopra il disclaimer
  const bar = getComputedStyle(bottomBarEl);
  const infoTop = bar.flexDirection === 'column'
    ? disc.top - (parseFloat(bar.rowGap) || 0) - INFO_BUTTON_PX
    : bottomBarEl.getBoundingClientRect().bottom - INFO_BUTTON_PX;
  if (hOverlap({ left: 12, right: 12 + INFO_BUTTON_PX })) tops.push(infoTop);
  return (tops.length ? Math.min(...tops) : window.innerHeight - 12) - FIT_GAP_PX;
}

/** Il suggerimento «trascina per ruotare…» (in alto a destra) si nasconde se il
    pannello comandi aperto lo coprirebbe (con testo grande succede anche su
    schermi larghi). */
function updateHint() {
  hintEl.style.visibility = '';
  if (topbarPanelEl.classList.contains('collapsed') || getComputedStyle(hintEl).display === 'none') return;
  const a = hintEl.getBoundingClientRect(), b = topbarPanelEl.getBoundingClientRect();
  if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hintEl.style.visibility = 'hidden';
}

function fitTopbar(retry = true) {
  updateHint();
  fitInfo();
  const tc = document.getElementById('topbarContent');
  tc.style.maxHeight = '';
  if (topbarPanelEl.classList.contains('collapsed')) return;
  // «Luogo e istante»: finché l'utente non la apre o chiude lui, la regola dello schermo (v0.13) è provata a ogni
  // misura; se con la sezione aperta il pannello non ci sta, o lascia una lista troppo corta, resta chiusa (si apre a mano)
  if (retry && !whenWhereTouched) whenWherePanelEl.open = defaultWhenWhereOpen();
  const fs = FONT_STEPS[fontStep], k = Math.min(fs, 1);
  const minPx = (window.matchMedia(COMPACT_STACKED_SCREEN).matches ? LIST_MIN_COMPACT_PX : LIST_MIN_PX) * k;
  objectListEl.style.maxHeight = (LIST_MAX_PX * fs) + 'px';
  // quanto manca perché il pannello ci stia: lo sbordo oltre il limite più l'eventuale contenuto che scorre
  // (il pannello è già limitato in altezza dal viewport: la sua parte che scorre non si vede nel suo bordo inferiore)
  const overNow = () => topbarPanelEl.getBoundingClientRect().bottom - topbarBottomLimit() + Math.max(0, tc.scrollHeight - tc.clientHeight);
  let prevOver = Infinity, prevMax = objectListEl.style.maxHeight;
  for (let i = 0; i < 3; i++) {   // 2-3 passaggi: il primo può lasciare qualche pixel per arrotondamenti
    const over = overNow();
    if (over <= 0.5) break;
    // se accorciare la lista non serve più (a due colonne l'altezza la decide la colonna delle opzioni) si torna indietro
    if (over >= prevOver - 0.5) { objectListEl.style.maxHeight = prevMax; break; }
    prevOver = over; prevMax = objectListEl.style.maxHeight;
    objectListEl.style.maxHeight = Math.max(minPx, objectListEl.offsetHeight - over) + 'px';
  }
  const left = overNow();
  const cramped = whenWherePanelEl.open && objectListEl.offsetHeight < LIST_COMFORT_PX * k;
  if (retry && !whenWhereTouched && whenWherePanelEl.open && (left > 0.5 || cramped)) {
    whenWherePanelEl.open = false;
    return fitTopbar(false);
  }
  // ultima risorsa (testo molto grande su schermo piccolo): il pannello resta nello spazio libero e scorre al suo interno
  if (left > 0.5) tc.style.maxHeight = Math.max(96, tc.clientHeight - left) + 'px';
}

/** Con testo grande il pannello info aperto può salire fino a coprire il pulsante ☰ (in alto a sinistra): ne limita
    l'altezza (il testo scorre) lasciando libera la fascia del pulsante. A scala 1 non cambia nulla. */
const infoContentEl = document.getElementById('infoContent');
const TOP_CLEAR_PX = 12 + 40 + 4;
function fitInfo() {
  infoContentEl.style.maxHeight = '';
  if (infoPanelEl.classList.contains('collapsed')) return;
  const over = TOP_CLEAR_PX - bottomBarEl.getBoundingClientRect().top;
  if (over > 0.5) infoContentEl.style.maxHeight = Math.max(48, infoContentEl.offsetHeight - over) + 'px';
}
let fitQueued = false;
function scheduleFit() {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(() => { fitQueued = false; fitTopbar(); });
}
window.addEventListener('resize', scheduleFit);
topbarPanelEl.addEventListener('transitionend', scheduleFit);
objectFilterEl.addEventListener('input', scheduleFit);
if (typeof ResizeObserver !== 'undefined') {
  // i blocchi che cambiano altezza (righe che vanno a capo, messaggi sotto data/luogo,
  // sezione «Luogo e istante» aperta/chiusa, disclaimer): non la lista, così non c'è ciclo
  const ro = new ResizeObserver(scheduleFit);
  for (const id of ['objectFilter', 'objectListActions', 'pivotScaleRow', 'gridToggles', 'whenWherePanel', 'disclaimer', 'fontScale', 'infoContent']) {
    ro.observe(document.getElementById(id));
  }
}

function applyFontScale(save) {
  const s = FONT_STEPS[fontStep], pct = Math.round(s * 100) + '%';
  document.documentElement.style.setProperty('--fs', String(s));
  document.documentElement.classList.toggle('fsUp', s > 1);
  fontMinusBtn.disabled = fontStep === 0;
  fontPlusBtn.disabled = fontStep === FONT_STEPS.length - 1;
  fontMinusBtn.title = fontMinusBtn.disabled ? `Testo al ${pct} (minimo)` : `Riduci il testo (ora ${pct})`;
  fontPlusBtn.title = fontPlusBtn.disabled ? `Testo al ${pct} (massimo)` : `Ingrandisci il testo (ora ${pct})`;
  if (save) { try { localStorage.setItem(FONT_STORAGE_KEY, String(s)); } catch (e) { /* non ricordata */ } }
  scheduleFit();
  if (save) collapseIfOverlapping(topbarPanelEl, infoPanelEl);   // con testo più grande i due pannelli possono coprirsi
}
fontPlusBtn.addEventListener('click', () => { if (fontStep < FONT_STEPS.length - 1) { fontStep++; applyFontScale(true); } });
fontMinusBtn.addEventListener('click', () => { if (fontStep > 0) { fontStep--; applyFontScale(true); } });
applyFontScale(false);

/* =============================================================================
   RENDER LOOP
   ============================================================================= */
function animate() {
  requestAnimationFrame(animate);
  camera.updateMatrixWorld();
  clampMarkerToMaxPixels(earthMarker, camera, container.clientHeight, MAX_MARKER_PIXELS);
  for (const marker of displayedMarkers.values()) {
    clampMarkerToMaxPixels(marker, camera, container.clientHeight, MAX_MARKER_PIXELS);
    projectLabelToScreen(marker.labelEl, marker.mesh.position, camera, container);
  }
  for (const marker of [sunMarker, siteMarker]) {
    if (!marker.mesh.visible) continue;
    clampMarkerToMaxPixels(marker, camera, container.clientHeight, MAX_MARKER_PIXELS);
    projectLabelToScreen(marker.labelEl, marker.mesh.position, camera, container);
  }
  updateArmLabels();
  updateGridLabels(gridLabelEls, galacticGrid, EARTH_POS, camera, container, layerState.galactic);
  updateGridLabels(eqLabelEls, equatorialGrid, EARTH_POS, camera, container, layerState.terrestrial);
  renderer.render(scene, camera);
}
animate();

/* =============================================================================
   BOOTSTRAP DA QUERYSTRING — sovrascrive il comportamento a checkbox: se
   presente, deseleziona tutto e mostra SOLO l'oggetto indicato. In ordine
   di priorità:
   1) ?ra=&dec=&dist=&name=   oggetto personalizzato, non fa parte del catalogo
   2) ?id=<id catalogo>       es. ?id=M42 (case-insensitive)
   3) ?pos=<indice numerico>  es. ?pos=3
   Se NESSUNA di queste è presente: nessuna sovrascrittura, si parte con la
   lista a checkbox vuota (solo la Terra visibile) — l'utente sceglie con la
   nuova interfaccia, non c'è più un oggetto caricato di default.
   ============================================================================= */
const urlParams = new URLSearchParams(window.location.search);
const parsedCustom = parseCustomObjectFromQuery(urlParams);
let startupMessage = null; // avviso mostrato nel pannello info quando la querystring non è utilizzabile

if (parsedCustom) {
  uncheckAllObjectItems(objectItems);
  setDisplayedEntries([parsedCustom]);
} else if (urlParams.has('id') || urlParams.has('pos')) {
  const startIndex = resolveStartIndex(CATALOG, urlParams);
  uncheckAllObjectItems(objectItems);
  if (startIndex === -1) {
    // prima (v0.6/0.7) veniva mostrato il primo oggetto del catalogo (M42)
    // senza avviso a schermo; ora nessun oggetto + messaggio esplicito
    setDisplayedEntries([]);
    const which = urlParams.has('id') ? `id="${urlParams.get('id')}"` : `pos="${urlParams.get('pos')}"`;
    startupMessage = `Nessun oggetto trovato per ${which}. Controlla il valore (vedi catalog.json) o scegli dalla lista.`;
  } else {
    setDisplayedEntries([CATALOG[startIndex]]);
  }
} else {
  setDisplayedEntries([]);
  if (hasCustomQueryParams(urlParams)) {
    startupMessage = 'Parametri ra/dec/dist mancanti o non validi: oggetto personalizzato ignorato (ra e dec in gradi decimali, dist in anni luce).';
  }
}
if (startupMessage) showInfoMessage(document.getElementById('infoContent'), startupMessage);
