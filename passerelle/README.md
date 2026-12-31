# Gateway

Lets friends play from their browser in a game hosted by someone else's Windows app.
The host's PC calls the gateway over HTTPS and waits for requests, so nothing is
opened on the router. The gateway stores nothing: games stay on the host's PC.

- `server.mjs`: the gateway. `start.mjs`: the gateway and the public site together.
- Host side: `desktop/relay.mjs`. Without a gateway, the app uses a direct link.
- Check: `npm run build`, copy `public` and `.next/static` into `.next/standalone`,
  then `node desktop/relay-check.mjs`. It also prints memory and traffic.

## Deploy

Publish the image, then on the server:

```bash
docker compose -f docker-compose.vitrine.yml up -d
curl https://myheroes.nthstudio.eu/passerelle
```

The answer must be `{"service":"my-heroes-passerelle","version":1}`.

This replaces the online game. Before stopping it, back up its database and warn the
players: their online games are not moved to the Windows app. To go back, start the
previous compose file again.

The reverse proxy must set `X-Forwarded-For`, replace any value sent by visitors,
accept 32 MB requests and wait at least 60 seconds for an answer.

## Limits

`DEFAULT_LIMITS` in `server.mjs`: 100 games, 3 per address, 2 GB an hour per game and
20 GB an hour in all. Traffic is readable by the gateway while it passes through, and
a host decides what its own friends see at this address: only `/rejoindre/<code>`
leads there, and pages from one host are cleared before another one's open.
