// =====================================================================
// axes.js — RECONNAISSANCE DE LA POSTURE PAR AXES
// ---------------------------------------------------------------------
// Au lieu de choisir UNE posture parmi 7, on répond à 4 questions
// indépendantes, puis on combine les réponses :
//
//   Jambes : aucune · gauche croisée · droite croisée
//   Côté   : centre · gauche · droite
//   Bassin : normal · avachi
//   Dos    : appuyé · décollé
//
//   ex. « Avachi · penché à gauche · jambe droite croisée »
//
// La calibration (7 postures, 2 prises) sert à apprendre, pour chaque axe,
// la ZONE de valeurs de chaque réponse (médiane ± 2 écarts-types, après avoir
// retiré les mesures aberrantes). Les combinaisons n'ont pas besoin d'être
// calibrées.
// =====================================================================

// Quelles postures de la calibration servent d'exemples pour chaque réponse
const AXES = {
  jambes: {
    titre: "Jambes",
    classes: { aucune: ["droit", "gauche", "droite", "avant", "avachi"], gauche: ["jambeG"], droite: ["jambeD"] },
    noms: { aucune: "Pas croisées", gauche: "Gauche croisée", droite: "Droite croisée" },
  },
  cote: {
    titre: "Côté",
    classes: { centre: ["droit", "avant", "avachi", "jambeG", "jambeD"], gauche: ["gauche"], droite: ["droite"] },
    noms: { centre: "Centré", gauche: "Penché à gauche", droite: "Penché à droite" },
  },
  bassin: {
    titre: "Bassin",
    classes: { normal: ["droit", "gauche", "droite", "avant", "jambeG", "jambeD"], avachi: ["avachi"] },
    noms: { normal: "Normal", avachi: "Avachi" },
  },
  dos: {
    titre: "Dos",
    classes: { appuye: ["droit", "avachi"], decolle: ["avant", "gauche", "droite"] },
    noms: { appuye: "Appuyé", decolle: "Décollé" },
  },
};
// Pour l'axe Côté : quelle réponse « jambes » correspond à chaque posture de calibration
const JAMBES_DE_LA_POSTURE = { jambeG: "gauche", jambeD: "droite" };

// ---------------------------------------------------------------------
// 1. MESURES DE BASE d'un échantillon brut
//    tot : poids total sur l'assise · wR / wF : part de l'arrière / de l'avant
//    aR / aF : déséquilibre gauche-droite à l'arrière / à l'avant (+ = gauche)
//    dos : pression du dos par rapport à son maximum (0 à 1,5)
// ---------------------------------------------------------------------
function mesuresDeBase(brut, cal) {
  const v = z => (INDEX[z] === null || brut[z] === null || brut[z] === undefined)
    ? 0 : Math.max(0, brut[z] - cal.zones[z][0]);
  const g = v("FG"), d = v("FD"), gv = v("CG"), dv = v("CD");
  const ar = g + d, av = gv + dv, tot = ar + av;
  const zonesDos = DOS.filter(z => INDEX[z] !== null);
  const dos = zonesDos.length ? Math.min(1.5, Math.max(...zonesDos.map(z => v(z) / (cal.maxDos[z] || 1)))) : null;
  return {
    tot,
    wR: tot ? ar / tot : 0, wF: tot ? av / tot : 0,
    aR: ar ? (g - d) / ar : 0, aF: av ? (gv - dv) / av : 0,
    dos,
  };
}

// Fiabilité de l'arrière : 0 quand il porte moins de PART_ARRIERE_MIN du poids
// (ex. avachi), 1 quand il en porte le double. Sous ce seuil, ses valeurs sont
// trop petites : le moindre bruit change beaucoup le rapport gauche/droite.
const fiabiliteArriere = wR => Math.max(0, Math.min(1, (wR - PART_ARRIERE_MIN) / PART_ARRIERE_MIN));

// ---------------------------------------------------------------------
// 2. LA VALEUR DE CHAQUE AXE
// ---------------------------------------------------------------------
// Jambes : une jambe croisée crée un déséquilibre à l'AVANT dans le sens
// OPPOSÉ à l'arrière (la cuisse du dessous porte l'autre jambe).
// Pencher, au contraire, déséquilibre l'avant et l'arrière dans le MÊME sens.
const valeurJambes = m => m.aF - m.aR * fiabiliteArriere(m.wR);

// Côté : sans jambe croisée, on combine l'arrière et l'avant selon le poids
// que chacun porte. Avec une jambe croisée, l'avant est faussé par la jambe :
// on regarde seulement l'arrière, par rapport à ta position « jambe croisée »
// de la calibration.
function valeurCote(m, jambes, cal) {
  const f = fiabiliteArriere(m.wR);
  if (jambes === "aucune" || !cal.refAR || cal.refAR[jambes] === undefined) {
    const poids = m.wR * f + m.wF;
    return poids > 0 ? (m.wR * f * m.aR + m.wF * m.aF) / poids : 0;
  }
  return f * (m.aR - cal.refAR[jambes]);
}
const valeurBassin = m => m.wF;           // part du poids à l'avant de l'assise
const valeurDos = m => m.dos;

// ---------------------------------------------------------------------
// 3. OUTILS STATISTIQUES
// ---------------------------------------------------------------------
function quantile(tri, q) {
  if (!tri.length) return 0;
  const pos = (tri.length - 1) * q, b = Math.floor(pos), r = pos - b;
  return tri[b + 1] !== undefined ? tri[b] + r * (tri[b + 1] - tri[b]) : tri[b];
}
const mediane = vals => quantile([...vals].sort((a, b) => a - b), 0.5);
// Règle de Tukey : garde les valeurs dans [Q1 − 1,5 IQR ; Q3 + 1,5 IQR].
// L'écart interquartile a un minimum (IQR_MIN) : quand les mesures sont très
// stables, un IQR minuscule ferait passer le moindre bruit pour une aberration.
function limitesTukey(vals) {
  const tri = [...vals].sort((a, b) => a - b);
  const q1 = quantile(tri, 0.25), q3 = quantile(tri, 0.75), iqr = Math.max(q3 - q1, IQR_MIN);
  return [q1 - 1.5 * iqr, q3 + 1.5 * iqr];
}
function ecartType(vals) {
  if (vals.length < 2) return 0;
  const moy = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.sqrt(vals.reduce((t, x) => t + (x - moy) ** 2, 0) / (vals.length - 1));
}

// Filtre physique : retire les mesures où le poids total chute de plus de
// moitié par rapport au reste de la prise (on s'est soulevé, on a bougé)
function filtrePhysique(mesures) {
  const med = mediane(mesures.map(m => m.tot));
  return mesures.filter(m => m.tot >= FILTRE_POIDS_MIN * med);
}

// Une prise est « instable » si trop de ses mesures sont aberrantes
// (filtre physique + Tukey sur chaque axe à l'intérieur de la prise)
function priseInstable(brutes, cal) {
  const toutes = brutes.map(b => mesuresDeBase(b, cal));
  const gardees = filtrePhysique(toutes);
  let aberrantes = toutes.length - gardees.length;
  const valeurs = [gardees.map(valeurJambes), gardees.map(valeurBassin), gardees.map(m => m.aR), gardees.map(m => m.aF)];
  if (gardees[0] && gardees[0].dos !== null) valeurs.push(gardees.map(valeurDos));
  const horsLimite = new Set();
  for (const vals of valeurs) {
    const [bas, haut] = limitesTukey(vals);
    vals.forEach((x, i) => { if (x < bas || x > haut) horsLimite.add(i); });
  }
  aberrantes += horsLimite.size;
  return toutes.length > 0 && aberrantes / toutes.length > PART_ABERRANTE_MAX;
}

// ---------------------------------------------------------------------
// 4. APPRENTISSAGE (à la fin de la calibration)
//    prises = { posture: [ [échantillons bruts de la prise 1], [prise 2] ] }
// ---------------------------------------------------------------------
function apprendreAxes(prises, cal) {
  // Mesures de base, après le filtre physique (prise par prise)
  const mesures = {};
  for (const id in prises) mesures[id] = prises[id].flatMap(p => filtrePhysique(p.map(b => mesuresDeBase(b, cal))));

  // Référence de l'arrière quand une jambe est croisée (pour l'axe Côté)
  cal.refAR = {};
  for (const [id, jambes] of Object.entries(JAMBES_DE_LA_POSTURE)) {
    if (mesures[id] && mesures[id].length) cal.refAR[jambes] = mediane(mesures[id].map(m => m.aR));
  }

  const valeur = {
    jambes: (m) => valeurJambes(m),
    cote: (m, id) => valeurCote(m, JAMBES_DE_LA_POSTURE[id] || "aucune", cal),
    bassin: (m) => valeurBassin(m),
    dos: (m) => valeurDos(m),
  };

  cal.axes = {};
  const avertissements = [];
  for (const [axe, def] of Object.entries(AXES)) {
    if (axe === "dos" && !DOS.some(z => INDEX[z] !== null)) continue;
    cal.axes[axe] = {};
    for (const [classe, postures] of Object.entries(def.classes)) {
      let vals = postures.flatMap(id => (mesures[id] || []).map(m => valeur[axe](m, id)));
      if (!vals.length) continue;
      const [bas, haut] = limitesTukey(vals);
      vals = vals.filter(x => x >= bas && x <= haut);              // retire les aberrantes
      const med = mediane(vals), et = ecartType(vals);
      const demi = Math.max(ZONE_DEMI_LARGEUR_MIN, NB_ECARTS_TYPES * et);
      cal.axes[axe][classe] = { med, bas: med - demi, haut: med + demi };
    }
    // Zones qui se chevauchent → avertissement
    const classes = Object.entries(cal.axes[axe]);
    for (let i = 0; i < classes.length; i++) {
      for (let j = i + 1; j < classes.length; j++) {
        const [ka, a] = classes[i], [kb, b] = classes[j];
        if (a.bas <= b.haut && b.bas <= a.haut) {
          avertissements.push(`${def.titre} : « ${def.noms[ka]} » et « ${def.noms[kb]} » se chevauchent, exagère davantage`);
        }
      }
    }
  }
  return avertissements;
}

// ---------------------------------------------------------------------
// 5. DÉCISION pour un axe
//    1 zone → cette réponse · plusieurs zones → la médiane la plus proche
//    aucune zone → la zone la plus proche
// ---------------------------------------------------------------------
function classerSurAxe(axe, x) {
  const zones = Object.entries(calibration.axes[axe] || {});
  if (!zones.length || x === null || x === undefined) return null;
  const dedans = zones.filter(([, z]) => x >= z.bas && x <= z.haut);
  if (dedans.length === 1) return dedans[0][0];
  if (dedans.length > 1) return dedans.sort((a, b) => Math.abs(x - a[1].med) - Math.abs(x - b[1].med))[0][0];
  return zones.map(([k, z]) => [k, x < z.bas ? z.bas - x : x - z.haut]).sort((a, b) => a[1] - b[1])[0][0];
}

// Reconnaît les 4 axes pour des valeurs brutes
function reconnaitreAxes(brut) {
  if (!calibration || !calibration.axes) return null;
  const m = mesuresDeBase(brut, calibration);
  const jambes = classerSurAxe("jambes", valeurJambes(m)) || "aucune";
  const cote = classerSurAxe("cote", valeurCote(m, jambes, calibration)) || "centre";
  const bassin = classerSurAxe("bassin", valeurBassin(m)) || "normal";
  const dos = m.dos === null ? null : (classerSurAxe("dos", valeurDos(m)) || "appuye");
  // Degré d'avachissement : entre ta médiane « normal » (0 %) et « avachi » (100 %)
  const b = calibration.axes.bassin;
  const degre = b && b.normal && b.avachi && b.avachi.med !== b.normal.med
    ? Math.max(0, Math.min(1, (valeurBassin(m) - b.normal.med) / (b.avachi.med - b.normal.med))) : null;
  return { jambes, cote, bassin, dos, degre };
}

// ---------------------------------------------------------------------
// 6. COMBINER les axes en une posture affichable
//    id   = posture « principale » (pour les couleurs et les statistiques)
//    cle  = la combinaison complète (pour savoir si la posture a changé)
// ---------------------------------------------------------------------
function composerPosture(a) {
  const morceaux = [];
  let principal = null;
  const penche = a.cote === "gauche" ? "penché à gauche" : a.cote === "droite" ? "penché à droite" : null;

  if (a.bassin === "avachi") {
    principal = "avachi";
    morceaux.push("avachi");
    if (penche) morceaux.push(penche);
  } else if (penche) {
    principal = a.cote;
    morceaux.push(penche);
  } else if (a.dos === "decolle") {
    principal = "avant";
    morceaux.push("penché vers l'avant");
  }
  if (a.jambes !== "aucune") {
    morceaux.push(a.jambes === "gauche" ? "jambe gauche croisée" : "jambe droite croisée");
    if (!principal) principal = a.jambes === "gauche" ? "jambeG" : "jambeD";
  }
  if (!principal) { principal = "droit"; morceaux.push("bonne posture"); }

  const nom = morceaux.join(" · ");
  const base = POSTURES.find(p => p.id === principal) || POSTURES[0];
  return {
    ...base,
    id: principal,
    cle: [a.cote, a.jambes, a.bassin, a.dos].join("|"),
    nom: nom.charAt(0).toUpperCase() + nom.slice(1),
    bonne: principal === "droit",
    inclinaison: a.cote === "gauche" ? -18 : a.cote === "droite" ? 18 : 0,
    avachi: a.bassin === "avachi",
    avant: principal === "avant",
    jambe: a.jambes === "gauche" ? "g" : a.jambes === "droite" ? "d" : undefined,
  };
}
