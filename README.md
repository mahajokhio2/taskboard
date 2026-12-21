# Taskboard

A Trello-style task board: boards, lists and cards with drag and drop, comments, labels, due dates, checklists, assignees, activity history, search and filters, and user accounts. Works on desktop, tablet and phone.

Built as a full-stack TypeScript app with a separate React front end and Express API, PostgreSQL, Docker, a GitHub Actions CI/CD pipeline, and Cloudflare Tunnel for secure access.

## Quick start (Docker)

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with the Compose plugin).

```bash
git clone https://github.com/mahajokhio2/taskboard.git
cd taskboard
cp .env.example .env        # optional: the defaults work for local use
docker compose up --build
```

Open **http://localhost:8080** and sign in with the demo account:

- Email: `demo@taskboard.dev`
- Password: `demo1234`

Local demo only. The live site uses different credentials.

The demo board is created on first start. Your data is kept in a Docker volume, so it survives restarts.

| Command | What it does |
| --- | --- |
| `docker compose up --build` | Build and start web, API and database |
| `docker compose up -d` | Start in the background |
| `docker compose logs -f api` | Follow the API logs |
| `docker compose down` | Stop (keeps your data) |
| `docker compose down -v` | Stop and delete all data |

## Features

| Area | What you can do |
| --- | --- |
| Boards | Create, rename, archive, restore and delete; invite members by email |
| Lists | Create, rename, drag to reorder, delete |
| Cards | Create, edit, drag within and between lists, delete |
| Card details | Description, comments, labels, due date, checklists, assignees |
| History | Activity log per board and per card (moves, comments, edits) |
| Search | Filter by text, label, assignee or due date (overdue, next 7 days, none) |
| Accounts | Sign up, sign in, edit profile, change password, delete account |

## Architecture

Deploys flow from GitHub to the server; visitors reach it only through Cloudflare's tunnel (the server has no inbound web ports).

```mermaid
flowchart LR
  dev["👩‍💻 Developer"] -->|"git push / merge PR"| gh

  subgraph gh["GitHub"]
    direction TB
    repo["Repository<br/>(main branch)"] --> test["Actions: test<br/>type-check · API tests on Postgres · web build"]
    test -->|"pass"| build["Actions: build<br/>amd64 Docker images"]
    build -->|"push :commit-sha"| ghcr[("GitHub Container<br/>Registry")]
  end

  build -->|"SSH (port 22): run deploy.sh"| vm

  subgraph vm["Oracle Cloud VM · Docker Compose · no inbound web ports"]
    direction TB
    cf["cloudflared<br/>outbound tunnel"] --> web["web<br/>Nginx + React"]
    web -->|"/api"| api["api<br/>Express + Prisma<br/>login check (JWT cookie)"]
    api --> db[("db<br/>PostgreSQL<br/>+ data volume")]
  end

  ghcr -.->|"docker pull"| vm

  user["🌐 User's browser"] -->|"HTTPS"| edge["Cloudflare<br/>*.trycloudflare.com"]
  edge <-->|"tunnel"| cf
```

| Folder | What it is |
| --- | --- |
| `web/` | React + Vite front end (TypeScript). Built to static files and served by Nginx, which also forwards `/api` to the API. |
| `api/` | Express 5 REST API (TypeScript), Prisma ORM, Zod validation, JWT auth in an httpOnly cookie. |
| `api/prisma/` | Database schema, migrations and demo seed data. |
| `infra/` | Server deploy script. |
| `docs/` | Deployment and secure access guides. |
| `.github/workflows/` | CI/CD pipeline. |

### Tech choices

| Choice | Why |
| --- | --- |
| TypeScript everywhere | One language for front and back end; types catch mistakes before runtime |
| React + Vite | Most widely used UI library; fast dev server, small static build |
| dnd-kit | Accessible drag and drop that works with touch and keyboard |
| Express | Minimal, well known, easy to show clear REST routes |
| PostgreSQL + Prisma | Relational data (board → list → card) with enforced links and cascading deletes; type-safe queries and versioned migrations |
| Zod | One schema validates each request and gives TypeScript its type |
| Docker Compose | One command runs the same three services anywhere |
| GitHub Actions | CI/CD lives in the repo, free at this size |
| Oracle Cloud VM (AMD, on trial credit) + Cloudflare Tunnel | Runs the same Compose file; no open web ports; can move to Oracle's Always Free Arm VM later |

The full reasoning, trade-offs and alternatives are in the design guide.

## API

All routes are under `/api` and return JSON. Everything except sign-up, sign-in and health needs a signed-in user, and every board route checks the user owns or is a member of that board.

| Resource | Endpoints |
| --- | --- |
| Auth & account | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET/PATCH/DELETE /auth/me` |
| Boards | `GET/POST /boards`, `GET/PATCH/DELETE /boards/:id`, `GET /boards/:id/activity` |
| Members (users) | `GET/POST /boards/:id/members`, `DELETE /boards/:id/members/:userId` |
| Lists | `POST /boards/:id/lists`, `PATCH/DELETE /lists/:id` (PATCH `position` reorders) |
| Cards | `POST /lists/:id/cards`, `GET/PATCH/DELETE /cards/:id`, `POST /cards/:id/move` |
| Search | `GET /boards/:id/cards?q=&labelId=&assigneeId=&due=overdue\|week\|none` |
| Labels | `GET/POST /boards/:id/labels`, `PATCH/DELETE /labels/:id`, `PUT/DELETE /cards/:id/labels/:labelId` |
| Assignees | `PUT/DELETE /cards/:id/assignees/:userId` |
| Due dates | `PATCH /cards/:id` with `{ "dueDate": "2027-01-15" }` or `null` |
| Comments | `GET/POST /cards/:id/comments`, `PATCH/DELETE /comments/:id` |
| Checklists | `POST /cards/:id/checklists`, `PATCH/DELETE /checklists/:id`, `POST /checklists/:id/items`, `PATCH/DELETE /checklist-items/:id` |
| Health | `GET /health` |

Errors look like `{ "error": "Validation failed", "details": { "title": ["Required"] } }` with a matching status code (400, 401, 403, 404, 409, 429).

## Developing without Docker

Needs Node.js 22 and a PostgreSQL database.

```bash
# API (http://localhost:4000)
cd api
npm install
export DATABASE_URL=postgresql://taskboard:taskboard@localhost:5432/taskboard
npx prisma migrate dev     # create the tables
npm run db:seed            # demo data
npm run dev

# Web (http://localhost:5173), in another terminal
cd web
npm install
npm run dev                # forwards /api to localhost:4000
```

## Tests

```bash
# API: integration tests against a real database (it is wiped, so use a separate one)
cd api
export TEST_DATABASE_URL=postgresql://taskboard:taskboard@localhost:5432/taskboard_test
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy
npm test

# Web: unit tests for search/filter and drag-and-drop logic
cd web
npm test
```

API tests cover sign-up and sign-in, account changes, board access rules (a stranger gets 403), list and card CRUD, moving cards between lists, comments, labels, checklists, assignees, search and validation errors. CI runs all of them on every push.

## Inspecting the database

Open a SQL prompt inside the database container (no extra tools needed):

```bash
# Local
docker compose exec db psql -U taskboard -d taskboard

# On the server
cd ~/taskboard
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec db psql -U taskboard -d taskboard
```

Prisma creates tables named after the models, with capital letters, so quote them:

```sql
\dt                                                   -- list the tables
SELECT id, email, name FROM "User";                   -- accounts (password hashes are never worth selecting)
SELECT b.title, COUNT(c.id) AS cards
  FROM "Board" b LEFT JOIN "List" l ON l."boardId" = b.id LEFT JOIN "Card" c ON c."listId" = l.id
  GROUP BY b.title;                                   -- cards per board
SELECT "createdAt", type, message FROM "Activity" ORDER BY "createdAt" DESC LIMIT 10;   -- recent activity
```

Type `\q` to quit. **Production is read-only by convention:** look, but change data through the app or `set-user.js`, never by hand-written `UPDATE`/`DELETE`. Take a backup first if you ever must (`pg_dump`, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

**Prisma Studio** (a browser view of the tables, local only). The local stack publishes Postgres on `127.0.0.1:5433`, reachable only from your own computer. Set `DB_PORT` in `.env` to use another port, and restart with `docker compose up -d` after pulling this change. If you made your own `docker-compose.override.yml` to publish the database, you can delete it. Needs Node.js 22+:

```bash
cd api
npm install
DATABASE_URL=postgresql://taskboard:taskboard@localhost:5433/taskboard npx prisma studio
```

On newer npm versions that block install scripts by default, Prisma's engines may not be set up. If Studio complains, run `npm install-scripts approve prisma @prisma/client @prisma/engines` and then `npm rebuild`. The server has no database port at all, so Studio is not used in production.

## Configuration

All settings are environment variables; see [`.env.example`](.env.example). Secrets never go in the code or the repo.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database credentials |
| `JWT_SECRET` | Signs login tokens. Required in production (`openssl rand -hex 32`) |
| `COOKIE_SECURE` | `true` behind HTTPS so the login cookie is only sent encrypted |
| `ALLOW_REGISTRATION` | `false` turns off public sign-up |
| `SEED_DEMO_DATA` | Create the demo account and board on first start |
| `SHOW_DEMO_LOGIN` | Show the demo email and password on the sign-in page (off in production) |
| `TRUST_PROXY_HOPS` | Proxies in front of the API, for real client IPs in rate limiting (1 locally, 2 behind the tunnel) |
| `CLOUDFLARED_COMMAND`, `CLOUDFLARE_TUNNEL_TOKEN` | Production only: switch from the quick tunnel to a named tunnel |

## Deployment (Level 2)

**Infrastructure:** one Oracle Cloud Linux VM (AMD `VM.Standard.E5.Flex`, 1 OCPU, 8 GB, Ubuntu 24.04) runs the same Docker Compose stack as local development. It's paid from Oracle's free-trial credit for now, because Oracle's Always Free Arm VMs had no capacity in the Australian region. The long-term, zero-cost home is that Always Free Arm VM: only the image architecture changes (add `linux/arm64` to the pipeline). Images are stored in GitHub Container Registry.

**Pipeline** ([`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml)):

```
push / pull request → test job: type-check, API tests on a real Postgres, web tests, web build
push to main        → build-and-deploy job: build amd64 images → push to ghcr.io tagged with the commit
                      → SSH to the VM → infra/deploy.sh pulls them, restarts, waits for /api/health
```

**Key steps** (full walkthrough in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)):

1. Create the VM (Ubuntu, AMD shape, SSH key) and install Docker: `curl -fsSL https://get.docker.com | sudo sh`.
2. Create `~/taskboard/.env` on the VM with the production secrets (database password, `JWT_SECRET`, image names). It never goes in Git.
3. Make a deploy-only SSH key, add its public half to the VM's `authorized_keys`.
4. In GitHub, add the `production` environment secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, and the repository variable `DEPLOY_ENABLED=true`.
5. Push to `main` (or Actions → CI/CD → Run workflow). Every later push deploys automatically.

**Rollback:** every image is tagged with its commit, so on the VM: `bash deploy.sh ghcr.io/<owner>/taskboard-api:<sha> ghcr.io/<owner>/taskboard-web:<sha>`.

## Secure access (Level 3)

The VM has no public web port: the app listens only on the server's own `127.0.0.1`. A `cloudflared` container opens an **outbound** Cloudflare Tunnel, and visitors reach the app at a free `https://<words>.trycloudflare.com` address (a Cloudflare "quick tunnel", no domain needed). Authentication is the app's own sign-in, with **public sign-up switched off** in production, so only accounts created on the server can get in.

1. Deploy as above; `cloudflared` starts with the stack.
2. Read the address: `docker compose -f docker-compose.yml -f docker-compose.prod.yml logs cloudflared | grep trycloudflare`. It changes if that container is recreated.
3. Create accounts on the server: `docker compose ... exec api node dist/src/cli/set-user.js person@example.com "Name"` (prompts for the password).

Production upgrade: a named tunnel on your own domain with **Cloudflare Access** in front, so strangers are stopped at Cloudflare before reaching the app. Two `.env` lines switch it over. Setup, access management, and how to prove that unauthorised users are refused: [docs/SECURE-ACCESS.md](docs/SECURE-ACCESS.md).

## Security

- Passwords hashed with bcrypt; never returned by the API
- Login token in an httpOnly, SameSite=Lax cookie (Secure in production), 7-day expiry
- Sign-in and sign-up rate-limited per IP
- Every request validated with Zod; JSON bodies capped at 100 KB
- Every board, list and card route checks membership
- Helmet security headers; generic 500 errors (details stay in logs)
- API container runs as a non-root user
- In production, no public web ports: only the Cloudflare tunnel reaches the app, and public sign-up is off
