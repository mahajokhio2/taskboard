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

```
Browser ──HTTPS──> Cloudflare Access ──tunnel──> cloudflared ──> web (Nginx + React) ──/api──> api (Express) ──> db (PostgreSQL)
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
| Google Cloud free e2-micro VM + Cloudflare Tunnel | Free-tier server that runs the same Compose file (tuned for 1 GB); no open web ports |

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

## Configuration

All settings are environment variables; see [`.env.example`](.env.example). Secrets never go in the code or the repo.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database credentials |
| `JWT_SECRET` | Signs login tokens. Required in production (`openssl rand -hex 32`) |
| `COOKIE_SECURE` | `true` behind HTTPS so the login cookie is only sent encrypted |
| `ALLOW_REGISTRATION` | `false` turns off public sign-up |
| `SEED_DEMO_DATA` | Create the demo account and board on first start |
| `CLOUDFLARE_TUNNEL_TOKEN` | Production only: connects the server to Cloudflare |

## Deployment and secure access

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): free Google Cloud server, fitting in 1 GB, GitHub Actions pipeline, rollbacks
- [docs/SECURE-ACCESS.md](docs/SECURE-ACCESS.md): Cloudflare Tunnel, Cloudflare Access login, proving unauthorised users are blocked

## Security

- Passwords hashed with bcrypt; never returned by the API
- Login token in an httpOnly, SameSite=Lax cookie (Secure in production), 7-day expiry
- Sign-in and sign-up rate-limited per IP
- Every request validated with Zod; JSON bodies capped at 100 KB
- Every board, list and card route checks membership
- Helmet security headers; generic 500 errors (details stay in logs)
- API container runs as a non-root user
- In production, no public ports: only Cloudflare reaches the app, behind Cloudflare Access
