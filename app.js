// =====================================================================
// app.js — La LOGIQUE : calibration, calculs et mise à jour de l'affichage
// ---------------------------------------------------------------------
// Point d'entrée : traiter(valeurs, tempsMs), appelé par sources.js
// chaque fois qu'une mesure arrive (Bluetooth, démo ou relecture).
// =====================================================================

const $ = id => document.getElementById(id);
const zones = Object.keys(INDEX);
const zonesBranchees = zones.filter(z => INDEX[z] !== null);

// ---------- État ----------
let calibrationIncomplete = false;         // vraie si la calibration date d'avant de nouveaux capteurs
let raisonRecalibrer = null;              // texte à afficher si la calibration doit être refaite
// calibration = { version: 3, zones: { zone: [vide, maximum] }, maxDos: { zone: max },
//                 axes: { axe: { réponse: { med, bas, haut } } }, refAR }   (voir axes.js)
let calibration = chargerCalibration();
let absentDepuis = null;                   // pour le zéro automatique
let derniere = null;                       // dernières valeurs brutes { zone: valeur }
let precedente = null;                     // répartition précédente (pour savoir si on est stable)
let reference = null;                      // répartition de la position où l'on s'est installé
let stableDepuis = null;                   // depuis quand la répartition bouge peu
let horsSeuilDepuis = null;                // depuis quand on dépasse le seuil de changement
let dernierEcart = 0;                      // écart actuel avec la référence (%), affiché
let tempsActuel = 0;                       // temps de la dernière mesure (ms)
let dernierMouvement = 0;                  // temps du dernier mouvement détecté (ms)
let estAssis = false;
let echantillonsCalibration = null;        // collecte pendant une étape de calibration
let consigneCalibration = null;            // "vide" ou l'id d'une posture (utilisé par le mode démo)
let numeroPrise = 0;                       // augmente à chaque prise de calibration (mode démo)
let postureAffichee = null;                // posture confirmée, affichée à l'écran
let postureCandidate = null, debutCandidate = 0;
let postureEcran = null, candidateEcran = null, debutEcran = 0;   // posture affichée à l'écran
let derniereCleAffichee = undefined;

// ---------- Stockage de la calibration dans le navigateur ----------
function chargerCalibration() {
  try {
    const c = JSON.parse(localStorage.getItem(CLE_STOCKAGE));
    if (!c) return null;
    // Calibration faite avec moins de capteurs : il faut la refaire
    if (!c.zones || zonesBranchees.some(z => !c.zones[z])) { calibrationIncomplete = true; return null; }
    // Ancienne calibration (avant la reconnaissance par axes)
    if (c.version !== 3) { raisonRecalibrer = TEXTES.calibrationVersion; return null; }
    return c;
  } catch (e) { return null; }
}
function sauverCalibration(c) {
  try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(c)); } catch (e) {}
}

function etat(texte) {
  $("etat").textContent = texte;
  if (typeof majPastille === "function") majPastille();   // pastille de l'en-tête (onglets.js)
}

// =====================================================================
// RÉCEPTION D'UNE MESURE
// =====================================================================
function traiter(valeurs, tempsMs) {
  // Après un trou dans les données (veille, coussin éteint, dîner…), on repart à neuf :
  // le temps sans données ne compte pas comme du temps immobile.
  if (tempsActuel && tempsMs - tempsActuel > TROU_DONNEES_S * 1000) {
    estAssis = false;
    precedente = null; reference = null; stableDepuis = horsSeuilDepuis = null;
    postureAffichee = postureCandidate = null;
    dernierMouvement = tempsMs;
  }
  tempsActuel = tempsMs;
  derniere = {};
  for (const z of zones) {
    const i = INDEX[z];
    derniere[z] = (i === null || isNaN(valeurs[i])) ? null : valeurs[i];
  }
  if (echantillonsCalibration) echantillonsCalibration.push({ ...derniere });
  afficher();
}

// =====================================================================
// CALIBRATION
// =====================================================================
$("btnCalibrer").onclick = async () => {
  $("btnCalibrer").disabled = true;
  $("btnFermerCalib").hidden = true;
  $("calibResultat").innerHTML = "";
  $("calib").style.display = "block";
  const total = 1 + POSTURES.length * PRISES_PAR_POSTURE;
  let numero = 1;
  try {
    // Étape 1 : coussin vide
    $("calibDessin").innerHTML = dessinPosture(null);
    const vide = await mesurer(`Étape ${numero++} sur ${total}`, TEXTES.etapeVide, "vide", 5, 0);

    // Calibration provisoire (juste le vide) pour vérifier la stabilité des prises
    const calProvisoire = { zones: {}, maxDos: {} };
    for (const z of zonesBranchees) { calProvisoire.zones[z] = [vide.moyennes[z], 1]; calProvisoire.maxDos[z] = 1; }

    // Puis chaque posture, plusieurs fois (on se relève entre deux prises).
    // On garde TOUTES les mesures brutes (sauf les 2 premières secondes).
    const prises = {};                               // { posture: [ [mesures prise 1], [mesures prise 2] ] }
    const problemes = [];
    for (const p of POSTURES) {
      prises[p.id] = [];
      for (let k = 0; k < PRISES_PAR_POSTURE; k++) {
        $("calibDessin").innerHTML = dessinPosture(p);
        let consigne = k === 0 ? p.consigne : TEXTES.etapeReprise + p.consigne.charAt(0).toLowerCase() + p.consigne.slice(1);
        let prise = null;
        for (let essai = 1; essai <= ESSAIS_MAX_PAR_PRISE; essai++) {
          prise = await mesurer(`Étape ${numero} sur ${total} · ${p.nom} (prise ${k + 1}/${PRISES_PAR_POSTURE})`,
                                consigne, p.id, DUREE_MESURE_POSTURE, SECONDES_IGNOREES);
          if (!priseInstable(prise.echantillons, calProvisoire)) break;
          if (essai === ESSAIS_MAX_PAR_PRISE) { problemes.push(`${p.nom} : prise ${k + 1} instable, gardée quand même`); break; }
          bip(300, 0.3);
          consigne = TEXTES.priseInstable + p.consigne.charAt(0).toLowerCase() + p.consigne.slice(1);
        }
        numero++;
        prises[p.id].push(prise.echantillons);
      }
    }

    // Échelle de chaque zone : du vide au maximum (médiane de chaque prise, pour
    // ne pas prendre une valeur aberrante comme maximum)
    const zonesCal = {}, maxDos = {}, bilan = {};
    const medianesPrises = Object.values(prises).flat().map(prise => {
      const m = {};
      for (const z of zonesBranchees) m[z] = mediane(prise.map(e => e[z]));
      return m;
    });
    for (const z of zonesBranchees) {
      const max = Math.max(...medianesPrises.map(m => m[z]));
      zonesCal[z] = [vide.moyennes[z], max];
      if (DOS.includes(z)) maxDos[z] = Math.max(1, max - vide.moyennes[z]);
      bilan[z] = max > SEUIL_SATURATION ? "sature" : (max - vide.moyennes[z] < ECART_MIN_CALIBRATION ? "muet" : "ok");
    }
    const cal = { version: 3, zones: zonesCal, maxDos };

    // Apprentissage des 4 axes (axes.js) : zones de chaque réponse, sans les aberrantes
    for (const z of zonesBranchees) {
      if (bilan[z] === "muet") problemes.push(`${NOMS[z]} : ne réagit pas (fil, soudure ou capteur)`);
      if (bilan[z] === "sature") problemes.push(`${NOMS[z]} : saturé (baisse sa résistance)`);
    }
    problemes.push(...apprendreAxes(prises, cal));

    calibration = cal;
    sauverCalibration(calibration);
    calibrationIncomplete = false;
    raisonRecalibrer = null;
    postureAffichee = postureCandidate = null;
    postureEcran = candidateEcran = null; derniereCleAffichee = undefined;
    bip(1200, 0.15); setTimeout(() => bip(1500, 0.25), 200);
    $("calibDessin").innerHTML = "";
    $("calibEtape").textContent = "Terminé";
    $("calibConsigne").textContent = problemes.length ? "Calibré, mais vérifie :" : "Calibration réussie";

    // Bilan : état de chaque capteur et valeur brute moyenne dans chaque posture
    const etiquette = { ok: "✅", muet: "⚠️ muet", sature: "⚠️ saturé" };
    let html = "<table><tr><th>Capteur</th><th>État</th><th>Vide</th>" + POSTURES.map(p => `<th>${p.nom}</th>`).join("") + "</tr>";
    for (const z of zonesBranchees) {
      html += `<tr><td>${NOMS[z]}</td><td>${etiquette[bilan[z]]}</td><td>${Math.round(vide.moyennes[z])}</td>` +
              POSTURES.map(p => `<td>${Math.round(mediane(prises[p.id].flat().map(e => e[z])))}</td>`).join("") + "</tr>";
    }
    html += "</table>";
    if (problemes.length) html = `<ul class="problemes">${problemes.map(t => `<li>⚠️ ${t}</li>`).join("")}</ul>` + html;
    $("calibResultat").innerHTML = html;
  } catch (e) {
    echantillonsCalibration = null;
    bip(300, 0.5);
    $("calibDessin").innerHTML = "";
    $("calibEtape").textContent = "Échec";
    $("calibConsigne").textContent = "Calibration interrompue : " + e.message;
  }
  consigneCalibration = null;
  $("calibBoutons").hidden = true;
  $("calibCompte").textContent = "";
  $("calibRecus").textContent = "";
  $("btnFermerCalib").hidden = false;
  $("btnCalibrer").disabled = !sourceActive();
  afficher();
};

$("btnFermerCalib").onclick = () => { $("calib").style.display = "none"; };

// Attend que la personne appuie sur « Je suis prêt », puis fait la moyenne des valeurs
// reçues pendant « duree » secondes (en ignorant les « ignorer » premières secondes,
// le temps de bien se placer après avoir appuyé).
async function mesurer(etape, consigne, type, duree, ignorer) {
  $("calibEtape").textContent = etape;
  $("calibConsigne").textContent = consigne;
  $("calibRecus").textContent = "";
  $("calibCompte").textContent = "";
  consigneCalibration = type;
  numeroPrise++;
  await attendrePret();
  bip(990, 0.3);                                   // bip long : la mesure commence
  echantillonsCalibration = [];
  for (let s = duree; s > 0; s--) {
    $("calibCompte").textContent = "Mesure... " + s;
    if (duree - s === ignorer) echantillonsCalibration = [];
    $("calibRecus").textContent = echantillonsCalibration.length + " mesures reçues";
    await pause(1000);
  }
  const echantillons = echantillonsCalibration;
  echantillonsCalibration = null;
  if (echantillons.length < 2) {
    throw new Error("aucune donnée reçue. Vérifie que le coussin est connecté (ou que le mode démo est actif).");
  }
  const moyennes = {};
  for (const z of zonesBranchees) {
    moyennes[z] = echantillons.reduce((s, e) => s + e[z], 0) / echantillons.length;
  }
  return { moyennes, echantillons };   // la moyenne ET toutes les mesures brutes
}
const pause = ms => new Promise(r => setTimeout(r, ms));

// Affiche les boutons « Je suis prêt » et « Annuler » et attend un clic.
// Pas de limite de temps : la personne prend le temps qu'il faut pour se placer.
function attendrePret() {
  return new Promise((ok, echec) => {
    $("calibBoutons").hidden = false;
    $("btnPret").focus();
    $("btnPret").onclick = () => { $("calibBoutons").hidden = true; ok(); };
    $("btnAnnulerCalib").onclick = () => { $("calibBoutons").hidden = true; echec(new Error("annulée.")); };
  });
}

// Petit bip (pour suivre la calibration sans regarder l'écran)
let audio = null;
function bip(freq = 880, duree = 0.15) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + duree);
  } catch (e) {}
}

// =====================================================================
// CALCULS
// =====================================================================
// Normalisation : 0 = aucun contact, 1,0 = la plus forte pression vue pendant la calibration.
function normaliser(brut) {
  return normaliserAvec(brut, calibration ? calibration.zones : null);
}
function normaliserAvec(brut, zonesCal) {
  const n = {};
  for (const z of zones) {
    if (brut[z] === null || brut[z] === undefined) { n[z] = null; continue; }
    if (zonesCal && zonesCal[z]) {
      const [vide, reference] = zonesCal[z];
      const etendue = reference - vide;
      n[z] = etendue > 0 ? Math.max(0, (brut[z] - vide) / etendue) : 0;
    } else {
      n[z] = brut[z] / 4095 * 1.5;              // sans calibration : estimation grossière
    }
  }
  return n;
}

// Écart entre deux ensembles de valeurs normalisées (distance « à vol d'oiseau »)
function distance(a, b) {
  let somme = 0;
  for (const z of zonesBranchees) {
    if (a[z] === null || a[z] === undefined || b[z] === null || b[z] === undefined) continue;
    somme += (a[z] - b[z]) ** 2;
  }
  return Math.sqrt(somme);
}

// Sans calibration : on se rabat sur l'équilibre gauche/droite.
// (Avec calibration, c'est axes.js qui reconnaît la posture.)
function reconnaitrePosture(partGauche) {
  const parId = id => POSTURES.find(p => p.id === id) || POSTURES[0];
  if (partGauche === null) return POSTURES[0];
  if (partGauche >= SEUIL_COTE) return parId("gauche");
  if (partGauche <= 1 - SEUIL_COTE) return parId("droite");
  return POSTURES[0];
}

// Une posture n'est affichée que si elle dure DUREE_CONFIRMATION_POSTURE
function confirmerPosture(p) {
  if (!p) { postureAffichee = postureCandidate = null; return null; }
  if (!postureAffichee) { postureAffichee = postureCandidate = p; debutCandidate = tempsActuel; return p; }
  const cle = x => x.cle || x.id;                  // la combinaison complète des axes
  if (!postureCandidate || cle(p) !== cle(postureCandidate)) { postureCandidate = p; debutCandidate = tempsActuel; }
  if (cle(postureCandidate) !== cle(postureAffichee) && tempsActuel - debutCandidate >= DUREE_CONFIRMATION_POSTURE) {
    postureAffichee = postureCandidate;
  }
  return postureAffichee;
}

// Posture affichée à l'écran : change dès que la nouvelle posture dure
// DUREE_AFFICHAGE_POSTURE (0 = tout de suite). Les statistiques, elles,
// utilisent confirmerPosture et son délai plus long.
function postureAAfficher(p) {
  const cle = x => x ? (x.cle || x.id) : null;
  if (!p) { postureEcran = candidateEcran = null; return null; }
  if (cle(p) !== cle(candidateEcran)) { candidateEcran = p; debutEcran = tempsActuel; }
  if (!postureEcran || tempsActuel - debutEcran >= DUREE_AFFICHAGE_POSTURE) postureEcran = candidateEcran;
  else if (cle(postureEcran) === cle(p)) postureEcran = p;
  return postureEcran;
}

// Couleur selon le niveau de pression (dégradé défini dans config.js)
function couleur(v) {
  const arrets = COULEURS_PRESSION.map(([niveau, hex]) => [niveau, hexVersRgb(hex)]);
  v = Math.max(arrets[0][0], Math.min(arrets[arrets.length - 1][0], v));
  for (let k = 1; k < arrets.length; k++) {
    if (v <= arrets[k][0]) {
      const [a, ca] = arrets[k - 1], [b, cb] = arrets[k];
      const t = (v - a) / (b - a);
      return "rgb(" + ca.map((c, i) => Math.round(c + (cb[i] - c) * t)).join(",") + ")";
    }
  }
  return COULEURS_PRESSION[COULEURS_PRESSION.length - 1][1];
}
function hexVersRgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
}

// =====================================================================
// AFFICHAGE
// =====================================================================
function afficher() {
  if (!derniere) return;
  const n = normaliser(derniere);

  // --- Présence ---
  const assise = ASSISE.filter(z => n[z] !== null);
  const charge = assise.reduce((s, z) => s + n[z], 0) / Math.max(1, assise.length);
  const etaitAssis = estAssis;
  estAssis = charge > SEUIL_PRESENCE;
  if (estAssis && !etaitAssis) dernierMouvement = tempsActuel;   // on vient de s'asseoir

  // --- Changement de position ---
  const mouvement = detecterChangementPosition(n);
  zeroAutomatique();
  $("presence").textContent = estAssis ? TEXTES.assis : TEXTES.absent;
  $("presence").style.color = estAssis ? "var(--ok)" : "var(--doux)";

  // --- Immobilité ---
  if (estAssis) {
    const s = Math.max(0, Math.floor((tempsActuel - dernierMouvement) / 1000));
    $("immobile").textContent = Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") + " s";
    $("ecartPosition").textContent = reference
      ? TEXTES.ecartPosition.replace("{pct}", Math.round(dernierEcart)).replace("{seuil}", SEUIL_CHANGEMENT_POSITION)
      : TEXTES.ecartEnMouvement;
  } else {
    $("immobile").textContent = "--";
    $("ecartPosition").textContent = "";
  }

  // --- Silhouette : couleur et pourcentage de chaque zone ---
  const totalAssise = assise.reduce((s, z) => s + n[z], 0);
  for (const z of zones) {
    const forme = $("z_" + z), texte = $("t_" + z);
    if (!forme) continue;
    if (n[z] === null) {
      forme.style.fill = COULEUR_NON_BRANCHE;
      forme.style.stroke = "#bbb";
      forme.style.strokeDasharray = "4 3";
      texte.textContent = "";
      continue;
    }
    forme.style.fill = couleur(n[z]);
    forme.style.stroke = "none";
    forme.style.strokeDasharray = "";
    texte.style.fill = n[z] > 0.8 ? "#fff" : "#4a1b0c";
    if (ASSISE.includes(z)) {
      texte.textContent = totalAssise > 0.05 ? Math.round(n[z] / totalAssise * 100) + "%" : "";
    } else {
      texte.textContent = n[z] > 0.05 ? Math.round(Math.min(n[z], 1.5) * 100) + "%" : "";
    }
  }

  // --- Équilibre gauche / droite ---
  const g = GAUCHE.filter(z => n[z] !== null).reduce((s, z) => s + n[z], 0);
  const d = DROITE.filter(z => n[z] !== null).reduce((s, z) => s + n[z], 0);
  let pg = null;                                   // part du poids à gauche (0 à 1)
  if (g + d > 0.05) {
    pg = g / (g + d);
    $("curseur").style.left = ((1 - pg) * 100) + "%";   // va à gauche quand on penche à gauche
    $("pctG").textContent = "G " + Math.round(pg * 100) + " %";
    $("pctD").textContent = "D " + Math.round((1 - pg) * 100) + " %";
  } else {
    $("curseur").style.left = "50%";
    $("pctG").textContent = "G --";
    $("pctD").textContent = "D --";
  }

  // --- Posture : les 4 axes (axes.js), combinés en une posture ---
  const axes = estAssis ? reconnaitreAxes(derniere) : null;
  const instantanee = !estAssis ? null : axes ? composerPosture(axes) : reconnaitrePosture(pg);
  // posture COMPTÉE (journée, changements) : doit durer DUREE_CONFIRMATION_POSTURE
  const posture = confirmerPosture(instantanee);
  // posture AFFICHÉE : tout de suite (après DUREE_AFFICHAGE_POSTURE)
  const affichee = postureAAfficher(instantanee);
  afficherAxes(axes);

  // --- Dos (axe « dos » si calibré, sinon seuil simple) ---
  const appuye = axes && axes.dos ? axes.dos === "appuye" : DOS.filter(z => n[z] !== null).some(z => n[z] > SEUIL_DOS);
  $("dos").textContent = !estAssis ? "--" : (appuye ? TEXTES.dosAppuye : TEXTES.dosDecolle);

  $("infoCalib").textContent = texteCalibration();
  const cleAffichee = affichee ? (affichee.cle || affichee.id) : null;
  if (cleAffichee !== derniereCleAffichee) {
    derniereCleAffichee = cleAffichee;
    $("dessinPosture").innerHTML = dessinPosture(affichee);
    $("posture").textContent = affichee ? affichee.nom : "--";
    $("posture").style.color = !affichee ? "var(--doux)" : (affichee.bonne ? "var(--ok)" : "var(--alerte)");
  }

  // --- Ajout de cette mesure au résumé de la journée (journee.js) ---
  if (typeof compterJournee === "function" && typeof sourceActive === "function" && sourceActive()) {
    const aDos = DOS.some(z => n[z] !== null);
    compterJournee({
      temps: tempsActuel,
      assis: estAssis,
      partGauche: pg,
      dosAppuye: aDos ? appuye : null,
      mouvement: mouvement,
      immobileMs: estAssis ? tempsActuel - dernierMouvement : 0,
      posture: posture ? posture.id : null,
      axes: axes ? { cote: axes.cote, jambes: axes.jambes, bassin: axes.bassin, dos: axes.dos } : null,
    });
  }
}

// Affichage des 4 axes dans l'onglet En direct
function afficherAxes(a) {
  if (!a) { $("axesDirect").innerHTML = "--"; return; }
  const ligne = (axe, val, extra = "") => val === null ? "" :
    `<div><span>${AXES[axe].titre}</span><strong>${AXES[axe].noms[val]}${extra}</strong></div>`;
  $("axesDirect").innerHTML =
    ligne("cote", a.cote) + ligne("jambes", a.jambes) +
    ligne("bassin", a.bassin, a.degre === null ? "" : ` · ${Math.round(a.degre * 100)} %`) +
    ligne("dos", a.dos);
}

// CHANGEMENT DE POSITION
// Répartition du poids sur l'assise, en % (les zones de l'assise font 100 %), plus le dos
// en % de sa pression maximale.
function repartition(n) {
  const assise = ASSISE.filter(z => n[z] !== null);
  const total = assise.reduce((t, z) => t + n[z], 0);
  const r = {};
  for (const z of assise) r[z] = total > 0 ? n[z] / total * 100 : 0;
  for (const z of DOS) if (n[z] !== null) r[z] = Math.min(150, n[z] * 100);
  return r;
}
// Plus grand écart entre deux répartitions : séparément pour l'assise et pour le dos
function ecarts(a, b) {
  let assise = 0, dos = 0;
  for (const z in a) {
    if (b[z] === undefined) continue;
    const d = Math.abs(a[z] - b[z]);
    if (DOS.includes(z)) dos = Math.max(dos, d); else assise = Math.max(assise, d);
  }
  return { assise, dos };
}
// Retourne true au moment où l'on détecte un vrai changement de position.
//  1. Tant qu'on bouge, pas de référence : le compteur d'immobilité reste à 0.
//  2. Stable (variation < SEUIL_PETIT_AJUSTEMENT) pendant DUREE_STABLE_S → position de référence.
//  3. Écart avec la référence > SEUIL_CHANGEMENT_POSITION pendant DUREE_MIN_CHANGEMENT_S
//     → changement de position : on recommence à 1.
//  Les petits ajustements (sous le seuil) sont ignorés : on reste « immobile ».
function detecterChangementPosition(n) {
  const r = repartition(n);
  const variation = precedente ? ecarts(r, precedente) : { assise: 100, dos: 100 };
  precedente = r;
  if (!estAssis) { reference = null; stableDepuis = horsSeuilDepuis = null; return false; }

  const stable = variation.assise < SEUIL_PETIT_AJUSTEMENT && variation.dos < SEUIL_CHANGEMENT_DOS;
  if (!stable) stableDepuis = null;
  else if (stableDepuis === null) stableDepuis = tempsActuel;

  if (!reference) {
    dernierMouvement = tempsActuel;                         // on est en train de s'installer
    if (stableDepuis !== null && tempsActuel - stableDepuis >= DUREE_STABLE_S * 1000) reference = r;
    return false;
  }

  const e = ecarts(r, reference);
  dernierEcart = e.assise;
  const change = e.assise > SEUIL_CHANGEMENT_POSITION || e.dos > SEUIL_CHANGEMENT_DOS;
  if (!change) { horsSeuilDepuis = null; return false; }
  if (horsSeuilDepuis === null) horsSeuilDepuis = tempsActuel;
  if (tempsActuel - horsSeuilDepuis < DUREE_MIN_CHANGEMENT_S * 1000) return false;

  // Vrai changement de position
  dernierMouvement = tempsActuel;
  reference = null; horsSeuilDepuis = null;
  return true;
}

// ZÉRO AUTOMATIQUE : les capteurs et le gel « dérivent » un peu avec le temps et la chaleur.
// Quand personne n'est assis depuis DELAI_ZERO_AUTO_S, on rapproche doucement le « vide »
// de la mesure actuelle (seulement si elle reste basse, pour ignorer un sac posé sur le coussin).
let derniereSauvegardeZero = 0;
function zeroAutomatique() {
  if (estAssis || !calibration || echantillonsCalibration) { absentDepuis = null; return; }
  if (absentDepuis === null) absentDepuis = tempsActuel;
  if (tempsActuel - absentDepuis < DELAI_ZERO_AUTO_S * 1000) return;
  for (const z of zonesBranchees) {
    const [vide, max] = calibration.zones[z];
    if (derniere[z] === null || Math.abs(derniere[z] - vide) > ECART_MIN_CALIBRATION) continue;
    calibration.zones[z][0] = vide * 0.98 + derniere[z] * 0.02;
  }
  if (tempsActuel - derniereSauvegardeZero > 60000) { sauverCalibration(calibration); derniereSauvegardeZero = tempsActuel; }
}

function texteCalibration() {
  if (!calibration) return raisonRecalibrer || (calibrationIncomplete ? TEXTES.calibrationCapteurs : TEXTES.pasCalibre);
  return calibration.axes ? TEXTES.calibre : TEXTES.calibrationAncienne;
}

// ---------- État initial : silhouette « vide » et légende ----------
(function initialiser() {
  const legende = document.querySelectorAll(".legende .l1, .legende .l2, .legende .l3, .legende .l4");
  legende.forEach((el, i) => {
    const arret = COULEURS_PRESSION[Math.min(i, COULEURS_PRESSION.length - 1)];
    el.style.background = arret[1];
  });
  document.querySelector(".legende .l0").style.background = COULEUR_NON_BRANCHE;

  // Un seul capteur de dos : une seule grande zone au centre du dos sur la silhouette
  const dosBranches = DOS.filter(z => INDEX[z] !== null);
  if (dosBranches.length === 1) {
    const seul = dosBranches[0];
    for (const z of DOS) {
      if (z === seul) continue;
      $("z_" + z).style.display = "none";
      $("t_" + z).style.display = "none";
    }
    $("z_" + seul).setAttribute("x", 110);
    $("z_" + seul).setAttribute("width", 80);
    $("t_" + seul).setAttribute("x", 150);
  }

  derniere = Object.fromEntries(zones.map(z => [z, INDEX[z] === null ? null : 0]));
  afficher();
  precedente = null; reference = null; stableDepuis = horsSeuilDepuis = null;
  $("presence").textContent = "--";
  $("presence").style.color = "";
  $("dessinPosture").innerHTML = dessinPosture(null);
  $("infoCalib").textContent = texteCalibration();
})();
