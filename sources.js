// =====================================================================
// sources.js — D'OÙ VIENNENT LES DONNÉES
// ---------------------------------------------------------------------
// Trois sources possibles, une seule active à la fois :
//   1. "bluetooth" : le vrai coussin
//   2. "demo"      : une personne simulée (aucun matériel nécessaire)
//   3. "relecture" : un fichier .csv enregistré auparavant
// Chaque source appelle recevoir(valeurs, tempsMs), qui transmet à app.js.
// =====================================================================

let source = null;            // source active
let caracteristiqueRx = null; // pour envoyer des commandes au coussin (ex. vibrer)
let arreterSource = null;     // fonction qui arrête la source active
let enregistrement = null;    // lignes enregistrées, ou null si on n'enregistre pas

function sourceActive() { return source !== null; }

function changerSource(nouvelle, arret, message) {
  if (arreterSource) arreterSource();
  source = nouvelle;
  arreterSource = arret;
  etat(message);
  $("btnCalibrer").disabled = !nouvelle;
  $("btnEnregistrer").disabled = !nouvelle;
  $("btnDemo").classList.toggle("actif", nouvelle === "demo");
  $("btnDemo").textContent = nouvelle === "demo" ? "Arrêter la démo" : "Mode démo";
  if (!nouvelle && enregistrement) arreterEnregistrement();
}

// Toutes les sources passent par ici
function recevoir(valeurs, tempsMs) {
  if (enregistrement) {
    if (enregistrement.debut === null) enregistrement.debut = tempsMs;   // première mesure = temps 0
    enregistrement.push([Math.round(tempsMs - enregistrement.debut), ...valeurs]);
  }
  traiter(valeurs, tempsMs);
}

// =====================================================================
// 1. BLUETOOTH (le vrai coussin)
// =====================================================================
// Le coussin choisi reste mémorisé tant que la page est ouverte : si la
// connexion coupe (veille de l'ordinateur, coussin éteint, trop loin…),
// l'application se reconnecte toute seule, sans qu'on clique.
let appareilMemorise = null;      // le coussin choisi par la personne
let reconnexionMinuteur = null;   // prochain essai de reconnexion
let essaisReconnexion = 0;
let deconnexionVoulue = false;    // vrai quand la personne change de source elle-même

$("btnConnecter").onclick = async () => {
  if (!navigator.bluetooth) { etat("Ouvre cette page avec Chrome ou Edge (le Bluetooth Web n'est pas disponible ici)."); return; }
  try {
    etat("Recherche...");
    const appareil = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: PREFIXE_NOM }], optionalServices: [UART_SERVICE] });
    if (appareil !== appareilMemorise) {
      appareil.addEventListener("gattserverdisconnected", () => surDeconnexion(appareil));
      appareilMemorise = appareil;
    }
    arreterReconnexion();
    await brancher(appareil);
  } catch (e) {
    etat("Erreur : " + e.message);
  }
};

// Connexion au coussin (première fois ou reconnexion)
async function brancher(appareil) {
  etat("Connexion...");
  const serveur = await appareil.gatt.connect();
  const service = await serveur.getPrimaryService(UART_SERVICE);
  const tx = await service.getCharacteristic(UART_TX);
  caracteristiqueRx = await service.getCharacteristic(UART_RX);
  await tx.startNotifications();

  let tampon = "";
  const surMessage = ev => {
    tampon += new TextDecoder().decode(ev.target.value);
    let fin;
    while ((fin = tampon.indexOf("\n")) >= 0) {       // les messages peuvent arriver en morceaux
      const ligne = tampon.slice(0, fin).trim();
      tampon = tampon.slice(fin + 1);
      if (ligne) recevoir(ligne.split(",").map(Number), Date.now());
    }
  };
  tx.addEventListener("characteristicvaluechanged", surMessage);

  deconnexionVoulue = false;
  changerSource("bluetooth", () => {
    deconnexionVoulue = true;                        // la personne a choisi une autre source
    tx.removeEventListener("characteristicvaluechanged", surMessage);
    if (appareil.gatt.connected) appareil.gatt.disconnect();
  }, "Connecté à " + appareil.name);
  essaisReconnexion = 0;
  // Le coussin reçoit la force de vibration choisie dans Réglages
  if (typeof reglages !== "undefined") envoyerCommande("F=" + reglages.force);
}

function surDeconnexion(appareil) {
  caracteristiqueRx = null;
  if (source === "bluetooth") { arreterSource = null; changerSource(null, null, "Coussin déconnecté"); }
  if (!deconnexionVoulue) planifierReconnexion(appareil);
}

function planifierReconnexion(appareil) {
  arreterReconnexion();
  const d = RECONNEXION_DELAIS_S[Math.min(essaisReconnexion, RECONNEXION_DELAIS_S.length - 1)];
  etat(`Coussin déconnecté. Reconnexion automatique dans ${d} s…`);
  reconnexionMinuteur = setTimeout(() => essayerReconnexion(appareil), d * 1000);
}

async function essayerReconnexion(appareil) {
  reconnexionMinuteur = null;
  if (deconnexionVoulue || source) return;           // une autre source a été choisie entre-temps
  essaisReconnexion++;
  try {
    etat(`Reconnexion au coussin (essai ${essaisReconnexion})…`);
    await brancher(appareil);
  } catch (e) {
    planifierReconnexion(appareil);                  // le coussin n'est pas encore là : on réessaiera
  }
}

function arreterReconnexion() {
  if (reconnexionMinuteur) { clearTimeout(reconnexionMinuteur); reconnexionMinuteur = null; }
}

// Au retour de veille (onglet de nouveau visible, réseau revenu, fenêtre active) :
// on réessaie tout de suite au lieu d'attendre le prochain essai.
function reconnecterMaintenant() {
  if (appareilMemorise && !deconnexionVoulue && !source && !appareilMemorise.gatt.connected) {
    arreterReconnexion();
    essaisReconnexion = 0;
    essayerReconnexion(appareilMemorise);
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) reconnecterMaintenant(); });
window.addEventListener("focus", reconnecterMaintenant);
window.addEventListener("online", reconnecterMaintenant);

// Envoie une commande texte au coussin (ex. « V=3 » pour vibrer 3 fois)
async function envoyerCommande(texte) {
  if (source !== "bluetooth" || !caracteristiqueRx) return;
  try { await caracteristiqueRx.writeValue(new TextEncoder().encode(texte + "\n")); }
  catch (e) { console.warn("Commande non envoyée :", texte, e); }
}

// =====================================================================
// 2. MODE DÉMO (personne simulée)
// =====================================================================
// Scénario en boucle : [durée en secondes, description, valeurs brutes]
// Une journée de bureau réaliste d'environ 1 heure, qui recommence en boucle.
// Astuce : mets la vitesse à ×20 pour la voir défiler en moins de 3 minutes.
// Valeurs dans l'ordre de l'ESP32 : [FGA, FDA, DG, DD, FGV, FDV]
const VIDE = [0, 0, 0, 0, 0, 0];
const ADOSSE = [2600, 2500, 2400, 0, 1500, 1400];
const SCENARIO_DEMO = [
  [60,   "absent",                      VIDE],
  [240,  "assis, adossé",               ADOSSE],
  [120,  "penché à gauche",             [3300, 1500, 0, 0, 1900, 800]],
  [20,   "debout 20 s (trop court pour une pause)", VIDE],
  [300,  "assis, adossé",               ADOSSE],
  [1500, "immobile, adossé (25 min)",   ADOSSE],   // au moins une tranche de 15 min ratée
  [180,  "penché à droite",             [1600, 3200, 0, 0, 800, 1900]],
  [120,  "penché vers l'avant",         [2500, 2400, 0, 0, 1600, 1500]],
  [30,   "se tortille",                 null],     // null = mouvements au hasard
  [240,  "avachi",                      [800, 750, 1300, 0, 2300, 2200]],
  [180,  "avachi · penché à gauche",    [1100, 500, 1100, 0, 2900, 1300]],
  [240,  "jambe gauche croisée",        [2700, 2300, 700, 0, 150, 2600]],
  [180,  "avachi · jambe gauche croisée", [900, 800, 1200, 0, 300, 3200]],
  [240,  "jambe droite croisée",        [2300, 2700, 1700, 0, 2600, 150]],
  [180,  "pause debout",                VIDE],
];
// Nombre de valeurs envoyées par la personne simulée (comme l'ESP32)
const NB_VALEURS_DEMO = Math.max(...Object.values(INDEX).filter(i => i !== null)) + 1;
// Les valeurs de démo sont écrites zone par zone [FG, FD, DOS_G, DOS_D, CG, CD].
// On les place dans la ligne aux positions de INDEX, comme le ferait le vrai coussin
// (utile si les capteurs sont branchés en miroir).
const ORDRE_DEMO = ["FG", "FD", "DOS_G", "DOS_D", "CG", "CD"];
function versOrdreESP(valeurs) {
  const ligne = new Array(NB_VALEURS_DEMO).fill(0);
  ORDRE_DEMO.forEach((z, k) => { if (INDEX[z] !== null && INDEX[z] !== undefined) ligne[INDEX[z]] = valeurs[k]; });
  return ligne;
}

$("btnDemo").onclick = () => {
  if (source === "demo") { changerSource(null, null, "Démo arrêtée"); return; }

  let etape = 0, tempsEtape = 0;
  let actuelles = [...VIDE];
  let dernierePrise = null, variationPrise = null;   // variation propre à chaque prise de calibration
  let tempsSimule = Date.now();          // l'horloge de la personne simulée
  let derniereVerification = Date.now(); // l'horloge réelle
  let reste = 0;                         // fraction de seconde simulée pas encore jouée

  // Chrome ralentit les onglets en arrière-plan (parfois une vérification par minute).
  // On calcule donc combien de secondes simulées auraient dû passer, et on les joue
  // toutes d'un coup : la démo peut tourner des heures sans qu'on la regarde.
  const verifier = () => {
    const maintenant = Date.now();
    reste += (maintenant - derniereVerification) / 1000 * Number($("vitesse").value);
    derniereVerification = maintenant;
    const aJouer = Math.min(Math.floor(reste), 7200);   // au plus 2 h simulées d'un coup
    reste -= Math.floor(reste);
    for (let k = 0; k < aJouer; k++) tic();
  };

  const tic = () => {
    let [duree, description, cible] = SCENARIO_DEMO[etape];

    // Pendant une calibration, la personne simulée suit les consignes
    const enPosture = consigneCalibration && POSTURES.find(p => p.id === consigneCalibration);
    if (consigneCalibration === "vide") { cible = VIDE; description = "calibration : coussin vide"; }
    else if (enPosture) {
      // Chaque prise est un peu différente, comme une vraie personne qui se rassoit
      if (numeroPrise !== dernierePrise) { dernierePrise = numeroPrise; variationPrise = enPosture.demo.map(() => 0.93 + Math.random() * 0.14); }
      cible = enPosture.demo.map((v, i) => v * variationPrise[i]);
      description = "calibration : " + enPosture.nom.toLowerCase();
    }
    else if (cible === null) {
      cible = [1500 + Math.random() * 2000, 1500 + Math.random() * 2000, Math.random() * 3000,
               Math.random() * 3000, 800 + Math.random() * 2000, 800 + Math.random() * 2000];
    }

    // Transition douce vers la position visée, plus un peu de bruit
    actuelles = actuelles.map((v, i) => v + (cible[i] - v) * 0.5);
    const valeurs = actuelles.map(v => v < 20 ? 0 : Math.round(Math.min(4095, Math.max(0, v + (Math.random() - 0.5) * 80))));

    tempsSimule += 1000;
    recevoir(versOrdreESP(valeurs), tempsSimule);
    etat("Mode démo : " + description);

    if (!consigneCalibration && ++tempsEtape >= duree) {
      tempsEtape = 0;
      etape = (etape + 1) % SCENARIO_DEMO.length;
    }
  };

  const minuterie = setInterval(verifier, 250);
  changerSource("demo", () => clearInterval(minuterie), "Mode démo");
  tic();
};

// =====================================================================
// 3. ENREGISTREMENT d'une session (.csv)
// =====================================================================
$("btnEnregistrer").onclick = () => {
  if (enregistrement) { arreterEnregistrement(); return; }
  enregistrement = [];
  enregistrement.debut = null;              // fixé à la première mesure reçue
  $("btnEnregistrer").classList.add("enregistre");
  $("btnEnregistrer").textContent = "■ Arrêter et télécharger";
  majEtatEnregistrement();
};

function majEtatEnregistrement() {
  if (!enregistrement) { $("etatEnregistrement").textContent = ""; return; }
  $("etatEnregistrement").textContent = enregistrement.length + " mesures enregistrées";
  setTimeout(majEtatEnregistrement, 1000);
}

function arreterEnregistrement() {
  const lignes = enregistrement;
  enregistrement = null;
  $("btnEnregistrer").classList.remove("enregistre");
  $("btnEnregistrer").textContent = "● Enregistrer";
  $("etatEnregistrement").textContent = "";
  if (!lignes || !lignes.length) return;

  const entete = "temps_ms," + zones.filter(z => INDEX[z] !== null)
    .sort((a, b) => INDEX[a] - INDEX[b]).join(",");
  const csv = [entete, ...lignes.map(l => l.join(","))].join("\n");
  const maintenant = new Date();
  const nom = "session_" + maintenant.toISOString().slice(0, 10) + "_" +
    String(maintenant.getHours()).padStart(2, "0") + "h" + String(maintenant.getMinutes()).padStart(2, "0") + ".csv";

  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  lien.download = nom;
  lien.click();
  $("etatEnregistrement").textContent = "Fichier téléchargé : " + nom;
}

// =====================================================================
// 4. RELECTURE d'un fichier .csv
// =====================================================================
$("fichierSession").onchange = async ev => {
  const fichier = ev.target.files[0];
  ev.target.value = "";                     // permet de rouvrir le même fichier
  if (!fichier) return;

  const lignes = (await fichier.text()).trim().split(/\r?\n/).slice(1)   // on saute l'en-tête
    .map(l => l.split(",").map(Number))
    .filter(l => l.length > 1 && !l.some(isNaN));
  if (!lignes.length) { etat("Fichier vide ou illisible : " + fichier.name); return; }

  let i = 0, minuterie = null;
  const debutReel = Date.now();
  const suivante = () => {
    const [temps, ...valeurs] = lignes[i];
    recevoir(valeurs, debutReel + temps);
    etat("Relecture de " + fichier.name + " : " + (i + 1) + " / " + lignes.length);
    i++;
    if (i >= lignes.length) { changerSource(null, null, "Relecture terminée : " + fichier.name); return; }
    const attente = (lignes[i][0] - temps) / Number($("vitesse").value);
    minuterie = setTimeout(suivante, Math.max(0, attente));
  };

  changerSource("relecture", () => clearTimeout(minuterie), "Relecture de " + fichier.name);
  dernierMouvement = debutReel;
  suivante();
};
