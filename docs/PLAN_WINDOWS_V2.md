# My Heroes sur Windows : emballer le vrai jeu

Remplace l'approche de `PLAN_WINDOWS.md`, qui réécrit l'interface d'aventure, le déroulement de partie et l'IA.

## Principe

L'application Windows lance **le même build Next.js que le Web** : même HUD, mêmes routes API, même IA. Seul ce qui entoure le jeu change.

```text
MyHeroes.exe (Electron : fenêtre, démarrage, arrêt)
 ├─ serveur Next.js du jeu (.next/standalone, inchangé)
 ├─ PostgREST (API de données, la même que dans Supabase)
 ├─ PostgreSQL 17 portable (données dans %LOCALAPPDATA%)
 └─ mini-service d'authentification locale (à écrire)
```

**Règle joueur :** le joueur n'installe que My Heroes. Base, serveur et moteur Node.js sont inclus dans l'installateur, sans Docker, compte ni autre logiciel. Le solo fonctionne sans Internet. À vérifier sur un Windows vierge avant toute publication.

**Règle de code :** aucune règle de jeu, aucun écran et aucune IA propres à Windows. Si une étape oblige à en créer, on s'arrête et on revoit le plan.

## Pourquoi c'est réaliste

| Besoin du jeu | Constat dans le code | Solution locale |
|---|---|---|
| Serveur | `output: "standalone"` est déjà utilisé pour Docker | Réutilisé, à reconstruire sous Windows |
| Configuration | URL et clés lues au démarrage | Le lanceur les fournit |
| Données | Environ 590 appels `.from()`, aucun appel `.rpc()` trouvé | PostgREST, sans réécrire ces appels |
| Schéma | 41 migrations et `scripts/migrate-db.mjs` | Réutilisés après une préparation des rôles Supabase |
| Temps réel | Sur une adresse locale, le jeu interroge déjà le serveur (5 s, 1 s en combat) | Rien à ajouter |
| Authentification | Une dizaine d'opérations : connexion, session, compte, administration | Mini-service local |
| E-mails, captcha, mesure d'audience | Optionnels | Désactivés |

## Choix techniques

- **PostgreSQL + PostgREST** en premier choix : ce sont les briques de Supabase. PostgreSQL existe en archive Windows sans installation ; l'archive Windows de PostgREST pour la version retenue reste à confirmer.
- **Tinbase** en secours : il regroupe base, API et authentification et utilise PGlite sous Windows. Le projet se déclare en version alpha, trop fragile comme premier choix pour des sauvegardes.
- **Supabase sans Docker** écarté : Windows n'est pas pris en charge.
- **Electron** pour avoir une vraie fenêtre sans console. Contrepartie : un téléchargement plus lourd.

## Étapes

### 0. Mettre à l'abri

- [ ] Commiter tout le travail de ChatGPT sur une branche d'archive. Le dossier de travail contient des changements absents de `candidate/windows-1.5.0-rc.2`.
- [ ] Créer `feature/windows-app` depuis `master` (1.4.1), sans ce travail.
- [ ] Sauvegarder la base OVH et tester sa restauration. Ne rien arrêter.

**Terminé quand** `master` est propre et que rien n'est perdu.

### 1. Prouver que ça marche (étape décisive)

Sans Electron ni installateur : un script démarre les briques, puis le build Next.js.

- [x] Démarrer PostgreSQL portable et créer ce que Supabase fournit d'habitude : rôles, schéma `auth`, `auth.uid()`, publication `supabase_realtime`.
- [x] Appliquer les 41 migrations sans les modifier.
- [x] Brancher PostgREST et une authentification minimale derrière une seule adresse locale.
- [x] Jouer une vraie partie contre l'IA : déplacement, construction, combat, fin de tour, redémarrage, reprise.

**Terminé quand** cette partie fonctionne réseau coupé, sans Docker, avec ton HUD et ton IA.
**Sinon**, essayer Tinbase avec le même scénario. Si les deux échouent, on arrête avant d'avoir investi davantage.

**Résultat du 23 décembre 2026 : réussi avec PostgreSQL 17 et PostgREST, Tinbase est inutile.**

- Code dans `desktop/` : `stack.mjs` (démarrage), `gateway.mjs` (comptes locaux), `bootstrap.sql` (base). Rien n'a changé dans `src/`.
- `node desktop/check.mjs` : le test de partie du Web, puis un redémarrage avec comparaison de toutes les tables.
- `npx tsx desktop/play.mjs` : connexion, construction, bataille manuelle, trois jours contre l'IA, redémarrage et reprise, navigateur sans accès extérieur.
- Mesures : environ 12 s au premier lancement, 3 s ensuite ; 460 Mo sur disque avant compression et sans Electron.
- Reste à vérifier : câble réseau débranché, PC Windows vierge (arrêt brutal vérifié à l'étape 2).

### 2. Rendre le solo agréable

- [x] Créer un compte local permanent au premier lancement et ouvrir directement le tableau de bord. Ne pas utiliser le mode invité, dont les parties sont temporaires.
- [x] Générer les clés et mots de passe sur chaque PC, jamais dans l'exécutable.
- [x] Masquer ce qui n'a pas de sens hors ligne : inscription, e-mails, classement public.
- [x] Sauvegarder automatiquement avant chaque mise à jour, exporter et restaurer.

**Terminé quand** un joueur lance le jeu et joue sans voir de technique.

**Résultat du 23 décembre 2026 : réussi.**

- Lancer le jeu ouvre directement le tableau de bord, avec un compte local permanent et sans mot de passe. Pseudo et langue se changent dans les options.
- Masqués dans l'application Windows seulement : accueil public, connexion, inscription, rejoindre, déconnexion, signalement de bug, e-mail, mot de passe, classement.
- Sauvegardes (`desktop/saves.mjs`) : une par jour, une avant chaque mise à jour, une avant chaque restauration, plus l'export et l'ouverture d'un fichier `.mhsave` dans les options. Le fichier ne contient que des données, aucun code.
- Corrigé pour le Web aussi : un arrêt du serveur pendant le tour de l'IA bloquait la partie. Ce tour est maintenant repris au démarrage.
- `node desktop/saves-check.mjs` : export, fichiers refusés, restauration identique, sauvegarde d'une version plus ancienne, application tuée pendant le tour de l'IA, base arrêtée brutalement, reprise.
- Pour l'étape 3 : appeler `startStack()`, ouvrir `startUrl`, ouvrir les liens externes et le guide hors de la fenêtre du jeu, afficher une attente au premier lancement (12 à 30 s).

### 3. Emballer

- [x] Fenêtre Electron, instance unique, arrêt propre de la base, journal en cas d'erreur.
- [x] Installateur Windows. La désinstallation conserve les parties et les sauvegardes.
- [x] Nom d'utilisateur avec espace, accent ou autre alphabet.
- [ ] Essai sur un Windows vierge.
- [x] Licences des composants réunies dans le dossier `licences` du jeu.
- [x] Signature : la 1.5.0 est publiée sans. Windows peut afficher un avertissement.
- [x] Conditions données aux joueurs : jouer et redistribuer l'installateur, gratuitement (`LICENSE`).

**Terminé quand** l'installation, la mise à jour et la reprise d'une partie passent sur ce PC vierge.

**Résultat du 23 décembre 2026 : installateur prêt, PC vierge non essayé.**

- `npm run desktop:build` produit `.desktop/package/My-Heroes-1.4.1-Setup.exe` : 280 Mo, 579 Mo une fois installé, sans droits d'administrateur.
- Mode d'emploi : `desktop/README.md`.
- `node desktop/app/check.mjs` : lancement, vraie carte, liens externes, fermeture, second lancement, application tuée.
- `node desktop/app/installer-check.mjs` : installation, mise à jour refusée si le jeu est ouvert, mise à jour, désinstallation, réinstallation. La partie est conservée à chaque fois.
- Pièges corrigés pour les autres PC : lien vers le `node_modules` de ce PC, bibliothèque d'images et DLL Microsoft absentes, PostgreSQL qui échouait avec un accent dans le chemin.

### 4. Jouer entre amis

- [x] Bouton « Entre amis » : le jeu s'ouvre au réseau local, fermé par défaut. La base reste privée au PC.
- [x] Les invités rejoignent depuis leur navigateur ou l'application, avec le salon actuel.
- [x] Pour jouer à distance, documenter un réseau privé comme Tailscale : `desktop/JOUER-ENTRE-AMIS.md`.
- [ ] Essai avec un deuxième appareil réel et le pare-feu Windows.

**Terminé quand** deux appareils finissent une partie et se reconnectent après un redémarrage.

**Résultat du 23 décembre 2026 : réussi avec deux navigateurs séparés sur ce PC, par son adresse réseau. Deuxième appareil réel non essayé.**

- `desktop/friends.mjs` est la seule porte ouverte au réseau. Il faut le lien d'invitation, puis un pseudo et un code personnel.
- Un invité ne peut atteindre ni la base, ni la session de l'hôte, ni ses sauvegardes : deux verrous indépendants, testés.
- `node desktop/friends-check.mjs` : intrus refusés, partie à deux jusqu'à sa fin, redémarrage, retour depuis un autre appareil, nouveau lien, fermeture.
- La connexion est en `http` : elle convient à la maison ou à Tailscale, pas à un port ouvert sur Internet.
- Installateur reconstruit, mais son essai automatique n'a pas été rejoué : le jeu est installé sur ce PC et l'essai toucherait à cette installation.
- Corrigé pour le Web aussi : la page de jeu échouait en `http` sur une adresse réseau (`crypto.randomUUID`).

### 5. Publier, puis fermer OVH

- [ ] Publier l'installateur sur GitHub.
- [ ] Prévenir les joueurs, deux semaines avant l'arrêt, et proposer l'export de ce qui doit être gardé.
- [ ] Vérifier ce que le serveur héberge d'autre avant toute résiliation.
- [ ] Arrêter My Heroes, garder la sauvegarde, puis supprimer après un délai de sécurité.

**Terminé quand** le jeu s'installe et se joue sans aucun serveur OVH.

## Que garder du travail de ChatGPT

| Élément | Décision proposée |
|---|---|
| Interface `scripts/desktop` et logique `src/lib/game/local` | Archiver, ne pas reprendre |
| Corrections de règles (Tremblement de terre, machines de guerre, Graal) | Reprendre une par une, avec test |
| Mises à jour de dépendances | Reprendre dans un commit séparé |
| Script d'installateur | Servir d'inspiration à l'étape 3 |
| Nouvelle licence et Google Analytics | À décider par toi, hors de ce chantier |

## Risques

| Risque | Réponse |
|---|---|
| Les migrations attendent des éléments propres à Supabase | Testé en premier, à l'étape 1 |
| Bibliothèques natives, dont `sharp`, dans le paquet Windows | Construire et tester sous Windows |
| Coupure de courant pendant une partie | PostgreSQL, sauvegardes automatiques, essai d'arrêt brutal |
| Antivirus ou pare-feu | Écoute locale par défaut, réseau ouvert seulement par « Entre amis », essai sur PC vierge |
| Taille du téléchargement | Mesurer à l'étape 1, réduire à l'étape 3 |

## Contrôles à chaque étape

- `npm run lint`, `npx tsc --noEmit`, les scripts `validate:*` et `npm run test:e2e`.
- `npm run test:e2e:gameplay` contre la version locale : le même test que le Web, sans version Windows à part.
- Aucun fichier ajouté sous `src/lib/game/` pour Windows.
