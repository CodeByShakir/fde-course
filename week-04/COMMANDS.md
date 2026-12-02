# Step-by-Step Command Cheat Sheet (Noor Foods Stack)

Copy-paste commands for every package and tool used in this project, with a short explanation under each command.

---

## 1. Python Project & Packages (`uv`)

### Create a new Python project (with `src/` layout)
```powershell
uv init --package my-project
```
Creates a new Python project with `pyproject.toml`, `.python-version`, and a clean `src/` folder.

### Install all backend libraries used in this project
```powershell
uv add "fastapi[standard]" sqlmodel "psycopg[binary]" pydantic-settings alembic
```
- `fastapi[standard]` — Web framework + Uvicorn server + Swagger `/docs`.
- `sqlmodel` — Lets you define database tables and API schemas using Python classes.
- `psycopg[binary]` — PostgreSQL driver so Python can talk to Postgres.
- `pydantic-settings` — Reads settings (like `database_url` and `cors_origins`) from `.env`.
- `alembic` — Tracks and applies database table changes (migrations).

### Install dependencies on a new machine (after `git clone`)
```powershell
uv sync
```
Reads `pyproject.toml` and `uv.lock` and recreates `.venv` with the exact same package versions.

### Repair `.venv` launchers after moving or renaming the project folder
```powershell
uv sync --reinstall
```
Rebuilds the `.exe` script launchers inside `.venv\Scripts\` if you move the project to a new directory path on Windows.

### Remove a package
```powershell
uv remove <package-name>
```
Uninstalls a library and removes it from `pyproject.toml`.

---

## 2. Database (`Docker Compose` + PostgreSQL)

Run these inside `noor-foods-db/`:

### Start the database
```powershell
docker compose up -d --wait
```
Starts PostgreSQL in the background (`-d`) and waits until it is ready to accept connections (`--wait`).

### Stop the database (keeps your data)
```powershell
docker compose stop
```
Pauses the container without deleting any tables or rows.

### Start it again later
```powershell
docker compose start
```
Resumes the stopped container in a few seconds.

### Check if the database container is running
```powershell
docker compose ps
```
Shows container status and port mapping (`localhost:5433 -> 5432`).

### Reset everything back to fresh seed data
```powershell
docker compose down -v
docker compose up -d --wait
```
Deletes the database volume (`-v`) and rebuilds all tables and seed rows from scratch.

---

## 3. Database Migrations (`Alembic`)

Run these inside `project/`:

### Initialize Alembic (only once per new project)
```powershell
uv run alembic init alembic
```
Creates the `alembic/` folder and `alembic.ini` configuration file.

### Create a schema migration automatically (after editing `models.py`)
```powershell
uv run alembic revision --autogenerate -m "add image_url and image_alt to products"
```
Compares your `models.py` tables against Postgres and generates a migration file in `alembic/versions/`. Always open and review the generated file before applying.

### Create a manual data migration (to update existing rows)
```powershell
uv run alembic revision -m "backfill product image_url and image_alt"
```
Creates an empty migration file where you write your own `op.execute("UPDATE ...")` SQL inside `upgrade()`.

### Apply all pending migrations to Postgres
```powershell
uv run alembic upgrade head
```
Runs every migration that hasn't been applied yet so your database matches the latest revision.

### Check which migration version the database is on
```powershell
uv run alembic current
```
Prints the current revision ID applied in Postgres.

### View all migration history
```powershell
uv run alembic history
```
Lists all migrations in order from oldest to newest.

### Undo the last migration
```powershell
uv run alembic downgrade -1
```
Runs `downgrade()` on the most recent migration to roll back 1 step.

---

## 4. Running the Backend (`FastAPI` / `Uvicorn`)

Run these inside `project/`:

### Start the FastAPI server (auto-reloads on file save)
```powershell
uv run uvicorn noor_foods_api.main:app --reload
```
Starts the API at `http://127.0.0.1:8000` and restarts automatically whenever you save a Python file.
- Swagger docs: `http://127.0.0.1:8000/docs`

### Start with FastAPI CLI (shortcut using `[tool.fastapi]` in `pyproject.toml`)
```powershell
uv run fastapi dev
```
Does the same as `uvicorn ... --reload` using the entrypoint configured in `pyproject.toml`.

### Run on a different port (if 8000 is busy)
```powershell
uv run uvicorn noor_foods_api.main:app --reload --port 8001
```
Runs the server on `http://127.0.0.1:8001`.

---

## 5. Code Quality (`Ruff` & `Mypy`)

Run these inside `project/`:

### Check for lint errors
```powershell
uvx ruff check .
```
Scans your Python files for unused imports, bugs, and style issues.

### Auto-fix lint issues
```powershell
uvx ruff check --fix .
```
Automatically fixes safe lint issues like sorting or removing unused imports.

### Format code
```powershell
uvx ruff format .
```
Formats all Python files cleanly (consistent spacing, quotes, and line lengths).

### Run static type checking
```powershell
uvx mypy --python-executable .venv\Scripts\python.exe src
```
Checks that all your Python type hints (`int`, `str | None`, `Decimal`, etc.) match up using the packages installed in `.venv`.

---

## 6. Running the Frontend (`HTML / CSS / Tailwind / JS`)

### Option A — VS Code Live Server (easiest)
Right-click `noor-foods-ui/index.html` → **Open with Live Server**.
Opens at `http://127.0.0.1:5500` (already allowed in `cors_origins`).

### Option B — Command-line local server (no VS Code extension needed)
Run inside `noor-foods-ui/`:
```powershell
python -m http.server 5500 --bind 127.0.0.1
```
Serves `index.html`, `styles.css`, and `index.js` at `http://127.0.0.1:5500`.

---

## 7. Git Daily Workflow

### Check what files changed
```powershell
git status
```
Shows modified, new (untracked), and staged files.

### Stage all changes
```powershell
git add .
```
Prepares all changed files to be included in your next commit.

### Commit your changes
```powershell
git commit -m "feat: add product images and connect Noor Foods UI"
```
Saves a snapshot of your staged changes with a clear message.

### Push to GitHub
```powershell
git push
```
Uploads your local commits to your remote repository.
