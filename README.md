# Forward Deployed Engineer (FDE) Program — Coursework & Projects

**Student:** Shakir Aziz  
**Program:** Edversity Forward Deployed Engineer Training Program (2026)

This repository tracks my weekly assignments, exercises, and backend engineering builds as I transition from full-stack web development (Next.js, React, TypeScript, Node.js) into AI Engineering.

## Repository Structure & Progress

| Week       | Module                      | Key Technologies                                          | Projects & Deliverables                                                                                                                                                                                                  | Status      |
| :--------- | :-------------------------- | :-------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------- |
| **Week 1** | Python & Developer Toolkit  | Python, JSON, Git, GitHub                                 | **Café Expense Report:** CLI script parsing `expenses.json`, computing dynamic category totals, flagging high expenses, and generating `summary.json`.                                                                   | Completed   |
| **Week 2** | Python for Real Work        | `uv`, `ruff`, `mypy`, Pydantic, Enums, `pytest`           | Type-safe Python modules, runtime schema validation models, and automated unit testing suites.                                                                                                                           | Completed   |
| **Week 3** | The Web, APIs & Databases   | FastAPI, Pydantic, `TestClient`, Bruno, Docker            | **Noor Foods Products API:** In-memory REST CRUD API with query filtering, `409` stock conflict protection, 15 `pytest` tests, and a Bruno collection. Also loaded the Northwind sample database into PostgreSQL (Docker). | Completed   |
| **Week 4** | APIs & Relational Databases | PostgreSQL, SQL, SQLModel, Alembic, Docker Compose, CORS  | **Noor Foods Database & Backend:** FastAPI + PostgreSQL API with routers for categories, products (CRUD, search, pagination) and orders; 5 Alembic migrations; static product images; and a vanilla JS UI connected to the API. | In Progress |

```text
fde-course/
├── week-01/                  # Café expense report (expenses.py)
├── week-02/learn-python/     # Python fundamentals: enums, sets, mutability
├── week-03/
│   ├── learn-https/          # HTTP requests practice (weather.py)
│   ├── products_api/         # Noor Foods Products API (in-memory) + tests
│   ├── orders-api/           # FastAPI starter project
│   └── northwind/            # northwind.sql sample database
└── week-04/
    ├── noor-foods-db/        # Docker Compose setup for the Noor Foods PostgreSQL database
    ├── project/              # Noor Foods API: FastAPI + SQLModel + Alembic
    └── noor-foods-ui/        # HTML/CSS/JS frontend that calls the API
```

## Tech Stack & Local Environment

- **Language & Runtime:** Python 3.14, managed with `uv`
- **API & Validation:** FastAPI, Pydantic, `pydantic-settings`, SQLModel
- **Database & Migrations:** PostgreSQL 18, Alembic, `psycopg`
- **Containers & Tools:** Docker Desktop, Docker Compose, DBeaver
- **Testing & Quality:** `pytest`, `ruff`, `mypy`, Bruno

## Running Projects Locally

### Week 3 — Products API (in-memory, no database needed)

```bash
cd week-03/products_api
uv sync
uv run fastapi dev        # API at http://127.0.0.1:8000/docs
uv run pytest             # run the test suite
```

### Week 4 — Noor Foods API (FastAPI + PostgreSQL)

1. **Start the database** (Docker Desktop must be running):

   ```bash
   cd week-04/noor-foods-db
   docker compose up -d --wait
   ```

   PostgreSQL runs on port **5433** (not 5432), so it doesn't clash with a local PostgreSQL install.

   | Setting  | Value        |
   | -------- | ------------ |
   | Host     | `localhost`  |
   | Port     | `5433`       |
   | Database | `noor_foods` |
   | User     | `postgres`   |
   | Password | `postgres`   |

2. **Configure and run the API:**

   ```bash
   cd week-04/project
   uv sync
   ```

   Create a `.env` file in `week-04/project`:

   ```env
   DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5433/noor_foods
   ```

   ```bash
   uv run alembic upgrade head   # apply database migrations
   uv run fastapi dev            # API at http://127.0.0.1:8000/docs
   ```

3. **Open the UI:** serve `week-04/noor-foods-ui/index.html` with VS Code Live Server (`http://127.0.0.1:5500`). The API allows this origin through CORS.

**Main endpoints:** `GET /categories`, `GET /categories/{id}`, `GET|POST /products`, `GET|PATCH|DELETE /products/{id}`, `GET /orders`, `GET /orders/{id}`.

## Troubleshooting (Windows)

| Problem | Cause | Fix |
| :------ | :---- | :-- |
| DBeaver: `password authentication failed` | A local PostgreSQL Windows service already uses port 5432 | Map Docker to another port (`-p 5433:5432`) and connect to `5433` |
| `docker exec ... < file.sql` fails in PowerShell | PowerShell doesn't support `<` input redirection | `docker cp file.sql <container>:/tmp/file.sql`, then `docker exec <container> psql -U postgres -d <db> -f /tmp/file.sql` |
| `uv add` fails: `Expected a Python module at: src\project\__init__.py` | Project name doesn't match the package folder under `src/` | Add `[tool.uv.build-backend]` with `module-name = "noor_foods_api"` to `pyproject.toml` |
| Package build fails on Python 3.15 (`Microsoft Visual C++ 14.0 is required`) | No prebuilt wheels for the pre-release Python yet | `uv python pin 3.14` |
