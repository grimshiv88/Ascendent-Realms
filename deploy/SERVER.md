# Running Ascendant Realms on your own server

On Vercel the game's server only wakes up when someone asks it something, and every move goes
through Supabase, so players see each other late and the first request after a quiet spell can
take seconds. On your own always-on server the game runs all the time:

- **The live world** (`server/live/`) holds every connected player in memory. Each player keeps one
  open connection (a WebSocket at `/live`). About 20 times a second the server tells each player
  where the players near them are: close ones 20 times a second, further ones 10 or 5 times.
- **Every move is checked.** Nobody can move faster than the fastest dragon, teleport except to a
  portal or a town, or come out of a cave far from where they went in. A refused move puts the
  player back where the server has them; five in a minute are written in the Admin Board's log
  (by "Anti-cheat"). Admins with the Run fast, Fly or Teleport powers are not checked.
- **Attacks, spells and monster updates** go only to the players who can see you (a blow on
  someone's monster only to its owner), at most a few a second each. Messages are size-limited,
  floods close the connection, and only pages of the game itself may connect.
- **Accounts and saved progress stay in Supabase**, exactly as now. Nothing about saves changes.

The same code still runs on Vercel: there, with no live world, the game uses the old way by itself.
If a player's connection drops, their game reconnects on its own.

## What server to get

| Players online at once | Server | Monthly traffic |
| --- | --- | --- |
| up to about 1,000 (start here) | 4 vCPU (dedicated), 8 GB RAM, 80 GB NVMe, 1 Gbit/s | 5 TB |
| 1,000 to 3,000 | 8 vCPU (dedicated), 16 GB RAM, 160 GB NVMe, 1 Gbit/s | 20 TB |

- **System:** Ubuntu 24.04 LTS.
- **Where:** close to most of your players (for the UAE and the Gulf: a data centre in the UAE,
  Bahrain or Saudi Arabia). Every 1,000 km adds about 10 ms each way.
- **Database:** keep Supabase, but if you can, pick a server in or near Supabase's region, since
  saves and sign-ins talk to it. (Moving the database onto the same server later makes those
  instant too; ask for it when you want it.)
- Measured here (tools/loadtest.js): 1,000 players spread over the land used under half of one
  CPU core, 11 ms of each 50 ms tick, 110 MB of memory, and moves reached other players within
  about 70 ms on the same machine (add the distance to your server). The worst case, 500 players
  packed into one 600 m square (each seeing 40 others), sent about 9 MB/s in total.

## Setting it up (about 30 minutes, once)

1. **Buy the server** and a domain (or use one you have). Note the server's IP address.
2. **Point the domain at it:** at your domain seller, add an `A` record, for example
   `play` → the server's IP. (It can take a few minutes to work.)
3. **Sign in to the server** (your provider shows how: `ssh root@THE-IP`) and install Docker:
   ```sh
   curl -fsSL https://get.docker.com | sh
   ```
4. **Get the game:**
   ```sh
   git clone https://github.com/grimshiv88/Ascendent-Realms.git /opt/game && cd /opt/game
   cp deploy/env.example .env && nano .env
   ```
   Fill in `.env`: your domain, `APP_URL`, and copy every other value from Vercel (Project →
   Settings → Environment Variables). `DATABASE_URL` is the same Supabase connection string Vercel
   has as `POSTGRES_URL`.
5. **Start it:**
   ```sh
   docker compose up -d --build
   ```
   Open `https://your-domain/api/health`: it should say `"server":true`. That's it: the game is at
   `https://your-domain`.
6. **Close everything else on the server:** only ports 22 (SSH), 80 and 443 are needed.
   ```sh
   ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw --force enable
   ```

## Updating the game

```sh
cd /opt/game && git pull && docker compose up -d --build
```

Players are told "The server is restarting" and their game reconnects by itself a moment later.

## Checking on it

- `docker compose logs -f game` shows what the server is doing (and any errors).
- `https://your-domain/api/health` shows `players`: how many are connected right now.
- `docker compose restart game` restarts just the game.

## Vercel

Vercel can keep running at the same time (it uses the same database), so nobody is cut off while
you switch. Once the new address works, tell players the new link and, if you like, point the
Vercel address there too.

## Running it without Docker (for testing on a computer)

```sh
npm ci
DATABASE_URL=postgres://... npm start     # the game at http://localhost:3000
npm test                                  # the live world's checks
node tools/loadtest.js 1000 20 3000       # 1,000 fake players for 20 s over 3 km of land
```

Settings only for this server: `LIVE_OFF=1` turns the live world off; `TRUST_PROXY=1` (set by
docker-compose) reads players' addresses from Caddy; `LIVE_MAX_PER_IP` (default 8) is how many
connections one address may open; `LIVE_ORIGINS` lists other web addresses allowed to connect.
