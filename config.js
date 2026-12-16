// =====================================================================
// config.js — Les RÉGLAGES de l'application
// ---------------------------------------------------------------------
// Les textes et les couleurs de pression se changent ici sans risque.
// Les sections marquées ⚠️ doivent correspondre au programme de l'ESP32 :
// demande à Vincent avant de les modifier.
// =====================================================================

// ⚠️ Position de chaque zone dans la ligne envoyée par l'ESP32
//    (« FGA,FDA,DG,DD,FGV,FDV », voir esp32/coussin_ble_6zones.py).
//    null = capteur pas encore branché (zone grise en pointillés).
//
//    Zone ici   Étiquette sur la plaque   Broche ESP32
//    FG         FGA (fesse gauche arrière)   D34
//    FD         FDA (fesse droite arrière)   D35
//    DOS_G      DG  (dos gauche)             VP (36)
//    DOS_D      DD  (dos droit)              VN (39)
//    CG         FGV (fesse gauche avant)     D32
//    CD         FDV (fesse droite avant)     D33
// Un seul capteur de dos : la bande branchée sur le connecteur DG (broche VP / 36).
// Le connecteur DD (VN) n'est pas utilisé : on ignore sa valeur (null).
// Pour remettre un 2e capteur de dos sur DD : remplace null par 3.
// ⚠️ Capteurs installés en MIROIR : la gauche et la droite sont inversées dans le
//    logiciel (FG lit la 2e valeur, FD la 1re, CG la 6e, CD la 5e).
//    Si un jour les câbles sont remis dans le bon sens :
//    const INDEX = { FG: 0, FD: 1, DOS_G: 2, DOS_D: null, CG: 4, CD: 5 };
const INDEX = { FG: 1, FD: 0, DOS_G: 2, DOS_D: null, CG: 5, CD: 4 };

// Noms affichés à l'écran (modifiables)
const NOMS = {
  FG: "Fesse gauche arrière", FD: "Fesse droite arrière",
  CG: "Fesse gauche avant", CD: "Fesse droite avant",
  DOS_G: "Dos", DOS_D: "Dos droit",
};

// Regroupements de zones (ne pas modifier)
const ASSISE = ["FG", "FD", "CG", "CD"];
const GAUCHE = ["FG", "CG"];
const DROITE = ["FD", "CD"];
const DOS = ["DOS_G", "DOS_D"];

// Seuils de détection (1,0 = comme pendant la calibration « assis comme d'habitude »)
const SEUIL_PRESENCE = 0.3;     // charge moyenne de l'assise pour être « Assis »
const SEUIL_DOS = 0.4;          // une zone du dos est « appuyée » au-dessus de ce seuil
const ECART_MIN_CALIBRATION = 150;  // écart minimal vide/assis pour dire qu'un capteur a été touché
const SEUIL_COTE = 0.55;        // part du poids d'un côté (55 %) pour dire « appuyé à gauche / à droite »
const DELAI_ENTRE_MOUVEMENTS = 3000;  // ms : un mouvement continu ne compte qu'une fois par 3 s

// CHANGEMENT DE POSITION (immobilité) — valeurs à ajuster après les essais
// On compare la répartition du poids sur l'assise (en %, les 4 zones font 100 %)
// à celle de la « position de référence », c'est-à-dire là où tu t'es installé.
const SEUIL_PETIT_AJUSTEMENT = 5;    // % : variation plus petite = petit ajustement, ignoré (tu restes immobile)
const SEUIL_CHANGEMENT_POSITION = 10; // % : une zone s'éloigne de plus que ça de la référence = changement de position
const SEUIL_CHANGEMENT_DOS = 20;     // % : même chose pour le dos (en % de sa pression maximale)
const DUREE_MIN_CHANGEMENT_S = 5;    // le changement doit tenir 5 s (ignore une toux, attraper un crayon…)
const DUREE_STABLE_S = 5;            // stable (< SEUIL_PETIT_AJUSTEMENT) pendant 5 s = nouvelle position de référence

// =====================================================================
// POSTURES apprises pendant la calibration
// ---------------------------------------------------------------------
// Pendant la calibration, la personne prend chaque posture de cette liste.
// L'application garde la « signature » de chacune, puis reconnaît en direct
// la posture la plus ressemblante.
//   ⚠️ La PREMIÈRE posture sert de référence (1,0 = cette posture) :
//      garde « Bonne posture » en premier.
//   - inclinaison : angle du dessin, en degrés (négatif = vers la gauche)
//   - image : optionnel, chemin d'une image (ex. "images/droit.png") qui
//             remplace le dessin automatique
//   - avant : true = la personne est dessinée penchée vers l'avant
//   - avachi : true = la personne est dessinée affaissée
//   - jambe : "g" ou "d" = une jambe croisée est dessinée de ce côté
//   - demo : valeurs brutes que la personne simulée envoie dans cette
//            posture (mode démo seulement), dans l'ordre de l'ESP32 :
//            [FGA, FDA, DG, DD, FGV, FDV]
// Pour ajouter une posture, copie une ligne et change son id et ses textes.
// =====================================================================
const POSTURES = [
  { id: "droit",  nom: "Bonne posture",   consigne: "Assieds-toi droit, bien adossé",
    bonne: true,  couleur: "#6F9E85", inclinaison: 0,   demo: [2600, 2500, 2400, 0, 1500, 1400] },
  { id: "gauche", nom: "Penché à gauche", consigne: "Penche-toi vers la gauche et reste ainsi",
    bonne: false, couleur: "#5E87A0", inclinaison: -18, demo: [3300, 1500, 0, 0, 1900, 800] },
  { id: "droite", nom: "Penché à droite", consigne: "Penche-toi vers la droite et reste ainsi",
    bonne: false, couleur: "#C9848B", inclinaison: 18,  demo: [1600, 3200, 0, 0, 800, 1900] },
  { id: "avant",  nom: "Penché vers l'avant", consigne: "Décolle ton dos et penche-toi vers l'écran",
    bonne: false, couleur: "#D9893F", inclinaison: 0, avant: true, demo: [2500, 2400, 0, 0, 1600, 1500] },
  { id: "avachi", nom: "Avachi", consigne: "Glisse tes fesses vers l'avant et laisse-toi tomber dans le dossier",
    bonne: false, couleur: "#9B6B8E", inclinaison: 0, avachi: true, demo: [800, 750, 1300, 0, 2300, 2200] },
  { id: "jambeG", nom: "Jambe gauche croisée", consigne: "Croise ta jambe gauche par-dessus la droite",
    bonne: false, couleur: "#7FA7B8", inclinaison: 0, jambe: "g", demo: [2700, 2300, 700, 0, 150, 2600] },
  { id: "jambeD", nom: "Jambe droite croisée", consigne: "Croise ta jambe droite par-dessus la gauche",
    bonne: false, couleur: "#D4A0A6", inclinaison: 0, jambe: "d", demo: [2300, 2700, 1700, 0, 2600, 150] },
];
// Affichée quand la position ne ressemble à aucune posture apprise
const POSTURE_INCONNUE = { id: "inconnue", nom: "Posture inconnue", bonne: false, couleur: "#B8A99A", inclinaison: 0 };

// Calibration
const PRISES_PAR_POSTURE = 2;           // chaque posture est prise 2 fois (on se relève entre les deux)
const DUREE_MESURE_POSTURE = 8;         // secondes de mesure par prise
const SECONDES_IGNOREES = 2;            // les 2 premières secondes de chaque prise sont ignorées (on se place)
const ESSAIS_MAX_PAR_PRISE = 3;         // une prise instable est recommencée, au plus 3 essais

// Reconnaissance par axes (axes.js) — filtres contre les données aberrantes
const FILTRE_POIDS_MIN = 0.5;           // mesure retirée si le poids total < 50 % de la médiane de la prise
const PART_ABERRANTE_MAX = 0.3;         // prise « instable » si plus de 30 % de ses mesures sont aberrantes
const IQR_MIN = 0.03;                   // écart interquartile minimum pour la règle de Tukey (3 points de %)
const NB_ECARTS_TYPES = 2;              // zone d'une réponse = médiane ± 2 écarts-types
const ZONE_DEMI_LARGEUR_MIN = 0.02;     // zone d'au moins ± 0,02 (évite une zone trop étroite)
const PART_ARRIERE_MIN = 0.2;           // sous 20 % du poids, l'arrière n'est plus fiable pour le côté
// Reconnexion automatique du coussin (ordinateur sorti de veille, coussin rallumé…)
const RECONNEXION_DELAIS_S = [2, 5, 10, 30];  // attente entre les essais ; ensuite, toutes les 30 s
const TROU_DONNEES_S = 60;    // plus de 60 s sans données = on repart à neuf (l'immobilité ne compte pas la coupure)
const DUREE_AFFICHAGE_POSTURE = 0;      // ms : délai avant d'AFFICHER une nouvelle posture (0 = tout de suite)
const DUREE_CONFIRMATION_POSTURE = 8000; // ms : une nouvelle posture doit durer 8 s avant d'être COMPTÉE (statistiques)
// Hystérésis : on garde la posture actuelle tant qu'une autre n'est pas NETTEMENT plus proche
// (0,25 = l'autre doit être au moins 25 % plus proche). Évite que l'affichage « hésite » entre deux postures.
const MARGE_CHANGEMENT_POSTURE = 0.25;
const DISTANCE_MIN_POSTURES = 0.12;     // deux postures plus proches que ça « se ressemblent »
// « Posture inconnue » : trop loin de toutes les postures apprises.
// Seuil = le plus grand entre DISTANCE_INCONNUE_MIN et FACTEUR_INCONNUE × l'écart normal entre deux prises.
const DISTANCE_INCONNUE_MIN = 0.25;
const FACTEUR_INCONNUE = 3;
// Zéro automatique : après ce délai sans personne assise, le « vide » se remet à jour tout seul
const DELAI_ZERO_AUTO_S = 30;
const SEUIL_SATURATION = 4000;          // une valeur brute au-dessus = capteur saturé

// Objectifs (réglables dans l'onglet Réglages à l'étape 4)
// Valeurs par défaut : chaque personne peut les changer dans l'onglet Réglages (reglages.js)
let OBJECTIF_POSITION_MIN = 15;     // changer de position au moins toutes les 15 minutes
let OBJECTIF_LEVER_MIN = 60;        // se lever au moins une fois par heure assise
const CHOIX_POSITION = [10, 15, 20, 30];   // choix rapides proposés dans Réglages (minutes)
const CHOIX_LEVER = [30, 45, 60, 90];
// Nombre de vibrations du coussin pour chaque rappel (le coussin en fait au plus 5)
const VIBRATIONS_POSITION = 1;             // assis sans changer de position trop longtemps
const VIBRATIONS_LEVER = 2;
// Force de la vibration (en % de la force maximale du moteur), choisie dans Réglages.
// Sous environ 35 %, certains moteurs ne démarrent plus.
const CHOIX_FORCE = [
  { nom: "Douce", valeur: 45 },
  { nom: "Moyenne", valeur: 70 },
  { nom: "Forte", valeur: 100 },
];                // pas levé depuis trop longtemps
const RAPPEL_LEVER_REPETER_MIN = 15;       // si on reste assis, nouveau rappel toutes les 15 min
const DUREE_MIN_PAUSE_S = 60;       // il faut rester debout au moins 60 s pour que ça compte comme une pause

// Résumé de la journée
const JOURS_CONSERVES = 60;     // nombre de jours gardés dans le navigateur
const COULEURS_JOURNEE = {
  gauche: "#5E87A0",
  centre: "#D9C9B6",
  droite: "#C9848B",
  dosAppuye: "#6F9E85",
  dosDecolle: "#D9C9B6",
  absent: "#F3E6D8",
  pausePrise: "#6F9E85",   // onglet Se lever : heure avec une pause
  sansPause: "#C9848B",    // onglet Se lever : heure assise sans pause
};

// Couleurs des axes (onglet Posture)
const COULEURS_AXES = {
  jambes: { aucune: "#D9C9B6", gauche: "#7FA7B8", droite: "#D4A0A6" },
  bassin: { normal: "#D9C9B6", avachi: "#9B6B8E" },
};

// Couleurs de la pression sur la silhouette : [niveau, couleur]
// 0 = aucun contact, 1,0 = comme pendant la calibration, 1,5 = beaucoup plus.
// La légende sous la silhouette utilise automatiquement ces couleurs.
const COULEURS_PRESSION = [
  [0.0, "#FDF0E3"],
  [0.5, "#F9B26B"],
  [1.0, "#E07B1B"],
  [1.5, "#8E450A"],
];
const COULEUR_NON_BRANCHE = "#F3ECE4";

// Textes affichés (modifiables)
const TEXTES = {
  assis: "Assis",
  absent: "Absent",
  dosAppuye: "Appuyé",
  dosDecolle: "Décollé",
  calibre: "Calibré",
  pasCalibre: "Pas encore calibré : clique sur Calibrer",
  calibrationCapteurs: "De nouveaux capteurs sont branchés : refais la calibration",
  calibrationAncienne: "Refais la calibration pour que l'application reconnaisse tes postures",
  etapeVide: "Lève-toi, ne touche pas au coussin",
  ecartPosition: "Écart avec ta position : {pct} % (changement à {seuil} %)",
  ecartEnMouvement: "En train de bouger…",
  etapeReprise: "Lève-toi, rassieds-toi, puis reprends la posture : ",
  priseInstable: "Prise instable, on recommence. Reste bien immobile : ",
  calibrationVersion: "Nouvelle reconnaissance par axes : refais la calibration",
  resumePosture: "Tu étais en bonne posture {pct} % de ton temps assis.",
  resumeHabitude: " Ta principale habitude : {nom} ({pct} %).",
  resumeParfait: " Aucune mauvaise habitude détectée, bravo !",
  titreBonnePosture: "Bonne posture",
  titreChangerPosition: "Changer de position",
  sousTitreChangerPosition: "Objectif : toutes les {min} min",
  comparaisonPlus: "+{n} % par rapport à la journée précédente",
  comparaisonMoins: "−{n} % par rapport à la journée précédente",
  comparaisonEgal: "Comme la journée précédente",
  comparaisonPremiere: "Ta première journée avec Vélia",
  tranchesPasEncore: "Reste assis {min} min pour voir ton résultat",
  conseilBravo: "Belle journée pour ton dos{, prenom} ! Continue de bouger régulièrement.",
  conseilBouger: "Tu restes souvent plus de {min} minutes dans la même position. Change un peu de position de temps en temps : ton dos te remerciera.",
  conseilHeure: "Tu as tendance à être {nom} vers {h} h. Un petit rappel à ce moment-là pourrait t'aider.",
  conseilHabitude: "Ta principale habitude aujourd'hui : {nom}. Essaie de te recentrer quand tu y penses.",

  // Onglet « Se lever »
  titreTitrePauses: "Pauses debout",
  objectifLever: "Objectif : 1 pause toutes les {min} min",
  leverDebout: "Tu es debout. Profites-en pour t'étirer !",
  leverPasAssis: "Assieds-toi sur le coussin pour démarrer le chronomètre.",
  leverBientot: "Prochaine pause conseillée dans {min} min",
  leverMaintenant: "C'est le moment de te lever quelques minutes !",
  leverDepasse: "Tu es assis depuis plus de {min} min : lève-toi, ton dos t'attend !",
  conseilLeverBravo: "Objectif atteint{, prenom} ! Tes pauses régulières font du bien à ton dos et à ta concentration.",
  conseilLeverPresque: "Plus que {n} pour atteindre ton objectif aujourd'hui.",
  conseilLeverLong: "Ta plus longue période assise a duré {duree}. Essaie de ne pas dépasser {min} min sans te lever.",
  conseilLeverDebut: "Lève-toi au moins une fois par heure : c'est une des meilleures habitudes pour ton dos.",

  // Accueil et rappels ({prenom, } et {, prenom} sont remplacés par ton prénom s'il est défini)
  invitationTitre: "Bienvenue sur Vélia{, prenom}",
  rappelLever: "{prenom, }c'est le moment de te lever quelques minutes !",
  rappelLeverEncore: "{prenom, }tu es assis depuis {duree}. Une petite pause ?",
  rappelPosition: "{prenom, }ça fait {min} min que tu n'as pas bougé. Change un peu de position !",
  reglagesHistorique: "Les journées déjà enregistrées gardent leurs résultats : un nouvel objectif s'applique à partir de maintenant.",
  notificationsRefusees: "Les notifications sont bloquées dans ton navigateur. Autorise-les dans les paramètres du site pour les recevoir.",
  aucuneDonnee: "Aucune donnée pour cette journée.",
  resumeGauche: "Tu as passé {pct} % de ton temps assis appuyé sur la fesse gauche.",
  resumeDroite: "Tu as passé {pct} % de ton temps assis appuyé sur la fesse droite.",
  resumeCentre: "Tu as passé {pct} % de ton temps assis bien centré.",
  titreJournee: "Ma journée",
  badgeDemo: "Données de démo",
};

// ⚠️ Bluetooth : identifiants du service UART (doivent correspondre à l'ESP32)
const UART_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const UART_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";   // coussin -> application
const UART_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";   // application -> coussin
const PREFIXE_NOM = "Coussin";

const CLE_STOCKAGE = "coussin_calibration";   // où la calibration est gardée dans le navigateur
const CLE_JOURNAL = "coussin_journal";         // où les résumés de journée sont gardés
