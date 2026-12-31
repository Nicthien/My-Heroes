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

## Par Internet

1. L'hôte clique sur **Nouvelle partie**, puis sur **Par Internet**, et crée la partie.
2. Il envoie le lien `https://...` affiché dans la salle d'attente.
3. Chaque ami clique sur le lien et joue dans son navigateur. Il n'a rien à installer.

L'accès se referme quand l'hôte quitte le jeu. Pour reprendre la partie plus tard, il le rouvre dans **Options > Parties à plusieurs > Jouer par Internet** : le lien reste le même.

La partie reste sur le PC de l'hôte. Les échanges passent par la passerelle `myheroes.nthstudio.eu`, qui ne garde rien.

Sous Windows, un ami peut cliquer sur **Ouvrir dans l'application Windows** pour continuer dans My Heroes, avec le même pseudo et le même code personnel.

### Lien direct

Si la passerelle ne répond pas, le jeu donne un lien direct `myheroes://...`. L'hôte peut aussi le choisir avec **Lien direct vers mon PC**. Il est chiffré, mais chaque ami a besoin de My Heroes 1.6.0. Si le lien n'est pas cliquable, il le colle dans **Rejoindre un ami**.

- **La box refuse :** activez l'UPnP dans ses réglages, ou redirigez le port indiqué par le jeu (47601, TCP) vers le PC de l'hôte. Ne redirigez jamais le port 47600 : il n'est pas chiffré.
- **Ça ne marche toujours pas :** certains fournisseurs partagent une même adresse entre plusieurs clients. Passez alors par Tailscale.

Pour trouver l'adresse Internet de l'hôte, le jeu interroge au besoin un serveur public (Google, Nextcloud ou sipgate), qui ne reçoit rien d'autre.

## Avec Tailscale

[Tailscale](https://tailscale.com/download) relie les PC sans rien ouvrir sur la box.

1. L'hôte et ses amis installent Tailscale et se connectent.
2. L'hôte [partage son PC](https://tailscale.com/docs/features/sharing) avec chaque ami depuis Tailscale.
3. Dans la salle d'attente, l'hôte envoie le lien « À distance (Tailscale) ».

## Ça ne marche pas

- **La page ne s'ouvre pas :** l'hôte vérifie que son jeu est ouvert aux amis et que les appareils sont sur le même réseau. Un Wi-Fi « invité » isole souvent les appareils.
- **Windows bloque :** dans *Pare-feu Windows > Autoriser une application*, cocher **Privé** pour My Heroes. Le réseau du PC doit être déclaré « privé ».
- **Un lien a trop circulé :** **Nouveau lien** rend l'ancien inutilisable.
