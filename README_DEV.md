# ChatterMate — Local Dev Setup (Windows)

This repo is the open-source core of ChatterMate (Vue 3 frontend + FastAPI
backend + Postgres/pgvector + Redis + async workers). These notes are for
getting a **self-hosted dev instance running on this Windows machine**, not
for the hosted service (for that, just sign up at app.chattermate.chat).

Three paths are documented below:
- **Docker (recommended)** — one command brings up everything.
- **Hybrid** — run Postgres/Redis in Docker but backend/frontend natively,
  useful for debugging/breakpoints in the Python or Node process.
- **Fully native (no Docker at all)** — Postgres+pgvector and Redis
  installed directly on Windows. More setup work, but useful if Docker
  Desktop isn't available/allowed on this machine.

---

## 0. Prerequisites

| Tool | Why | Check |
|---|---|---|
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (with WSL2 backend) | runs Postgres+pgvector, Redis, and optionally everything else — **Options A/B only, not needed for Option C** | `docker --version` |
| [Git](https://git-scm.com/) | clone + submodules | `git --version` |
| Node.js 18+ (20 LTS recommended) | frontend build (Vite 5, vue-tsc) | `node --version` |
| **Python 3.12 exactly** (not 3.11, not 3.13+) | backend (Options B/C) | `py -0p` to list installed versions, `py -3.12 --version` to confirm |
| PowerShell | this repo's Bash tool targets Git Bash; native commands below are PowerShell-friendly | — |
| *Option C only:* [PostgreSQL 16](https://www.postgresql.org/download/windows/) + a C++ build toolchain | native DB, with pgvector built from source | `psql --version` |
| *Option C only:* [Memurai](https://www.memurai.com/) (or Redis via WSL) | Redis-compatible server on native Windows | `redis-cli ping` |

The repo also declares `backend/app/enterprise` and
`frontend/src/modules/enterprise` as git submodules pointing at private
`chattermate/enterprise_backend` / `enterprise_frontend` repos. **You almost
certainly do not have access to these** — the open-source core works fine
without them. Do not run `git submodule update --init`; if you already did
and it failed, that's expected and harmless — the empty submodule
directories are ignored by the app.

---

## 1. Clone

```powershell
git clone https://github.com/chattermate/chattermate.git
cd chattermate.chat
```

(Skip `git submodule update --init` — see above.)

---

## 2. Option A — Full Docker stack (fastest)

This runs frontend, backend, Postgres+pgvector, Redis, and all three
background workers (`knowledge_processor`, `ticket_investigator`,
`crm_sync`) as containers, with source directories bind-mounted for hot
reload (see `docker-compose.yml`).

### 2.1 Create env files

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend\.env` and set at minimum (dev-safe values, not for
production):

```
JWT_SECRET_KEY=<openssl rand -hex 32, or any 64-hex-char string>
CONVERSATION_SECRET_KEY=<another 64-hex-char string>
ENCRYPTION_KEY=<python -c "import base64;from cryptography.fernet import Fernet;print(base64.b64encode(Fernet.generate_key()).decode())">
```

With `ENVIRONMENT=development` (the default in `.env.example`) the app will
actually boot even if these are left as placeholders — it generates a
throwaway encryption key each run — but tokens/encrypted data won't survive
a restart, so it's worth setting them once. Everything else in
`backend/.env.example` (Firebase, Jira, Shopify, Slack, Meta, HubSpot,
Pipedrive, SSO...) is optional and only needed if you're exercising that
specific integration.

`backend/.env`'s `DATABASE_URL` already points at the Docker Compose `db`
service hostname — leave it as-is for the Docker path.

No changes needed to `frontend\.env` for a basic local run; Firebase keys
are only required for web push notifications.

### 2.2 Firebase config (optional, only for push notifications)

If you want web push to work, generate a Firebase service-account JSON and
save it to `backend\app\config\firebase-config.json`. Otherwise this can be
skipped — the app runs without it, push notifications just won't fire.

### 2.3 Build and start

```powershell
docker compose up --build
```

First build pulls/builds the Postgres image with pgvector compiled in
(`Dockerfile.postgres`), which takes a few minutes. Subsequent runs are
fast. To run detached: `docker compose up -d`.

Services and ports:
- Frontend (dashboard): http://localhost:3000
- Backend API: http://localhost:8000 (health check: `/health`)
- Postgres: localhost:5432 (`postgres`/`postgres`, db `chattermate`)
- Redis: localhost:6379

```powershell
docker compose logs -f backend              # API logs
docker compose logs -f knowledge_processor  # knowledge + FAQ job worker
docker compose logs -f ticket_investigator  # AI ticket investigation worker
docker compose down                         # stop everything
```

### 2.4 First run

Open http://localhost:3000, sign up for an organization (first user becomes
the org admin), and proceed from the dashboard. Alembic migrations run
automatically as part of the backend container's startup.

---

## 3. Option B — Hybrid (native backend/frontend, Dockerized DB only)

Useful when you want to attach a debugger to the Python process or iterate
on the frontend without rebuilding a container.

### 3.1 Start just Postgres + Redis

```powershell
docker compose up -d db redis
```

### 3.2 Backend

```powershell
cd backend
py -3.12 -m venv venv
venv\Scripts\activate
pip install -r requirements.txt

Copy-Item .env.example .env
```

Edit `backend\.env`:
- Change `DATABASE_URL` host from `db` to `localhost`:
  `postgresql+psycopg://postgres:postgres@localhost:5432/chattermate`
- Set `JWT_SECRET_KEY` / `CONVERSATION_SECRET_KEY` / `ENCRYPTION_KEY` as in §2.1.
- `REDIS_URL` can stay `redis://localhost:6379/0`.

Run migrations and start the API:

```powershell
alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

In separate terminals (same venv activated), start the workers you need:

```powershell
# Knowledge ingestion + FAQ generation — needed for any knowledge base / help center work
python -m app.workers.run_knowledge_processor

# AI ticket investigation + ticket lifecycle/SLA sweeps
python -m app.workers.ticket_investigator

# CRM lead push to HubSpot/Pipedrive — only needed if testing that integration
python -m app.workers.crm_sync
```

Without the knowledge worker running, any knowledge-base/FAQ job the UI
enqueues sits at "pending" forever with a progress bar that never advances
— this is the single most common "it's stuck" issue when running manually.

### 3.3 Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

`frontend\.env`'s defaults (`VITE_API_URL=http://localhost:8000/api/v1`,
`VITE_WS_URL=ws://localhost:8000`) already match a backend running per §3.2.
Vite serves the dashboard at http://localhost:5173 in this path (Docker's
`npm run dev` happens to be proxied to port 3000 inside the container — the
native `vite` dev server defaults to 5173).

Widget / web-client bundles (only needed when testing the embeddable chat
widget outside the dashboard):

```powershell
npm run build:widget
npm run build:webclient
```

---

## 4. Option C — Fully native (no Docker at all)

Everything running directly on Windows: Postgres+pgvector, Redis-compatible
server, backend, and frontend. More upfront setup than Options A/B, mainly
because pgvector has no official Windows installer and has to be built from
source.

### 4.1 Install PostgreSQL 16

Install from the [EDB Windows installer](https://www.postgresql.org/download/windows/)
(pick version 16, matching `Dockerfile.postgres`). During setup, note the
`postgres` superuser password and the install path (typically
`C:\Program Files\PostgreSQL\16`) — you'll need both below. Make sure
`C:\Program Files\PostgreSQL\16\bin` is on `PATH` (the installer usually does
this) so `psql` and `pg_config` work from PowerShell.

### 4.2 Build and install pgvector for Windows

pgvector ships no Windows binary — it's built with the same MSVC toolchain
Postgres itself was built with. You need **Visual Studio Build Tools**
("Desktop development with C++" workload) installed, then, from the
**"x64 Native Tools Command Prompt for VS"** (not plain PowerShell —
`nmake` needs its environment):

```bat
git clone --branch v0.5.1 https://github.com/pgvector/pgvector.git
cd pgvector
set "PGROOT=C:\Program Files\PostgreSQL\16"
nmake /F Makefile.win
nmake /F Makefile.win install
```

Pin the `v0.5.1` tag to match the version `Dockerfile.postgres` builds, so
behavior matches the Docker paths. Full upstream instructions (and
troubleshooting for toolchain mismatches) are at
[github.com/pgvector/pgvector#windows](https://github.com/pgvector/pgvector#windows).

### 4.3 Create the database and enable the extension

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql" -U postgres -c "CREATE DATABASE chattermate;"
& "C:\Program Files\PostgreSQL\16\bin\psql" -U postgres -d chattermate -f backend\scripts\init-vector.sql
```

(`psql` prompts for the postgres password you set in §4.1.) This runs the
same `init-vector.sql` that `Dockerfile.postgres` bakes into the container
image — it enables the `vector` extension, creates the `ai` schema, and sets
up the similarity-search helper function the app relies on.

### 4.4 Redis — or skip it

Redis itself doesn't officially support Windows. Pick one:

- **Memurai** ([memurai.com](https://www.memurai.com/)) — a Redis-protocol-
  compatible server that installs and runs as a native Windows service.
  Nothing else to configure; it listens on `localhost:6379` like Redis
  would.
- **Redis via WSL** — `wsl --install`, then inside the WSL distro:
  `sudo apt install redis-server && redis-server --daemonize yes`. It's
  reachable from Windows at `localhost:6379` as long as the WSL distro is
  running.
- **Skip Redis entirely** — set `REDIS_ENABLED=false` in `backend\.env`.
  Per `backend/.env.example`, Redis is "optional, for rate limiting and
  multi-server socket deployment" — a single local dev instance works
  without it, you just lose rate limiting and the `ticket_investigator`
  worker falls back to the frontend polling for ticket updates instead of
  pushing them live over the socket.

### 4.5 Backend and frontend

Same as Option B (§3.2–3.3), with one difference: point `DATABASE_URL` at
the database you created in §4.3, using the `postgres` password from §4.1:

```
DATABASE_URL=postgresql+psycopg://postgres:<your-password>@localhost:5432/chattermate
```

If you chose to skip Redis in §4.4, also set `REDIS_ENABLED=false` (leave
`REDIS_URL` as-is, it's ignored when disabled). Otherwise leave
`REDIS_URL=redis://localhost:6379/0` — it works unchanged against Memurai or
WSL Redis.

Then run `alembic upgrade head`, start `uvicorn`, the workers, and the
frontend exactly as in §3.2–3.3.

---

## 5. Tests

**Backend** (venv activated, from `backend/`):
```powershell
pytest tests/
```

**Frontend** (from `frontend/`):
```powershell
npm run test:unit
```

**End-to-end** (Playwright, drives real dashboard + widget + backend against
a throwaway Postgres and a fake LLM, all on `127.0.0.1`). Needs a local
Postgres with pgvector and [Mailpit](https://mailpit.axllent.org) running:
```powershell
cd e2e
npm ci
npx playwright install chromium
npm test
```
See `e2e\AUTHORING.md` and `e2e\FEATURES.md`.

---

## 6. Gotchas specific to this machine/OS

- **Docker Desktop must use the WSL2 backend** (not Hyper-V) for best
  volume-mount performance with the bind-mounted `backend/app` and
  `frontend` directories.
- **venv activation** on PowerShell is `venv\Scripts\Activate.ps1`
  (`venv\Scripts\activate` also works from `cmd.exe`); if PowerShell blocks
  script execution, run once: `Set-ExecutionPolicy -Scope Process
  RemoteSigned`.
- **pgvector build**: `Dockerfile.postgres` compiles pgvector from source on
  container build — no native Windows Postgres/pgvector install is needed
  for Options A/B since the DB only runs inside Docker. For Option C, the
  build must use the **x64 Native Tools Command Prompt for VS**, not plain
  PowerShell — `nmake` fails outside that environment with missing-compiler
  errors.
- **pgvector/Postgres version mismatch** (Option C): if `CREATE EXTENSION
  vector` fails with something like "incompatible library", the pgvector
  build was linked against a different Postgres install than the one
  running — re-run `nmake install` with `PGROOT` pointed at the actual
  install path from §4.1.
- **Redis absence on native Windows** (Option C): there's no official
  Windows Redis build; use Memurai, WSL, or `REDIS_ENABLED=false` — see §4.4.
- **Python version must be exactly 3.12** (Options B/C): `python` on `PATH`
  may silently point at a different interpreter (3.11, 3.13, 3.14...) than
  the one this project needs — always create the venv with `py -3.12 -m venv
  venv`, never bare `python -m venv venv`, and check with `py -0p` if
  unsure what's installed. Two failure modes if the version is wrong:
  - **< 3.12** (e.g. 3.11): `pip install -r requirements.txt` succeeds, but
    importing the app crashes with `pydantic.errors.PydanticUserError:
    Please use typing_extensions.TypedDict instead of typing.TypedDict on
    Python < 3.12` (hit while running `alembic upgrade head` or starting
    uvicorn) — pydantic 2's schema generation for `TypedDict` needs 3.12's
    runtime support.
  - **≥ 3.13**: `pip install -r requirements.txt` fails outright —
    `rapidocr-onnxruntime==1.4.4` (pinned, used for PDF/image OCR in
    knowledge ingestion) has no wheel for Python 3.13+ and caps its
    `Requires-Python` below it.
  If 3.12 isn't installed, get it from
  [python.org/downloads/release](https://www.python.org/downloads/) (or
  `winget install --id Python.Python.3.12 -e`), then recreate the venv.
- **`AttributeError: module 'os' has no attribute 'register_at_fork'`**
  (Options B/C, running the backend natively): `backend/app/database.py`
  called `os.register_at_fork(...)` unconditionally to reset the connection
  pool after a `gunicorn --preload` fork — a POSIX-only mechanism Windows
  doesn't have. Fixed in this checkout by guarding the call with
  `hasattr(os, "register_at_fork")`; harmless on Windows since there's no
  fork to guard against there. If you pull a fresh copy of
  `backend/app/database.py` and hit this again, re-apply the same guard.
- **Line endings**: this repo doesn't ship a `.gitattributes` enforcing LF;
  if you see `backend/scripts/start.sh` failing with `\r` errors inside a
  container, it's a CRLF checkout issue — configure Git with
  `git config core.autocrlf input` before cloning, or re-clone after
  setting it.
- **Enterprise submodules**: leave `backend/app/enterprise` and
  `frontend/src/modules/enterprise` uninitialized (see §0) unless you have
  been granted access to those private repos.

---

## 7. Where things live

| Thing | Path |
|---|---|
| Backend app | `backend/app/` |
| Alembic migrations | `backend/alembic/` |
| Backend env template | `backend/.env.example` |
| Frontend app | `frontend/src/` |
| Frontend env template | `frontend/.env.example` |
| Channel adapters (add a new messaging channel) | `backend/app/channels/` |
| CRM adapters | `backend/app/crm/` |
| Background workers | `backend/app/workers/` |
| Docker dev stack | `docker-compose.yml` |
| Docker prod stack | `docker-compose.prod.yml` |
| E2E tests | `e2e/` |

For feature-level docs (integrations, AI ticketing guardrails, SSO, etc.)
see the main [README.md](README.md) and https://docs.chattermate.chat.
