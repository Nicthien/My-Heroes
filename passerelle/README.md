# Gateway

Lets friends play from their browser in a game hosted by someone else's Windows app.
The host's PC calls the gateway over HTTPS and waits for requests, so nothing is
opened on the router. The gateway stores nothing: games stay on the host's PC.

- `server.mjs`: the gateway. `start.mjs`: the gateway and the public site together.
- Host side: `desktop/relay.mjs`. Without a gateway, the app uses a direct link.
- Check: `npm run desktop:build`, then `node desktop/relay-check.mjs`. It also prints
  memory and traffic.

## Deploy

Follow [`docs/BASCULE-VPS.md`](../docs/BASCULE-VPS.md) (in French): it backs up the
online game, starts this stack beside it, switches the proxy and explains how to go
back. The files are `docker-compose.vitrine.yml` and `deploy/vitrine/`.

Players' online games are not moved to the Windows app: warn them first.

## Limits

`DEFAULT_LIMITS` in `server.mjs`: 100 games, 3 per address, 2 GB an hour per game and
20 GB an hour in all. Traffic is readable by the gateway while it passes through, and
a host decides what its own friends see at this address: only `/rejoindre/<code>`
leads there, and pages from one host are cleared before another one's open.
