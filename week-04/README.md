# Week 04 — Noor Foods Full-Stack Grocery Operations App

Complete full-stack online grocery catalog and order dispatch application for **Noor Foods** (Pakistan), built with **PostgreSQL 18**, **FastAPI + SQLModel + Alembic**, and a **multi-page Tailwind CSS + vanilla JavaScript** frontend supporting full **CRUD** across Categories, Products, and Orders.

---

## Key Features

- **Full Category (Aisle) CRUD:** Browse photographic grocery aisles with live product counts, create new aisles (`POST`), rename aisles (`PATCH`), and delete empty aisles (`DELETE`).
- **Full Product Catalog CRUD:** Search, filter by aisle or stock status, switch between **Grid** and **List** views, paginate, create products with live Aisle & Supplier dropdowns (`POST`), edit pricing/stock/attributes/discontinued status (`PATCH`), and delete unused products (`DELETE`).
- **Full Order Dispatch CRUD:** Filter 200,000+ customer orders by status, city, or customer ID, place multi-item orders with live subtotal & `Rs. 2,500` free-delivery calculation (`POST`), inspect itemized paper-style **Dispatch Slips**, update order status/delivery fees (`PATCH` with automatic `delivered_at` sync), and delete orders (`DELETE` with cascade cleanup).
- **Backend Static Image Hosting:** Standardized **800×600 (4:3)** editorial category photographs served from FastAPI's `/static` mount and linked via Alembic schema + data migrations (`image_url`, `image_alt`).

---

## Project Structure

| Path | Description |
| --- | --- |
| [`noor-foods-db/`](./noor-foods-db/README.md) | PostgreSQL 18 Docker Compose database (`localhost:5433`) seeded with 11 categories, 14 suppliers, 60 products, 20,000 customers, and 200,000 orders. |
| [`project/`](./project/README.md) | FastAPI + SQLModel REST API, Alembic migrations, CRUD business logic, and static category images (`/static/images/categories/`). |
| [`noor-foods-ui/`](./noor-foods-ui/README.md) | Multi-page Pantry Ledger & Dispatch frontend (`index.html`, `aisles.html`, `catalog.html`, `dispatch.html`) + [`ARCHITECTURE.md`](./noor-foods-ui/ARCHITECTURE.md). |
| [`COMMANDS.md`](./COMMANDS.md) | Step-by-step copy-paste command cheat sheet for `uv`, Docker, Alembic, FastAPI, Ruff, Mypy, Frontend, and Git. |
| [`.antigravityrules.md`](./.antigravityrules.md) | Code readability, inline `"why"` commenting, and mentorship conventions used across the codebase. |

---

## Quickstart (3 Steps)

### 1. Start the PostgreSQL database
```powershell
cd noor-foods-db
docker compose up -d --wait
```

### 2. Install dependencies, run migrations, and start FastAPI
```powershell
cd ..\project
uv sync
uv run alembic upgrade head
uv run fastapi dev
```
- **API Base URL:** `http://127.0.0.1:8000`
- **Interactive Swagger Docs:** `http://127.0.0.1:8000/docs`

### 3. Open the Frontend UI
Open `noor-foods-ui/index.html` (or `aisles.html`, `catalog.html`, `dispatch.html`) with **VS Code Live Server** at `http://127.0.0.1:5500` (pre-configured in `cors_origins`).
