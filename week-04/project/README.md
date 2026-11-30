# Noor Foods API

Backend REST API for **Noor Foods**, built with **FastAPI**, **SQLModel**, **PostgreSQL**, and **Alembic**.

## Tech Stack

- **FastAPI** — REST API, CORS middleware, and `StaticFiles` hosting
- **SQLModel / SQLAlchemy / psycopg** — ORM models and PostgreSQL queries
- **Alembic** — Schema and data migrations
- **uv** — Python dependency and virtual environment manager

## Setup & Running Locally

Make sure the PostgreSQL container in `../noor-foods-db` is running on port `5433`.

1. **Install dependencies:**
   ```powershell
   uv sync
   ```

2. **Configure environment (optional):**
   Defaults are defined in `src/noor_foods_api/config.py`:
   - `database_url`: `postgresql+psycopg://postgres:postgres@localhost:5433/noor_foods`
   - `cors_origins`: `["http://127.0.0.1:5500"]`
   - `debug`: `false`

   Override any value in `.env` if needed.

3. **Run Alembic migrations:**
   ```powershell
   uv run alembic upgrade head
   ```

4. **Start the API server:**
   ```powershell
   uv run uvicorn noor_foods_api.main:app --reload
   ```
   - API root: `http://127.0.0.1:8000/`
   - Swagger UI docs: `http://127.0.0.1:8000/docs`

## Product Images & Static Files

Instead of storing raw image binaries inside PostgreSQL:
- Standardized **800×600 (4:3)** category images live in `static/images/categories/` (including a `placeholder.jpg` fallback).
- FastAPI mounts `static/` at `/static` in `src/noor_foods_api/main.py`.
- The `products` table stores relative paths in `image_url` (e.g. `/static/images/categories/rice.jpg`) and descriptive text in `image_alt`.

### Relevant Migrations
- `80174b013a79_add_image_url_and_image_alt_to_products.py` — adds nullable `image_url` and `image_alt` columns to `products`.
- `65da6d5aa3f0_backfill_product_image_url_and_image_alt.py` — data migration that populates `image_url` from each product's category slug and `image_alt` from `products.name`.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health / API info |
| `GET` | `/categories` | List all product categories |
| `GET` | `/categories/{category_id}` | Get a single category |
| `GET` | `/products` | List products (`category_id`, `search`, `in_stock`, `limit`, `offset`) |
| `GET` | `/products/{product_id}` | Get a single product |
| `POST` | `/products` | Create a product |
| `PATCH` | `/products/{product_id}` | Update a product |
| `DELETE` | `/products/{product_id}` | Delete a product |
| `GET` | `/orders` | List orders (`status`, `city`, `customer_id`, `limit`, `offset`) |
| `GET` | `/orders/{order_id}` | Get order details with line items and `items_total` |
| `GET` | `/static/images/categories/{slug}.jpg` | Serve static category images |
