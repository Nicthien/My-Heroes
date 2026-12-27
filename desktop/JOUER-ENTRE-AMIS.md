# Jouer entre amis

Une seule personne héberge la partie. Son PC reste allumé, avec My Heroes ouvert.

## Même maison, même Wi-Fi

1. L'hôte clique sur **Nouvelle partie**, puis sur **Multijoueur**, et crée la partie.
2. Si Windows demande une autorisation, il accepte pour les **réseaux privés**.
3. La salle d'attente affiche le lien « Même réseau » : il l'envoie à ses amis.
4. Chaque ami ouvre ce lien dans son navigateur, sur PC, tablette ou téléphone. S'il a My Heroes, il peut aussi le coller dans **Rejoindre un ami**.
5. L'ami choisit un pseudo et un code personnel. Il les retapera pour revenir.
6. Les amis cliquent sur **Rejoindre**, puis l'hôte démarre la partie. Les places vides sont jouées par l'IA.

Pour reprendre une partie déjà commencée, le lien est aussi dans **Options > Parties à plusieurs**.

Après un redémarrage du PC de l'hôte, le même lien fonctionne. Si l'adresse du PC a changé, l'hôte envoie le nouveau lien ; les amis retrouvent leur partie avec leur pseudo et leur code personnel.

## À distance

N'ouvrez pas de port sur la box : le jeu n'est pas fait pour être exposé sur Internet. Utilisez un réseau privé comme [Tailscale](https://tailscale.com/download).

1. L'hôte et ses amis installent Tailscale et se connectent.
2. L'hôte [partage son PC](https://tailscale.com/docs/features/sharing) avec chaque ami depuis Tailscale.
3. Dans la salle d'attente, l'hôte envoie le lien « À distance (Tailscale) ».

## Ça ne marche pas

- **La page ne s'ouvre pas :** l'hôte vérifie que son jeu est ouvert aux amis et que les appareils sont sur le même réseau. Un Wi-Fi « invité » isole souvent les appareils.
- **Windows bloque :** dans *Pare-feu Windows > Autoriser une application*, cocher **Privé** pour My Heroes. Le réseau du PC doit être déclaré « privé ».
- **Un lien a trop circulé :** **Nouveau lien** rend l'ancien inutilisable.
