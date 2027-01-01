# Bascule du VPS : du jeu en ligne à la vitrine

Remplace le jeu en ligne par le **site de présentation** et la **passerelle** qui
relie les amis à une partie hébergée par l'application Windows. Les parties en
ligne ne sont pas transférées : elles restent dans la base du VPS, arrêtées.

Principe : le nouveau conteneur démarre **à côté** de l'ancien. La bascule se
résume ensuite à changer l'adresse vers laquelle Caddy envoie les visiteurs, et le
retour arrière à remettre l'ancienne.

> **Rien n'est supprimé.** L'ancien conteneur, son image, la base et ses volumes
> restent en place. Ne lancez jamais `docker compose down -v`, `docker volume rm`,
> `docker system prune` ni `docker image prune -a`. N'utilisez pas non plus
> `docker compose down` dans le dossier de Supabase : Caddy passe par son réseau.

Repères : 🟢 lecture ou ajout, sans effet sur les joueurs · 🟠 coupe le jeu en
ligne, réversible · 🔴 efface ou écrase des données.

Les commandes se lancent sur le VPS. Les noms viennent de [VPS.md](VPS.md) ;
**l'étape 1 vérifie qu'ils correspondent au vrai serveur**.

```bash
DOMAINE='<domaine-du-jeu>'            # par exemple myheroes.exemple.fr
VERSION='1.6.0'
IMAGE="nicthien/my-heroes:$VERSION"
SAUVE=/opt/my-heroes/bascule          # sauvegardes et anciens réglages
```

## Avant de commencer

- [ ] La version Windows est publiée sur
      [NTH-Studio/Downloads](https://github.com/NTH-Studio/Downloads/releases), où le
      site renvoie les joueurs.
- [ ] Les joueurs sont prévenus et la date annoncée est passée.
- [ ] L'image `$IMAGE` est sur Docker Hub, ou copiée sur le VPS
      (`docker save` puis `docker load`).
- [ ] `docker-compose.vitrine.yml` et le dossier `deploy/vitrine/` sont copiés dans
      `/opt/my-heroes/vitrine/`.
- [ ] L'instantané du VPS chez l'hébergeur date de moins de 24 heures.

Tant que la bascule n'est pas faite, la passerelle n'existe pas : les parties
« Par Internet » utilisent le lien direct, et l'ami doit installer l'application.

## 1. Vérifier l'état actuel 🟢

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
docker network ls
docker inspect my-heroes-caddy --format '{{json .NetworkSettings.Networks}}'
cat /opt/my-heroes/caddy/Caddyfile
df -h /opt /var/lib/docker; free -h
crontab -l
curl -sI "https://$DOMAINE" | head -5
```

Arrêtez-vous et adaptez la suite si :

| Constat | Conséquence |
| --- | --- |
| `my-heroes-app`, `my-heroes-caddy` ou `supabase-db` porte un autre nom | remplacer le nom partout ; pour la base, `DB_CONTAINER=<nom>` |
| Caddy n'est pas sur `supabase_default` | `PROXY_NETWORK=<réseau de Caddy>` à l'étape 4 |
| Le proxy n'est pas Caddy, ou n'est pas dans Docker | le diriger vers `127.0.0.1:3001` ; voir « Exigences du proxy » |
| Le Caddyfile contient d'autres sites | ne modifier que le bloc du jeu à l'étape 6 |
| Une tâche planifiée ou un outil met les conteneurs à jour | la suspendre |
| Le domaine passe par Cloudflare (nuage orange) | repasser en « DNS only », sinon tous les visiteurs partagent les mêmes limites |
| Moins de 3 Go libres | faire de la place **sans** `prune`, ou agrandir le disque |

## 2. Répéter la sauvegarde 🟢

À faire la veille, pendant que le jeu tourne. Le script lit la base, la restaure
dans un conteneur jetable sans réseau et compare chaque table.

```bash
mkdir -p "$SAUVE" && chmod 700 "$SAUVE"
bash /opt/my-heroes/vitrine/deploy/vitrine/backup-and-verify.sh "$SAUVE/repetition"
```

Attendu : `OK: … tables identical`. Une différence sur quelques tables est normale
si des joueurs jouent à ce moment-là ; l'étape 5 refait le contrôle à l'arrêt.

## 3. Mettre l'ancien jeu à l'abri 🟢

`~/update.sh` télécharge `:latest` : il pourrait remplacer l'ancienne version.

```bash
docker tag "$(docker inspect my-heroes-app --format '{{.Image}}')" my-heroes:avant-bascule
cp -p /opt/my-heroes/caddy/Caddyfile "$SAUVE/Caddyfile.avant"
cp -p /opt/my-heroes/app/.env "$SAUVE/app.env.avant"
cp -p /opt/my-heroes/app/docker-compose.yml "$SAUVE/app.compose.avant.yml"
cp -p /opt/my-heroes/supabase/.env "$SAUVE/supabase.env.avant"
[ ! -f ~/update.sh ] || mv ~/update.sh ~/update.sh.suspendu
```

Le dossier `$SAUVE` contient des mots de passe et des comptes de joueurs : ne le
partagez pas.

## 4. Démarrer la vitrine à côté 🟢

```bash
cd /opt/my-heroes/vitrine
cat > .env <<EOF
VITRINE_IMAGE=$IMAGE
APP_PUBLIC_URL=https://$DOMAINE
PROXY_NETWORK=supabase_default
VITRINE_PORT=3001
EOF
docker compose -p vitrine -f docker-compose.vitrine.yml up -d
sleep 40
docker inspect my-heroes-vitrine --format '{{.State.Health.Status}}'   # healthy
curl -s http://127.0.0.1:3001/passerelle   # {"service":"my-heroes-passerelle","version":1}
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/        # 200
```

Le jeu en ligne tourne toujours. Si un contrôle échoue, restez-en là :
`docker compose -p vitrine -f docker-compose.vitrine.yml stop`.

Préparez le nouveau réglage de Caddy, sans l'activer :

```bash
sed "s|{\$SITE_ADDRESS}|$DOMAINE|" deploy/vitrine/Caddyfile > "$SAUVE/Caddyfile.vitrine"
docker cp "$SAUVE/Caddyfile.vitrine" my-heroes-caddy:/tmp/Caddyfile.vitrine
docker exec my-heroes-caddy caddy validate --adapter caddyfile --config /tmp/Caddyfile.vitrine
```

## 5. Arrêter le jeu et sauvegarder 🟠

**Le jeu en ligne est coupé à partir d'ici.** Demandez le feu vert avant.

```bash
docker stop my-heroes-app
bash /opt/my-heroes/vitrine/deploy/vitrine/backup-and-verify.sh "$SAUVE/finale"
```

Le résultat doit être `OK`. Sinon, `docker start my-heroes-app` et cherchez la
cause. Copiez ensuite `$SAUVE/finale` **hors du VPS** et comparez l'empreinte
`.sha256` avant de continuer.

## 6. Basculer Caddy 🟠

```bash
cp "$SAUVE/Caddyfile.vitrine" /opt/my-heroes/caddy/Caddyfile
docker exec my-heroes-caddy grep -c my-heroes-vitrine /etc/caddy/Caddyfile   # 1
docker exec my-heroes-caddy caddy reload --config /etc/caddy/Caddyfile
```

Utilisez `cp`, pas `mv` ni `sed -i` : Docker suit le fichier d'origine, et un
fichier remplacé ne serait pas vu. Si `grep` affiche `0`, lancez
`docker restart my-heroes-caddy`.

## 7. Contrôler

```bash
curl -s "https://$DOMAINE/passerelle"
for p in / /guide /robots.txt /sitemap.xml; do curl -s -o /dev/null -w "$p %{http_code}\n" "https://$DOMAINE$p"; done   # 200
curl -s -o /dev/null -w '%{http_code}\n' "https://$DOMAINE/api/games"   # 404
docker logs --since 10m my-heroes-vitrine
```

Puis une vraie partie, qui décide du maintien :

- [ ] dans l'application Windows, créer une partie « Par Internet » ;
- [ ] ouvrir le lien sur un téléphone **en 4G/5G**, rejoindre et jouer un tour ;
- [ ] laisser les deux pages ouvertes 5 minutes, puis jouer un autre tour.

## Retour arrière (quelques minutes) 🟠

À tout moment, tant que l'ancien conteneur existe. La base n'a pas bougé : il n'y a
rien à restaurer.

```bash
docker start my-heroes-app
cp "$SAUVE/Caddyfile.avant" /opt/my-heroes/caddy/Caddyfile
docker exec my-heroes-caddy caddy reload --config /etc/caddy/Caddyfile
curl -sI "https://$DOMAINE" | head -3
docker stop my-heroes-vitrine
```

Utilisez `docker start`, pas `docker compose up` ni `update.sh`, qui pourraient
prendre une version plus récente. Si le conteneur a disparu : mettre
`REGISTRY_IMAGE=my-heroes:avant-bascule` dans `/opt/my-heroes/app/.env`, puis
`docker compose up -d --pull never`.

### Restaurer la base 🔴

Seulement si la base elle-même est abîmée. **Écrase toutes les données actuelles** :
faites d'abord une nouvelle sauvegarde, et demandez un accord séparé.

```bash
docker stop my-heroes-app
docker exec -i supabase-db pg_restore -h 127.0.0.1 -U supabase_admin -d postgres \
  --clean --if-exists < "$SAUVE/finale/<fichier>.dump"
docker start my-heroes-app
```

## Après la bascule

- Gardez l'ancien conteneur, l'image `my-heroes:avant-bascule`, les volumes et une
  copie de la sauvegarde hors du VPS.
- Après quelques semaines sans problème, `docker compose stop` dans
  `/opt/my-heroes/supabase` libère la mémoire sans rien effacer (🟠, réversible avec
  `docker compose start`). Suspendez alors aussi la sauvegarde quotidienne.
- La sauvegarde contient les adresses e-mail des joueurs. La supprimer un jour est
  une décision à part 🔴.
- Mettre à jour la vitrine : changer `VITRINE_IMAGE` dans
  `/opt/my-heroes/vitrine/.env`, puis relancer la commande `up -d` de l'étape 4.
  Les parties entre amis en cours sont coupées quelques secondes.

## Exigences du proxy

`deploy/vitrine/Caddyfile` les remplit. Un autre proxy doit : remplacer
`X-Forwarded-For` par la vraie adresse du visiteur, accepter des requêtes de 32 Mo
et attendre une réponse au moins 60 secondes. Aucun WebSocket n'est utilisé.

## Ce qui a été essayé

Le 31 décembre 2026, sur un PC avec Docker, jamais sur le VPS :

- le site et la passerelle derrière Caddy en HTTPS : pages, plan du site, limites,
  réponses longues et volumineuses, avec un faux jeu à la place de l'application ;
- la sauvegarde, la restauration d'essai, la restauration sur place et le refus
  d'un fichier abîmé, avec des données inventées (Supabase Postgres 17.6) ;
- la bascule de Caddy et le retour arrière, avec un faux ancien jeu.
