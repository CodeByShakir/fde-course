# Noor Foods API

Backend REST API for **Noor Foods**, built with **FastAPI**, **SQLModel**, **PostgreSQL**, and **Alembic**, providing full **CRUD** operations for categories, products, and customer orders plus static image hosting.

## Tech Stack

- **FastAPI** — REST routers, dependency injection, CORS middleware, and `StaticFiles` hosting
- **SQLModel / SQLAlchemy / psycopg** — ORM models, relationships, and PostgreSQL queries
- **Alembic** — Schema and data migrations
- **uv** — Python dependency and virtual environment manager

## Setup & Running Locally

Make sure the PostgreSQL container in `../noor-foods-db` is running on port `5433`.

1. **Install dependencies:**
   ```powershell
   uv sync
   ```
   *(If you move or rename the project folder on Windows, run `uv sync --reinstall` once to refresh `.venv` launcher paths.)*

2. **Configure environment (optional):**
   Defaults are defined in `src/noor_foods_api/config.py`:
   - `database_url`: `postgresql+psycopg://postgres:postgres@localhost:5433/noor_foods`
   - `cors_origins`: `["http://127.0.0.1:5500"]`
   - `debug`: `false`

   Override any value in `.env` if needed.

3. **Apply Alembic migrations:**
   ```powershell
   uv run alembic upgrade head
   ```

4. **Start the development server:**
   ```powershell
   uv run fastapi dev
   ```
   *(Or `uv run uvicorn noor_foods_api.main:app --reload`)*
   - API root: `http://127.0.0.1:8000/`
   - Swagger UI docs: `http://127.0.0.1:8000/docs`

## Business Rules & Constraints Handled

- **Categories:** Case-insensitive duplicate checks (`409 Conflict`) on `POST` and `PATCH`; `DELETE` returns `409 Conflict` if products still reference the category.
- **Products & Images:** Standardized **800×600 (4:3)** category images are served from `/static/images/categories/`. Creating a product without `image_url` / `image_alt` automatically defaults to its category image slug and product name.
- **Orders:**
  - Duplicate product lines in `POST /orders` or `PATCH /orders/{id}` are automatically merged by `product_id`.
  - Delivery is **free (`Rs. 0`)** when the items subtotal is `>= Rs. 2,500`, and **`Rs. 150`** otherwise (unless overridden explicitly).
  - Automatically maintains PostgreSQL's `CHECK ((status = 'delivered') = (delivered_at IS NOT NULL))` and `CHECK (delivered_at > ordered_at)` constraints when order status changes.
  - `DELETE /orders/{id}` cascades cleanly across `order_items`.

### Alembic Migrations (`alembic/versions/`)
- `cee634075213` / `ceb814a29f9a` / `2eb62a2c0fc9` — `rider_shifts` table and `notes` column migrations.
- `80174b013a79_add_image_url_and_image_alt_to_products.py` — schema migration adding `image_url` and `image_alt` to `products`.
- `65da6d5aa3f0_backfill_product_image_url_and_image_alt.py` — data migration populating `image_url` and `image_alt` for all seeded products.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health / API info |
| `GET` | `/categories` | List all grocery categories |
| `GET` | `/categories/{category_id}` | Get a single category |
| `POST` | `/categories` | Create a new category |
| `PATCH` | `/categories/{category_id}` | Rename a category |
| `DELETE` | `/categories/{category_id}` | Delete an empty category |
| `GET` | `/suppliers` | List all suppliers (used by Product CRUD form) |
| `GET` | `/products` | List products (`category_id`, `search`, `in_stock`, `limit`, `offset`) |
| `GET` | `/products/{product_id}` | Get a single product |
| `POST` | `/products` | Create a product |
| `PATCH` | `/products/{product_id}` | Update product details, price, stock, or discontinued flag |
| `DELETE` | `/products/{product_id}` | Delete an unreferenced product |
| `GET` | `/orders` | List orders (`status`, `city`, `customer_id`, `limit`, `offset`) |
| `GET` | `/orders/{order_id}` | Get order details with line items and `items_total` |
| `POST` | `/orders` | Place a new multi-item order |
| `PATCH` | `/orders/{order_id}` | Update order status, delivery fee, or items |
| `DELETE` | `/orders/{order_id}` | Delete an order and cascade its line items |
| `GET` | `/static/images/categories/{slug}.jpg` | Serve static category images |

## Linting & Type Checking

```powershell
uvx ruff check src
uvx mypy --python-executable .venv\Scripts\python.exe src
```
