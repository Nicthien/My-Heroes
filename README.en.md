# My Heroes

[Français](README.md) · **English**

Turn-based fantasy strategy game.

[![Support on Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/nthstudio)

This game is a personal project built in my spare time. If you enjoy it and want to support it, you can buy me a Ko-fi: [ko-fi.com/nthstudio](https://ko-fi.com/nthstudio). Thank you!

## Description

My Heroes is a turn-based strategy game where players explore a map, gather resources, recruit heroes and armies, and face their opponents in tactical battles. Built with Next.js, Supabase and Phaser.

## Public site and guide

- Showcase: [https://myheroes.nthstudio.eu/](https://myheroes.nthstudio.eu/)
- Public guide: [https://myheroes.nthstudio.eu/guide](https://myheroes.nthstudio.eu/guide)
- Sitemap: [https://myheroes.nthstudio.eu/sitemap.xml](https://myheroes.nthstudio.eu/sitemap.xml)

The root route is a server-rendered public page. Every editorial guide page has
its own canonical URL, while authentication, dashboard, game, and development
screens are excluded from search indexing.

## Play on Windows

Download `My-Heroes-1.5.0-Setup.exe` from the [latest release](https://github.com/Nicthien/My-Heroes/releases/latest) and run it. Nothing else to install, and the game works offline.

## Prerequisites

- Node.js 20.9+
- Docker Desktop running (for local Supabase)
- npm

## Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development environment:
   ```bash
   npm run dev
   ```
   This starts local Supabase, pulls its variables, and launches Next.js.

3. Open [http://localhost:3000](http://localhost:3000).

Supabase Studio is available at [http://127.0.0.1:56023](http://127.0.0.1:56023).

## Useful commands

```bash
npm run dev:web       # Next.js only
npm run dev:supabase  # local Supabase only
npm run db:reset      # recreate the local DB from migrations
npm run dev:stop      # stop local Supabase
npm run test:e2e:gameplay # start local Supabase, seed an E2E user, then run a full gameplay run
```

The local schema is versioned in [`supabase/migrations`](supabase/migrations). The
[`supabase/schema.sql`](supabase/schema.sql) file is handy to apply the schema to a Supabase
project via the SQL Editor.

## Self-hosted deployment (Unraid / Docker)

The Docker image is **generic**: no URL or key is compiled in. All configuration
is read at **runtime** from the container environment, so the same public image
(`nicthien/my-heroes` on Docker Hub) works for anyone, with their own values.

```bash
docker run -d --name my-heroes -p 3000:3000 \
  -e SUPABASE_URL="http://<supabase-host>:8000" \
  -e SUPABASE_ANON_KEY="<anon / publishable key>" \
  -e SUPABASE_SERVICE_ROLE_KEY="<service role key>" \
  -e SUPABASE_INTERNAL_URL="http://<supabase-host>:8000" \
  nicthien/my-heroes:latest
```

To auto-apply schema migrations at boot, add
`-e SUPABASE_DB_URL="postgresql://postgres:<password>@<supabase-host>:5432/postgres"`
(see [`docs/UNRAID.md`](docs/UNRAID.md) → "Step 5", including the one-time
`baseline` run on first use).

The container runs only the Next.js frontend: a Supabase backend must already be
running. **Full Unraid guide (self-hosted Supabase + Unraid template + dedicated
IPs): [`docs/UNRAID.md`](docs/UNRAID.md).** Packaging: [`Dockerfile`](Dockerfile),
[`RELEASE.md`](RELEASE.md).

## Environment variables (runtime)

| Variable | Required | Description |
|----------|----------|-------------|
| `SUPABASE_URL` | yes | Browser-facing Supabase URL. A private/LAN value enables the `/api/supabase` proxy. |
| `SUPABASE_ANON_KEY` | yes | Anon / publishable key (public by design). |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Service role key, server-only. |
| `SUPABASE_INTERNAL_URL` | no | Where the server reaches Supabase. Defaults to `SUPABASE_URL`. |
| `SUPABASE_DB_URL` | no | Direct Postgres URL (`postgres` + `POSTGRES_PASSWORD`) used to apply migrations at boot. Unset = no auto-migration. See [`docs/UNRAID.md`](docs/UNRAID.md) → Step 5. |
| `MIGRATE_ON_BOOT` | no | Set to `false` to disable the boot-time migration step. Defaults to `true`. |
| `USE_SMTP` | no | `true` to enable outgoing email (signup confirmation + welcome); login stays blocked until the address is confirmed. Defaults to `false` (instant signup, no email). |
| `APP_PUBLIC_URL` | recommended in production | Official public origin (e.g. `https://myheroes.example.com`) used for confirmation links, canonicals, sitemap, robots, and social previews. |
| `SMTP_HOST` | if SMTP | SMTP server host. |
| `SMTP_PORT` | no | SMTP port. Defaults to `587`. |
| `SMTP_SECURE` | no | `true` for implicit TLS (port 465), `false` for STARTTLS (587/25). Defaults to `false`. |
| `SMTP_USER` | if SMTP | SMTP username. |
| `SMTP_PASS` | if SMTP | SMTP password. |
| `SMTP_FROM` | if SMTP | `From` header, e.g. `My Heroes <no-reply@example.com>`. |
| `USE_IMAP` | no | `true` to enable reading bug reports (`[My-Heroes][BUG-REPORT]`) from the admin panel. Defaults to `false`. |
| `IMAP_HOST` | if IMAP | IMAP host. |
| `IMAP_PORT` | no | IMAP port. Defaults to `993`. |
| `IMAP_SECURE` | no | `true` for implicit TLS (993), `false` for STARTTLS / plain (143). Defaults to `true` when port is 993. |
| `IMAP_USER` | if IMAP | IMAP username. |
| `IMAP_PASS` | if IMAP | IMAP password. |
| `IMAP_MAILBOX` | no | Mailbox to scan. Defaults to `INBOX`. |

> Locally, `npm run dev` injects the config automatically from `supabase status`
> (via the `NEXT_PUBLIC_*` names in `.env`, kept as a dev fallback).

## Admin account

An admin account is **created automatically on the server's first boot** (on any
install), if it doesn't already exist:

- Email: `admin@myheroes.local`
- Username: `Admin`
- Password: `ChangeMe`

⚠️ **This is a server-management account only — it cannot play.** It can
administer and observe games, but **cannot join a game as a player** (the API
returns 403 on join, and creating a game as admin does not add them as a player).

The profile is flagged `must_change_password`, so the UI requires changing the
password on first login. Seeding is **idempotent** (an existing account is never
overwritten).

Override via environment variables: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`,
and `ADMIN_SEED_DISABLED=1` to turn the seed off entirely. Locally, `npm run
admin:ensure` does the same on demand.

## Tech stack

- **Frontend**: Next.js, React, Tailwind CSS
- **Backend**: Next.js Route Handlers, Supabase JS
- **Database**: Supabase Postgres
- **Authentication**: Supabase Auth
- **Realtime**: Supabase Realtime
- **Map rendering**: Phaser

## License

Personal project, all rights reserved on the code and artwork. Playing and sharing the official installer is allowed, free of charge: see [LICENSE](LICENSE).
