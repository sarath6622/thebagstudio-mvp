# Running The Bag Studio with Docker

Docker runs the shop and its own database in containers on your machine, with nothing else to install.
It runs the **production build** (like QA), so it's the closest local copy of the real site.
For everyday coding, keep using `npm run dev` (faster, reloads as you edit). Vercel doesn't use any of this.

## What's in it
| File | What it does |
|---|---|
| `Dockerfile` | Builds two images: **tools** (Prisma migrations + seed) and **runner** (the shop as a small standalone Node server, run as the unprivileged `node` user) |
| `compose.yaml` | Starts three containers: **db** (PostgreSQL 17), **migrate** (applies `prisma/migrations`, then stops) and **app** (the shop on port 3000) |
| `.env.docker.example` | Settings for the app container; copy it to `.env.docker` (never committed) |
| `.dockerignore` | Keeps `node_modules`, `.env*`, uploads, test output etc. out of the build |
| `next.config.ts` | `DOCKER_BUILD=1` switches on `output: "standalone"` (only inside the Dockerfile) |

Data lives in two Docker volumes, `db-data` (the database) and `uploads` (product/review photos), so it survives restarts and rebuilds.

## First run
Docker Desktop must be running. If `docker` isn't found in the terminal: Docker Desktop → Settings → Advanced → install the CLI tools (or use `/Applications/Docker.app/Contents/Resources/bin/docker`).

```sh
cp .env.docker.example .env.docker
# put a long random value in AUTH_SECRET:   openssl rand -hex 32
docker compose up --build -d                       # build, then start db → migrate → app
docker compose run --rm migrate npm run db:seed    # once: 21 sample products + admin 9999999999
```
Open http://localhost:3000. Login codes are shown on screen (demo mode).

## Everyday commands
| Command | What it does |
|---|---|
| `docker compose up -d` | Start everything (in the background) |
| `docker compose up --build -d` | Rebuild after changing code, then start (migrations run automatically) |
| `docker compose logs -f app` | Watch the shop's server log (Ctrl+C to stop watching) |
| `docker compose ps` | What's running, and whether the app is healthy |
| `docker compose stop` | Stop, keep all data |
| `docker compose down` | Stop and remove the containers, keep all data |
| `docker compose down -v` | Stop and **delete the database and photos** (fresh start) |
| `docker compose exec db psql -U tbs -d thebagstudio` | Open the database (type `\q` to leave) |

## Good to know
- **Port 3000** is shared with `npm run dev`. Stop one before starting the other, or run Docker on another port: `APP_PORT=3100 docker compose up -d` → http://localhost:3100.
- **Its own database.** The Docker database is separate from `npm run db:local`; seed it once as above. The database port isn't published; use the `psql` command above to look inside.
- **Production mode on http.** Cookies are marked secure; browsers allow that on `localhost`. Use `localhost`, not your computer's IP address, or logins won't stick.
- **Daily jobs don't run by themselves** (on Vercel, `vercel.json` schedules them). To run one: set `CRON_SECRET` in `.env.docker`, restart, then `curl -H "Authorization: Bearer <secret>" http://localhost:3000/api/cron/expire-orders`.
- **Settings check at start** (`lib/env.ts`): the app refuses to start without `AUTH_SECRET`, and prints "Not ready for real customers" warnings for demo settings. That's expected locally.
- **Image sizes:** the shop image is ~570 MB; the tools image is larger (~2.4 GB, it holds every dev dependency for Prisma and the seed) and only runs for migrations and seeding.
