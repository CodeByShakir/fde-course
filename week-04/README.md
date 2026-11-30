# Week 04 — Noor Foods Full-Stack App

Full-stack online grocery catalog and order dispatch application for **Noor Foods** (Pakistan), built with PostgreSQL, FastAPI + SQLModel + Alembic, and a Tailwind CSS + vanilla JavaScript frontend.

## Project Structure

| Folder | Description |
| --- | --- |
| `noor-foods-db/` | PostgreSQL 18 Docker Compose database seeded with 11 categories, 60 products, 20,000 customers, and 200,000 orders. See [noor-foods-db/README.md](./noor-foods-db/README.md). |
| `project/` | FastAPI + SQLModel backend API, Alembic migrations (including product `image_url` / `image_alt`), and static category images served at `/static`. See [project/README.md](./project/README.md). |
| `noor-foods-ui/` | Frontend Pantry Ledger & Order Dispatch UI built with HTML, CSS, Tailwind CSS, and vanilla JavaScript. See [noor-foods-ui/README.md](./noor-foods-ui/README.md). |
| `COMMANDS.md` | Copy-paste command cheat sheet for `uv`, Docker, Alembic, FastAPI, Ruff, Mypy, Frontend, and Git. See [COMMANDS.md](./COMMANDS.md). |

## Quickstart

### 1. Start the PostgreSQL database
```powershell
cd noor-foods-db
docker compose up -d --wait
```

### 2. Apply migrations and start the FastAPI backend
```powershell
cd ..\project
uv run alembic upgrade head
uv run uvicorn noor_foods_api.main:app --reload
```
The API will run at `http://127.0.0.1:8000` (interactive docs at `http://127.0.0.1:8000/docs`).

### 3. Open the frontend UI
Open `noor-foods-ui/index.html` with **VS Code Live Server** (`http://127.0.0.1:5500`, which is pre-configured in `cors_origins`).
