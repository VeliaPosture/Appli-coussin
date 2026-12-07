// =====================================================================
// conseils.js — L'onglet CONSEILS : capsules pour bien s'asseoir,
// bouger et s'étirer au bureau.
// ---------------------------------------------------------------------
// Pour modifier un texte : change-le ici, rien d'autre à toucher.
// Source principale : Centre canadien d'hygiène et de sécurité au travail
// (CCHST), fiches « Travail en position assise » et « Exercices d'étirement
// au travail ». Ce ne sont pas des conseils médicaux.
// =====================================================================

// ---------- Bien t'asseoir (posture de référence) ----------
const CONSEILS_POSITION = [
  { zone: "Pieds",    texte: "À plat sur le sol (ou sur un repose-pieds), les chevilles devant les genoux." },
  { zone: "Genoux",   texte: "À la hauteur des hanches ou un peu plus bas. Laisse environ trois doigts entre l'arrière des genoux et le bord du siège." },
  { zone: "Dos",      texte: "Le haut du corps droit, sans torsion. Le dossier soutient le creux du bas du dos." },
  { zone: "Épaules",  texte: "Détendues, pas relevées." },
  { zone: "Tête",     texte: "Alignée avec la colonne, le menton légèrement rentré." },
  { zone: "Bras",     texte: "Coudes près du corps, à environ 90°. Poignets droits, dans le prolongement des avant-bras." },
  { zone: "Écran",    texte: "Un peu sous la hauteur des yeux (10 à 30° sous ta ligne de regard)." },
];

// ---------- Bouger souvent ----------
const CONSEILS_BOUGER = [
  "Change de position souvent : aucune posture, même la meilleure, n'est bonne si on la garde des heures.",
  "Lève-toi au moins une fois par heure, idéalement 5 à 10 minutes, en marchant.",
  "Si tu croises les jambes, alterne le côté.",
  "Évite de te pencher sur le côté, vers l'avant, ou de t'affaler sur le bureau.",
  "Regarde au loin de temps en temps pour reposer tes yeux.",
];

// ---------- Corriger une posture détectée par Vélia ----------
// id = l'id de la posture dans config.js (POSTURES)
const CONSEILS_POSTURES = {
  gauche: "Recentre ton poids sur tes deux fesses. Vérifie que ce que tu regardes est bien devant toi, pas sur le côté.",
  droite: "Recentre ton poids sur tes deux fesses. Ta souris est peut-être trop loin : rapproche-la.",
  avant:  "Recule tes fesses au fond du siège et appuie ton dos. Si tu te penches pour voir, rapproche l'écran ou la chaise.",
  avachi: "Remonte tes fesses au fond du siège : ton bassin reste droit et le dossier soutient le bas de ton dos.",
  jambeG: "Pas grave de croiser les jambes, mais alterne le côté et reviens souvent les deux pieds à plat.",
  jambeD: "Pas grave de croiser les jambes, mais alterne le côté et reviens souvent les deux pieds à plat.",
};

// ---------- Étirements au bureau ----------
// assis : true = se fait assis ; duree : texte court affiché en étiquette
const ETIREMENTS = [
  { nom: "Haussement des épaules", zone: "Cou et épaules", assis: true, duree: "3 à 5 s · 2 ou 3 fois",
    etapes: ["Lève les épaules vers les oreilles.", "Tiens quelques secondes, puis relâche-les complètement."] },
  { nom: "Rentrer le menton", zone: "Cou et épaules", assis: true, duree: "jusqu'à 20 s · 5 à 10 fois",
    etapes: ["Regarde droit devant.", "Recule la tête en rentrant le menton, sans le lever ni le baisser.", "Relâche doucement."] },
  { nom: "Rotation des épaules", zone: "Cou et épaules", assis: true, duree: "5 cercles par sens",
    etapes: ["Roule les épaules vers l'arrière en faisant de grands cercles.", "Puis vers l'avant."] },
  { nom: "Ouvrir la poitrine", zone: "Cou et épaules", assis: true, duree: "10 à 20 s",
    etapes: ["Mets tes mains derrière la tête.", "Rapproche les omoplates en ouvrant les coudes vers l'arrière."] },
  { nom: "Dos et flancs", zone: "Dos", assis: true, duree: "10 à 20 s par côté",
    etapes: ["Entrelace tes doigts et monte les bras au-dessus de la tête.", "Pousse vers le haut.", "Penche doucement le tronc à gauche, puis à droite."] },
  { nom: "Haut du dos", zone: "Dos", assis: true, duree: "5 s par bras",
    etapes: ["Tiens un bras juste au-dessus du coude avec l'autre main.", "Pousse doucement le coude vers l'épaule opposée.", "Change de bras."] },
  { nom: "Rotation des hanches", zone: "Dos et hanches", assis: true, duree: "10 à 20 s par côté",
    etapes: ["Croise une jambe.", "Pose le coude opposé sur l'extérieur du genou et pousse légèrement.", "Regarde du côté opposé. Change de côté."] },
  { nom: "Levée de jambe", zone: "Jambes", assis: true, duree: "quelques secondes · chaque jambe",
    etapes: ["Assis sans t'appuyer au dossier, pieds à plat.", "Lève un pied de quelques centimètres et tiens.", "Repose-le, puis l'autre jambe."] },
  { nom: "Chevilles", zone: "Jambes", assis: true, duree: "10 fois par pied",
    etapes: ["Lève un pied.", "Alterne : orteils vers le haut, puis vers le sol.", "Change de pied."] },
  { nom: "Extension debout", zone: "Bas du dos", assis: false, duree: "quelques secondes",
    etapes: ["Debout, genoux légèrement fléchis.", "Mets tes mains dans le bas du dos.", "Pousse doucement les hanches vers l'avant en cambrant un peu le dos."] },
];

const REGLES_ETIREMENT = "Tiens chaque étirement 10 à 20 secondes en respirant normalement. Pas de rebonds ni de mouvements brusques : tu dois sentir un étirement, jamais de la douleur. En cas de douleur, arrête et consulte un professionnel de la santé.";

// ---------- Affichage ----------
function afficherConseils() {
  const zone = document.getElementById("contenuConseils");
  if (!zone) return;

  const ligne = (titre, texte) => `<li><strong>${titre}</strong> — ${texte}</li>`;

  // Capsule « Corriger ma posture » : une fiche par posture à améliorer
  const fichesPostures = POSTURES.filter(p => !p.bonne && CONSEILS_POSTURES[p.id]).map(p => `
    <div class="fiche-posture">
      <div class="fiche-dessin">${dessinPosture(p)}</div>
      <div><div class="fiche-nom" style="color:${p.couleur}">${p.nom}</div>
      <div class="petit-texte">${CONSEILS_POSTURES[p.id]}</div></div>
    </div>`).join("");

  // Capsules d'étirements, groupées par zone du corps
  const zones = [...new Set(ETIREMENTS.map(e => e.zone))];
  const fichesEtirements = zones.map(z => `
    <div class="groupe-etirements">
      <div class="petit-titre">${z}</div>
      ${ETIREMENTS.filter(e => e.zone === z).map(e => `
        <details class="etirement">
          <summary><span>${e.nom}</span><span class="etiquette">${e.assis ? "assis" : "debout"} · ${e.duree}</span></summary>
          <ol>${e.etapes.map(t => `<li>${t}</li>`).join("")}</ol>
        </details>`).join("")}
    </div>`).join("");

  zone.innerHTML = `
    <details class="carte capsule" open>
      <summary class="titre-section">Bien t'asseoir</summary>
      <div class="capsule-corps">
        <div class="fiche-posture">
          <div class="fiche-dessin">${dessinPosture(POSTURES[0])}</div>
          <div class="petit-texte">La position de départ. Ensuite, le plus important : ne pas y rester figé.</div>
        </div>
        <ul class="liste">${CONSEILS_POSITION.map(c => ligne(c.zone, c.texte)).join("")}</ul>
      </div>
    </details>

    <details class="carte capsule">
      <summary class="titre-section">Bouger souvent</summary>
      <div class="capsule-corps"><ul class="liste">${CONSEILS_BOUGER.map(t => `<li>${t}</li>`).join("")}</ul></div>
    </details>

    <details class="carte capsule">
      <summary class="titre-section">Corriger une posture</summary>
      <div class="capsule-corps">
        <div class="petit-texte" style="margin-bottom:10px">Ce que Vélia détecte, et comment revenir à une bonne position.</div>
        ${fichesPostures}
      </div>
    </details>

    <details class="carte capsule">
      <summary class="titre-section">Étirements au bureau</summary>
      <div class="capsule-corps">
        <div class="conseil">${REGLES_ETIREMENT}</div>
        ${fichesEtirements}
      </div>
    </details>

    <div class="petit-texte source-conseils">
      Source : Centre canadien d'hygiène et de sécurité au travail (CCHST),
      <a href="https://www.cchst.ca/oshanswers/ergonomics/sitting/sitting_position.html" target="_blank" rel="noopener">Travail en position assise</a> et
      <a href="https://www.cchst.ca/oshanswers/ergonomics/office/stretching.html" target="_blank" rel="noopener">Exercices d'étirement au travail</a>.
      Ces conseils ne remplacent pas l'avis d'un professionnel de la santé.
    </div>`;
}

afficherConseils();
