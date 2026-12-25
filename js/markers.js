/* =============================================================================
   markers.js — marcatori 3D e inquadratura camera

   Multi-oggetto: il registro dei marcatori attivi, i colori e la UI a
   selezione multipla vivono in main.js; questo modulo fornisce i mattoni.
   - createObjectMarker() è una fabbrica: main.js la chiama una volta per
     ciascun oggetto visualizzato.
   - computeFraming() accetta un ARRAY di punti (Terra + tutti gli oggetti).
   - removeObjectMarker() e updateMarkerLine() liberano le risorse GPU
     (dispose) di ciò che rimuovono: nelle v0.6/0.7 le geometrie restavano
     allocate (misurato: +9 geometrie per ogni Applica+Reset con 3 oggetti,
     +3 per ogni cambio di perno).
   ============================================================================= */
import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.185.1/three.module.min.js";

/* Doppio livello per ciascun marcatore: una mesh 3D (cresce avvicinandosi)
   più un punto a dimensione fissa in pixel (sizeAttenuation:false,
   depthTest:false, renderOrder alto) — perché la sola mesh scende sotto il
   pixel e sparisce zoomando indietro. */
function createMarkerPair(scene, color) {
  const geo = new THREE.SphereGeometry(1, 24, 24);
  const mat = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  const dotMat = new THREE.PointsMaterial({ color, size: 7, sizeAttenuation: false, depthTest: false });
  const dotGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0)]);
  const dot = new THREE.Points(dotGeo, dotMat);
  dot.renderOrder = 999;
  scene.add(dot);

  return { mesh, dot };
}

/** Marcatore Terra — azzurro intenso, posizione fissa (EARTH_POS). */
export function createEarthMarker(scene, earthPos) {
  const marker = createMarkerPair(scene, 0x1ec8ff);
  marker.mesh.position.copy(earthPos);
  marker.dot.geometry.setFromPoints([earthPos]);
  return marker;
}

/** Marcatore di un oggetto (rosso intenso di default). Fabbrica riusabile:
    oggi ne viene creata una sola istanza (l'oggetto selezionato), ma può
    essere chiamata più volte per marcatori aggiuntivi. */
export function createObjectMarker(scene, color = 0xff2b2b) {
  const marker = createMarkerPair(scene, color);
  marker.line = null;
  return marker;
}

/** Aggiorna posizione e dimensione "naturale" (dipendente dalla distanza,
    solo per visibilità — non è la dimensione fisica reale) di un marcatore
    oggetto. La dimensione naturale è solo una base: viene poi limitata a un
    massimo in pixel a ogni frame da clampMarkerToMaxPixels(), altrimenti
    zoomando molto vicino la mesh crescerebbe senza limite riempiendo lo
    schermo. */
export function updateObjectMarker(marker, position, markerScale) {
  marker.mesh.position.copy(position);
  marker.baseScale = markerScale;
  marker.mesh.scale.setScalar(Math.max(markerScale, 0.001));
  marker.dot.geometry.setFromPoints([position]);
}

/** Sposta un marcatore GIÀ CREATO riscrivendo sul posto la posizione del punto
    (v0.11): updateObjectMarker ricrea l'attributo a ogni chiamata, qui invece
    si aggiorna a ogni cambio di ora/scala/luogo senza allocare nulla. Il
    bounding sphere va ricalcolato, altrimenti il punto verrebbe scartato dal
    frustum culling nella posizione vecchia. */
export function moveMarker(marker, position, markerScale) {
  marker.mesh.position.copy(position);
  marker.baseScale = markerScale;
  marker.mesh.scale.setScalar(Math.max(markerScale, 0.001));
  const attr = marker.dot.geometry.attributes.position;
  attr.setXYZ(0, position.x, position.y, position.z);
  attr.needsUpdate = true;
  marker.dot.geometry.computeBoundingSphere();
}

/** Mostra/nasconde mesh, punto ed etichetta di un marcatore. */
export function setMarkerVisible(marker, visible) {
  marker.mesh.visible = visible;
  marker.dot.visible = visible;
  if (!visible && marker.labelEl) marker.labelEl.style.display = 'none';
}

/* =============================================================================
   TETTO MASSIMO IN PIXEL PER LA MESH DEI MARCATORI

   La mesh (a differenza del "dot" a dimensione fissa, che serve solo a non
   sparire) cresce avvicinandosi, in base a baseScale — utile per un effetto
   di avvicinamento, ma senza un limite diventerebbe enorme quando la camera
   è molto vicina (controls.minRadius). Questa funzione ricalcola, a ogni
   frame, la scala massima in unità di mondo che corrisponde a maxPixels di
   diametro sullo schermo alla distanza ATTUALE della camera, e usa la più
   piccola tra quella e baseScale — quindi la mesh non supera mai maxPixels,
   ma può restare più piccola quando la distanza naturale lo prevede già.

   Formula: un oggetto di raggio r a distanza d dalla camera sottende un
   diametro in pixel pari a r * H / (d * tan(fov/2)), con H altezza del
   viewport in pixel — proiezione prospettica standard, non
   un'approssimazione grossolana. */
export function clampMarkerToMaxPixels(marker, camera, viewportHeightPx, maxPixels) {
  if (marker.baseScale === undefined) return;
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const dist = camera.position.distanceTo(marker.mesh.position);
  const maxWorldRadius = (maxPixels * dist * Math.tan(fovRad / 2)) / viewportHeightPx;
  const cappedScale = Math.min(marker.baseScale, maxWorldRadius);
  marker.mesh.scale.setScalar(Math.max(cappedScale, 0.001));
}

/** Linea tra due punti, associata a un marcatore (rimuove quella precedente
    se presente — utile quando la posizione dell'oggetto cambia). */
export function updateMarkerLine(scene, marker, pointA, pointB, material) {
  if (marker.line) {
    scene.remove(marker.line);
    marker.line.geometry.dispose(); // il materiale è condiviso tra tutte le linee: non va rilasciato qui
  }
  const geo = new THREE.BufferGeometry().setFromPoints([pointA, pointB]);
  marker.line = new THREE.Line(geo, material);
  scene.add(marker.line);
}

export function removeObjectMarker(scene, marker) {
  scene.remove(marker.mesh);
  scene.remove(marker.dot);
  marker.mesh.geometry.dispose();
  marker.mesh.material.dispose();
  marker.dot.geometry.dispose();
  marker.dot.material.dispose();
  if (marker.line) {
    scene.remove(marker.line);
    marker.line.geometry.dispose(); // materiale della linea condiviso (lineMat in main.js): non rilasciarlo
    marker.line = null;
  }
}

/* =============================================================================
   INQUADRATURA AUTOMATICA — generalizzata a un numero qualsiasi di punti

   Una sfera immaginaria centrata sul perno, di raggio pari alla PIÙ GRANDE
   tra le distanze dal perno di tutti i punti forniti, contiene sempre tutti
   i punti. Una camera posizionata a distanza (raggio/sin(metà FOV)) da
   quella sfera, con margine, li vede sempre tutti — qualunque sia l'angolo
   di rotazione. Proprietà geometrica esatta, non un'approssimazione.

   Con esattamente 2 punti [EARTH_POS, posOggetto] si comporta in modo
   IDENTICO alla versione precedente (verificato: max di 2 distanze e media
   di 2 punti sono la stessa cosa scritta con Math.max/multiplyScalar(0.5)
   diretti, solo generalizzata). Pronta a ricevere più punti in futuro.
   ============================================================================= */
export function computeFraming(points, pivotTarget, fovRad) {
  const boundRadius = Math.max(...points.map(p => p.distanceTo(pivotTarget)));

  const sum = points.reduce((acc, p) => acc.add(p), new THREE.Vector3());
  const midPoint = sum.multiplyScalar(1 / points.length).sub(pivotTarget);
  const midDir = midPoint.lengthSq() > 1e-6 ? midPoint.normalize() : new THREE.Vector3(0, 0, 1);

  let refUp = new THREE.Vector3(0, 0, 1);
  if (Math.abs(midDir.dot(refUp)) > 0.98) refUp = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(midDir, refUp).normalize();
  const vert = new THREE.Vector3().crossVectors(midDir, side).normalize();
  const tiltRad = THREE.MathUtils.degToRad(25);
  const perpDir = new THREE.Vector3()
    .addScaledVector(side, Math.cos(tiltRad))
    .addScaledVector(vert, Math.sin(tiltRad))
    .normalize();

  const padding = 1.4;
  const fitDistance = (boundRadius * padding) / Math.sin(fovRad / 2);

  return {
    fitDistance,
    theta: Math.atan2(perpDir.y, perpDir.x),
    phi: Math.acos(perpDir.z)
  };
}
