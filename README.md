# Vélia : l'application du coussin intelligent

Application web qui se connecte au coussin par Bluetooth, le calibre et affiche en direct comment la personne est assise : silhouette colorée selon la pression, présence, temps d'immobilité, équilibre gauche/droite et contact du dos.

**Pas besoin du coussin pour travailler sur l'application** : le mode démo et la relecture de sessions enregistrées permettent de tout développer sur son propre ordinateur.

---

## 1. Démarrer en 2 minutes (sans coussin)

1. Télécharge le projet (voir la section 5 pour GitHub).
2. Ouvre `index.html` dans **Chrome**.
3. Va dans l'onglet **Réglages** (ou clique sur **Commencer**) et clique sur **Mode démo** : une personne simulée s'assoit, se penche, bouge et se lève, en boucle.
4. Ou clique sur **Rejouer un fichier** et choisis `exemple_session.csv` : 9 minutes de données réalistes.
5. Le menu **Vitesse** (×1, ×5, ×20) accélère la démo et la relecture.

Tu peux aussi tester la **calibration** en mode démo : la personne simulée suit les consignes.

La **calibration** : coussin vide, puis les 7 postures de `POSTURES` (bonne posture, penché à gauche, à droite, vers l'avant, avachi, jambe gauche croisée, jambe droite croisée), **2 prises de 8 s** chacune, en ignorant les **2 premières secondes**. Toutes les mesures brutes sont gardées. Une prise trop instable (plus de 30 % de mesures aberrantes) est recommencée automatiquement.

**Reconnaissance par axes** (`axes.js`). Au lieu de choisir une posture parmi 7, l'application répond à 4 questions, puis combine les réponses (ex. « Avachi · penché à gauche · jambe droite croisée ») :

| Axe | Réponses | Ce qui est mesuré |
|---|---|---|
| Jambes | pas croisées · gauche · droite | Déséquilibre gauche/droite à l'avant, dans le sens **opposé** à l'arrière |
| Côté | centré · gauche · droite | Déséquilibre gauche/droite, l'avant et l'arrière pesant selon la charge qu'ils portent (avec une jambe croisée : l'arrière seulement) |
| Bassin | normal · avachi | Part du poids à l'avant de l'assise (+ degré d'avachissement en %) |
| Dos | appuyé · décollé | Pression du dos |

- **Apprentissage** : pour chaque axe et chaque réponse, une **zone** = médiane ± 2 écarts-types, après avoir retiré les mesures aberrantes (filtre physique : poids total < 50 % de la prise ; règle de Tukey).
- **Décision** : dans une seule zone → cette réponse ; dans plusieurs → la médiane la plus proche ; dans aucune → la zone la plus proche.
- Les **combinaisons** n'ont pas besoin d'être calibrées. Le bilan avertit quand deux zones d'un même axe se chevauchent.
- **Zéro automatique** : après `DELAI_ZERO_AUTO_S` secondes sans personne assise, le « vide » de chaque capteur se met à jour doucement.
- Réglages dans `config.js` (section « Reconnaissance par axes ») ; postures d'exemple de chaque réponse dans `AXES` (`axes.js`).


L'onglet **Posture** résume chaque journée avec deux objectifs : le **% du temps en bonne posture** (comparé à la journée précédente) et le **taux de réussite des changements de position** (le temps assis est découpé en tranches de 15 minutes ; une tranche est réussie si on a bougé ou changé de posture pendant la tranche). Un **conseil du jour** s'affiche selon tes résultats.

L'onglet **Se lever** suit les pauses debout : une **pause** compte quand on reste debout au moins 1 minute (se lever 20 secondes ne compte pas). La carte **En ce moment** montre depuis combien de temps on est assis et quand prendre la prochaine pause ; plus bas, l'anneau compare les pauses prises à l'objectif d'**une pause par heure assise**, avec le temps moyen entre deux pauses, la plus longue période assise et une bande heure par heure. Plus bas, la section **Ma journée** résume chaque journée : côté où on appuie, dos, heure par heure, mouvements et plus longue période immobile. Les données de la démo et de la relecture sont gardées **séparément** des vraies journées (badge « Données de démo »), et un bouton permet de les effacer. La démo peut tourner des heures sans surveillance, même si l'onglet est en arrière-plan ; l'ordinateur ne doit simplement pas se mettre en veille.

---

## 2. Les fichiers : qui touche à quoi

| Fichier | Contenu | Qui le modifie |
|---|---|---|
| `index.html` | La structure : boutons, silhouette, cartes, textes fixes | Équipe design |
| `style.css` | L'apparence : couleurs, polices, tailles, espacements | Équipe design |
| `config.js` | Les réglages : textes affichés, couleurs de pression, seuils, branchement des capteurs | Équipe (textes et couleurs) ; Vincent (sections ⚠️) |
| `app.js` | La logique : calibration, calculs, mise à jour de l'affichage | Programmeurs |
| `journee.js` | Le résumé « Ma journée » : comptage par jour, bandes, phrase résumé | Programmeurs |
| `dessins.js` | Les petits dessins des postures (personne vue de dos sur une chaise) | Équipe design |
| `reglages.js` | Les réglages de la personne : objectifs, prénom, notifications, vibration (gardés dans le navigateur) | Programmeurs |
| `rappels.js` | Les rappels quand un objectif est dépassé : bannière, notification de l'ordinateur, vibration du coussin | Programmeurs |
| `onglets.js` | La navigation entre les onglets (En direct, Posture, Se lever, Réglages) et la pastille de l'en-tête | Programmeurs |
| `images/` | Le logo Vélia : `logo-velia.png` (complet), `symbole-velia.png` (en-tête), `favicon.png` (icône d'onglet) | Équipe design |
| `sources.js` | D'où viennent les données : Bluetooth, démo, enregistrement, relecture | Vincent |
| `exemple_session.csv` | Une session enregistrée pour les tests | — |

**Modifier `style.css` ne peut pas casser le Bluetooth ni les calculs.** C'est le meilleur endroit pour commencer.

---

## 3. Où changer quoi

| Je veux changer… | Fichier | Où |
|---|---|---|
| Les couleurs générales (marque Vélia, sauge, ardoise, crème…) | `style.css` | Le bloc `:root` tout en haut, chaque couleur y est commentée |
| Le logo de l'en-tête | `images/` | Remplace `symbole-velia.png` par une nouvelle image du même nom (fond transparent) |
| Les polices (Outfit pour les titres, Nunito Sans pour le texte) | `index.html` et `style.css` | Le lien Google Fonts dans `index.html`, puis `--police` et `--police-titres` |
| La police de caractères | `style.css` | `--police` dans `:root` |
| Les couleurs de pression de la silhouette | `config.js` | `COULEURS_PRESSION` (la légende suit automatiquement) |
| Un texte affiché (« Assis », « Décollé », consignes de calibration…) | `config.js` | `TEXTES` |
| Le nom d'une zone (« Fesse gauche »…) | `config.js` | `NOMS` |
| Le titre, l'ordre ou le libellé des boutons et des cartes | `index.html` | — |
| La forme de la silhouette | `index.html` | Dans le `<svg id="silhouette">` |
| Ajouter une image (logo, etc.) | `index.html` | Place l'image dans le dossier, puis `<img src="logo.png" alt="Logo">` |
| La mise en page sur téléphone | `style.css` | Les règles `@media (max-width: 640px)` |
| Le délai pour changer de position (15 min, valeur par défaut) | `config.js` | `OBJECTIF_POSITION_MIN` ; chacun peut le changer dans l'onglet Réglages |
| Les choix rapides proposés dans Réglages | `config.js` | `CHOIX_LEVER` et `CHOIX_POSITION` |
| Les messages de rappel | `config.js` | `TEXTES` (`rappel…`) ; `{prenom, }` et `{, prenom}` sont remplacés par le prénom |
| L'objectif de pause (1 par heure, valeur par défaut) | `config.js` | `OBJECTIF_LEVER_MIN` |
| Le temps debout minimal pour qu'une pause compte (60 s) | `config.js` | `DUREE_MIN_PAUSE_S` |
| Les messages de l'onglet Se lever | `config.js` | `TEXTES` (`lever…`, `conseilLever…`) |
| Les conseils du jour et les phrases de comparaison | `config.js` | `TEXTES` (`conseil…`, `comparaison…`) |
| Le scénario du mode démo | `sources.js` | `SCENARIO_DEMO` |
| Les couleurs des bandes de « Ma journée » | `config.js` | `COULEURS_JOURNEE` |
| La phrase résumé de la journée | `config.js` | `TEXTES` (`resumeGauche`, `resumeDroite`, `resumeCentre`) |
| Le seuil « appuyé d'un côté » (55 %) | `config.js` | `SEUIL_COTE` |
| Les postures de la calibration (nom, consigne, couleur) | `config.js` | `POSTURES` |
| Ajouter une posture (ex. « Penché vers l'avant ») | `config.js` | Copier une ligne de `POSTURES`, changer `id`, `nom`, `consigne`, `couleur` et `inclinaison` |
| Remplacer un dessin par une vraie image | `config.js` | Ajouter `image: "images/nom.png"` à la posture, et mettre l'image dans un dossier `images` |
| La forme des dessins automatiques | `dessins.js` | La fonction `dessinPosture` |

---

## 4. ⚠️ Les règles pour ne rien casser

Le JavaScript retrouve les éléments de la page par leur **`id`**. Tu peux déplacer, restyler ou réorganiser les éléments librement, mais :

1. **Ne renomme pas et ne supprime pas les `id`** comme `btnConnecter`, `btnDemo`, `btnCalibrer`, `presence`, `immobile`, `curseur`, `dos`, etc.
2. **Sur la silhouette**, chaque zone de capteur doit garder son `id` : `z_FG`, `z_FD`, `z_CG`, `z_CD`, `z_DOS_G`, `z_DOS_D` (la forme), et `t_FG`, `t_FD`, etc. (le pourcentage). Tu peux changer leur forme, leur taille et leur position.
3. **Garde l'ordre des scripts** à la fin de `index.html` : `config.js`, `reglages.js`, `dessins.js`, `app.js`, `journee.js`, `rappels.js`, `onglets.js`, puis `sources.js`. Après une mise à jour, **augmente le numéro `?v=`** de chaque fichier pour que Chrome recharge les nouvelles versions.
4. **Dans `POSTURES`, garde « Bonne posture » en premier** : elle sert de référence (1,0) à tous les calculs.
5. **Ne modifie pas les sections ⚠️ de `config.js`** sans en parler à Vincent : elles doivent correspondre au programme de l'ESP32.
6. **Après chaque modification, teste en mode démo** : si quelque chose ne bouge plus, appuie sur **F12** dans Chrome et regarde l'onglet **Console** pour voir l'erreur en rouge.

---

## 5. Travailler en équipe avec GitHub

### Mise en place (Vincent, une seule fois)

1. Crée un compte sur **github.com**.
2. Clique sur **New repository**. Nomme-le (par exemple `coussin-app`), choisis **Public** (nécessaire pour GitHub Pages gratuit), puis **Create repository**.
3. Clique sur **uploading an existing file** et glisse tous les fichiers du projet. Clique sur **Commit changes**.
4. Active la mise en ligne : **Settings → Pages → Branch : main → Save**. Après environ une minute, l'application est en ligne à une adresse du type `https://ton-nom.github.io/coussin-app/`.
5. Invite l'équipe : **Settings → Collaborators → Add people** (chacun doit avoir un compte GitHub).

> **Confidentialité :** un dépôt public est visible par tous. Ne mets jamais de mot de passe (comme celui du WiFi) ni de données de participants dans le dépôt.

### Les outils de chaque membre

- **GitHub Desktop** (gratuit) : pour récupérer et envoyer les modifications, sans ligne de commande.
- **Visual Studio Code** (gratuit) : pour modifier les fichiers.
- L'extension **Live Server** dans VS Code : clic droit sur `index.html` → **Open with Live Server**. La page se met à jour **toute seule** à chaque enregistrement.

### Le cycle de travail

1. **Avant de commencer** : dans GitHub Desktop, clique sur **Fetch origin** puis **Pull** pour récupérer le travail des autres.
2. **Modifie**, enregistre, vérifie le résultat dans Chrome (en mode démo).
3. **Quand ça fonctionne** : dans GitHub Desktop, écris un court résumé (par exemple « Nouvelle couleur des boutons »), clique sur **Commit to main**, puis sur **Push origin**.
4. Environ une minute plus tard, la version en ligne est à jour pour tout le monde.

**Pour éviter les conflits :** annoncez à l'équipe quel fichier vous modifiez. Deux personnes qui changent les mêmes lignes en même temps créent un conflit que GitHub demandera de régler à la main.

---

## 6. Avec le vrai coussin (Vincent)

**Rappels et vibration :** quand un objectif est dépassé, l'application affiche une bannière, une notification de l'ordinateur (si activée dans Réglages et si l'onglet est en arrière-plan) et envoie au coussin la commande Bluetooth `V=2` (se lever) ou `V=1` (changer de position) — nombres réglables dans `config.js` (`VIBRATIONS_LEVER`, `VIBRATIONS_POSITION`). Les boutons **Tester** dans Réglages permettent d'essayer la vibration. Le programme de l'ESP32 (`esp32/coussin_ble_6zones.py`) fait alors vibrer le module sur **D25** et clignoter la **LED bleue** de la carte. L'application doit rester ouverte pour envoyer les rappels.


1. Lance `coussin_ble_6zones.py` sur l'ESP32.
2. Ouvre l'application **en ligne** (adresse GitHub Pages) dans **Chrome** sur ordinateur, ou dans **Bluefy** sur iPhone. La version en ligne est en HTTPS, ce qu'exige le Bluetooth.
3. Clique sur **Connecter le coussin**, puis **Calibrer**.

### Partager des données réelles avec l'équipe

1. Pendant que le coussin est connecté, clique sur **● Enregistrer**.
2. Utilise le coussin normalement (par exemple, 30 minutes de travail).
3. Clique sur **■ Arrêter et télécharger** : un fichier `session_AAAA-MM-JJ_HHhMM.csv` est téléchargé.
4. Partage-le avec l'équipe, qui peut le rejouer avec **Rejouer un fichier**.

Format du fichier : une ligne par mesure, `temps_ms,FG,FD,DOS_G,DOS_D,CG,CD` (valeurs brutes de 0 à 4095). Les anciens fichiers à 3 colonnes se rejouent encore : les zones manquantes restent grises.

---

## 7. Les capteurs actuels

Configuration officielle : **5 capteurs**.
- **4 capteurs carrés (RP-S40)** sous les fesses, chacun avec une résistance de **2 kΩ**.
- **1 bande** pour le dos, avec une résistance de **10 kΩ** (le dos appuie moins fort que les fesses : le capteur garde une résistance plus haute, donc la résistance fixe aussi).
- Règle pour choisir une résistance : la prendre proche de la résistance du capteur dans la plage de pression utile (√(léger × fort), mesurée à l'ohmmètre).

| Zone dans l'appli | Étiquette sur la plaque | Capteur | Broche ESP32 | Position dans la ligne envoyée |
|---|---|---|---|---|
| `FG` | FGA, fesse gauche arrière | RP-S40, 2 kΩ | D34 | 1re |
| `FD` | FDA, fesse droite arrière | RP-S40, 2 kΩ | D35 | 2e |
| `DOS_G` | DG, **le capteur de dos (unique)** | Bande, 10 kΩ | VP (36) | 3e |
| `DOS_D` | DD | — (pas utilisé, `null` dans `INDEX`) | VN (39) | 4e |
| `CG` | FGV, fesse gauche avant | RP-S40, 2 kΩ | D32 | 5e |
| `CD` | FDV, fesse droite avant | RP-S40, 2 kΩ | D33 | 6e |

Ce sont les 6 seules broches analogiques compatibles avec le Bluetooth. Après un changement de capteurs, l'application demande de refaire la calibration.

### Immobilité et changement de position

L'application compare la **répartition du poids sur l'assise** (en %, les 4 zones font 100 %) à celle de ta **position de référence**, c'est-à-dire là où tu t'es installé.
- **Petit ajustement** : si la répartition varie de moins de `SEUIL_PETIT_AJUSTEMENT` (5 %), il est ignoré et tu restes « immobile ».
- **Changement de position** : si une zone s'éloigne de la référence de plus de `SEUIL_CHANGEMENT_POSITION` (10 %), ou le dos de plus de `SEUIL_CHANGEMENT_DOS` (20 %), pendant au moins `DUREE_MIN_CHANGEMENT_S` (5 s), le compteur d'immobilité repart à zéro.
- **Nouvelle référence** : elle est prise quand tu es stable pendant `DUREE_STABLE_S` (5 s).
- L'onglet En direct affiche l'écart actuel sous « Immobile depuis » : c'est pratique pour régler les seuils pendant les essais.
- Seul un vrai changement de position compte pour l'objectif « changer de position toutes les X min ».

- **Posture affichée** : une nouvelle posture doit durer `DUREE_CONFIRMATION_POSTURE` (8 s) et être nettement plus proche que l'actuelle (`MARGE_CHANGEMENT_POSTURE`, 25 %) avant de remplacer la posture affichée.

### Onglet Conseils

Les capsules (bien s'asseoir, bouger, corriger une posture, étirements) sont toutes dans `conseils.js` : pour changer un texte ou ajouter un étirement, on modifie seulement ce fichier. Source : CCHST.

### Force de la vibration

Dans Réglages : Douce (45 %), Moyenne (70 %) ou Forte (100 %), modifiables dans `CHOIX_FORCE` (config.js). L'application envoie la commande `F=70` au coussin (à la connexion et à chaque changement), et l'ESP32 règle la force par **PWM** sur D25. Une courte pleine puissance au début de chaque vibration aide le moteur à démarrer même à faible force.

### Reconnexion automatique

Tant que la page reste ouverte, le coussin choisi est mémorisé. Si la connexion coupe (veille de l'ordinateur, coussin éteint, trop loin), l'application réessaie toute seule (après 2 s, 5 s, 10 s, puis toutes les 30 s : `RECONNEXION_DELAIS_S`), et tout de suite quand on revient sur la page. Le temps sans données ne compte ni dans la journée ni dans l'immobilité (`TROU_DONNEES_S`). Si la page a été fermée ou rechargée, il faut recliquer sur « Connecter le coussin » (sécurité de Chrome).

### Affichage de la posture

La posture s'affiche **tout de suite** (`DUREE_AFFICHAGE_POSTURE = 0`), mais elle n'est **comptée** dans la journée qu'après 8 s (`DUREE_CONFIRMATION_POSTURE`). Les délais de détection du mouvement (changement de position, stabilité) ne changent pas.

### Capteurs en miroir

Si la gauche et la droite sont inversées sur le coussin, on ne touche pas aux câbles : dans `config.js`, `INDEX` échange les positions (`FG: 1, FD: 0, CG: 5, CD: 4`). La démo suit automatiquement. Après un changement de `INDEX`, refaire la calibration.
