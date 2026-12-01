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
| up to about 3,000 (start here) | 4 vCPU (dedicated), 8 GB RAM, 80 GB NVMe, 1 Gbit/s | 10 TB |

That is for ONE server (one world). It is not a limit on the game: more players means more
servers, each its own world (see "More than one server" below).

The server uses all of the machine's cores: one process runs the live world, and one worker
process for each other core answers saves, sign-ins and everything else (`API_WORKERS=auto` in
docker-compose.yml). Measured on a 4-core machine that also ran the database and the 3,000 fake
players themselves: 3,000 players walking, reporting in and saving, with the live world at 80% of
its core and saves answered in 10 ms (33 ms for the slowest 5%). Without the split, one process
is full at about 1,000 to 1,200.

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

## More than one server

Each official server is its own world: its own machine, its own database, its own players, land
and Kings. Players choose one when they sign up (from the list, by its code, or "Join any
server") and stay on it. Only you add servers, on the Admin Board's **Servers** tab.

The first server is the **main** one: it keeps the list and remembers which email plays where.
To add another server:

1. On the main server's Admin Board, open **Servers** and add it: a code (like `EU-WEST-1`), a
   name, its continent and region, and the address it will have. Mark it "Opening soon" for now.
2. Make a new database for it (a new Supabase project in that part of the world).
3. Set up the new machine exactly as above, with its own domain and its own `DATABASE_URL`, and
   in its `.env` also set:
   ```sh
   SERVER_CODE=EU-WEST-1                       # the code you gave it
   SERVER_DIRECTORY=https://play.example.com   # the main server's address
   SERVER_SECRET=the-same-long-random-text     # also add this line to the main server's .env
   ```
   Make the secret once (`openssl rand -hex 32`) and use the same one on every server. After
   adding it to the main server's `.env`, restart the main server (`docker compose up -d`).
4. Open `https://new-domain/api/health`: it should show `"serverCode":"EU-WEST-1"`. Then set the
   server to "Open" on the Servers tab. It appears in every player's list within 15 seconds.

A player who signs in at the wrong server is shown a link to their own. An email can only ever
be on one server.

**Men's and women's servers.** Men and women never share an official server, so the game needs at
least one of each: give every server "Who plays here" (Men's or Women's) on the Servers tab. The
first server is a men's server. Until a women's server is open, women can't sign up (they are told
it opens soon), and an older account that says it is female waits, kept safe, until one opens. A
**Family Realm** (for both, for one family) must be ticked "Private Realm": it is joined only by its
code, never by "Join any server". Moving an account between servers (a player found pretending to
be the other gender, after an admin's review) and friends chatting across servers both need every
server's address and the same `SERVER_SECRET` on all of them. 

**The women's world on the same machine.** `docker compose up -d --build` starts it already: the
`sisters` service in docker-compose.yml is the same game on the same database (Supabase), but its
players, map and everything else live in their own section of that database (`DB_SCHEMA=women`), so
men never see or reach it. It puts itself on the server list as "Gulf Sisters 1" (code GULF-W1,
Women's server). Two things are needed:
1. At your domain's DNS, add an **A record** named `sisters` with the same IP address as the main
   one. Caddy then gets its HTTPS certificate by itself: `https://sisters.<your domain>`.
2. In `.env`, set `SERVER_SECRET` to a long random text (for example `openssl rand -hex 32`).
`DATABASE_URL` must be Supabase's **Session pooler** (port 5432) or the direct connection, not the
Transaction pooler (port 6543), because each world picks its own section when it connects. On the
Admin Board, the **World** switch at the top changes between the men's and the women's world; who is
an admin and the server list are kept by the main board.

To stop a full server taking new players, mark it "Closed to new players"
(it also closes by itself when "Accounts at most" is reached).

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

Settings only for this server: `API_WORKERS` (a number, or `auto`) splits the work over the CPU
cores, with the live world listening on `LIVE_PORT` (the port after `PORT` unless set), where the
web server in front must send `/live` (deploy/Caddyfile does); leave it unset to run everything
in one process on one port, as on a test computer. `LIVE_OFF=1` turns the live world off; `TRUST_PROXY=1` (set by
docker-compose) reads players' addresses from Caddy; `LIVE_MAX_PER_IP` (default 8) is how many
connections one address may open; `LIVE_ORIGINS` lists other web addresses allowed to connect.
