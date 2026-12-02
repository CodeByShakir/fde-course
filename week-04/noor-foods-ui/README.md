# Noor Foods UI — Pantry Ledger & Order Dispatch

Multi-page frontend interface for the **Noor Foods API**, built with semantic HTML, custom CSS, Tailwind CSS (CDN), and clean vanilla JavaScript.

## Pages & Features

1. **Overview Dashboard (`index.html`)**
   - Unified merchant ledger summary strip (`Grocery aisles`, `Products in view`, `Orders in ledger`, `Rs. 2,500` free delivery threshold)
   - Quick interactive preview of aisles, catalog products, and recent orders

2. **Aisles — Full Category CRUD (`aisles.html`)**
   - Photographic 4:3 aisle cards with live product counts per aisle and deep links to `catalog.html?category_id=<id>`
   - **Create (`POST /categories`):** `+ New aisle` inline form
   - **Update (`PATCH /categories/{id}`):** Per-card **Edit** action to rename any aisle
   - **Delete (`DELETE /categories/{id}`):** Per-card **Delete** action for empty aisles with helpful feedback if products still exist

3. **Catalog — Full Product CRUD (`catalog.html`)**
   - URL-synced aisle filter (`?category_id=`), debounced search, in-stock toggle, **Grid / List** layout switcher, and pagination
   - **Create (`POST /products`):** `+ New product` form with live Aisle and Supplier (`GET /suppliers`) dropdowns
   - **Update (`PATCH /products/{id}`):** Per-card **Edit** action preserving existing JSONB attributes while updating price, stock, brand, size, or discontinued status
   - **Delete (`DELETE /products/{id}`):** Per-card **Delete** action

4. **Dispatch — Full Order CRUD (`dispatch.html`)**
   - Split 12-column Orders Ledger + sticky paper **Dispatch Slip**
   - Filter by status, city, or customer ID with pagination
   - **Create (`POST /orders`):** `+ New order` multi-item builder with live subtotal and automatic `Rs. 2,500` free-delivery calculation
   - **Update (`PATCH /orders/{id}`):** Update order status and delivery fee directly on the Dispatch Slip
   - **Delete (`DELETE /orders/{id}`):** Delete an order and its line items from the Dispatch Slip

## Files

| File | Role |
| --- | --- |
| `styles.css` | Shared warm-paper & cardamom-green theme tokens, typography (`Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono`), cards, and status badges |
| `api.js` | Shared `fetchJsonFromApi` (`GET`), `sendJsonToApi` (`POST`/`PATCH`/`DELETE`), currency/date formatters, `debounce`, and `escapeHtml` |
| `index.html` / `index.js` | Overview dashboard page and script (`index.simple.js` kept alongside as a commented study reference) |
| `aisles.html` / `aisles.js` | Dedicated Categories (Aisles) directory and full CRUD logic |
| `catalog.html` / `catalog.js` | Dedicated Products catalog and full CRUD logic |
| `dispatch.html` / `dispatch.js` | Dedicated Orders ledger, sticky Dispatch Slip, and full CRUD logic |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Step-by-step developer guide explaining the multi-page architecture, data flow, and JS patterns |

## How to Run

1. Start the FastAPI backend from `../project`:
   ```powershell
   uv run fastapi dev
   ```
2. Open `index.html` (or any page) with **VS Code Live Server** (`http://127.0.0.1:5500`).

> If your FastAPI server runs on a different host or port, update `API_BASE_URL` at the top of `api.js` (and `index.js`) and add your frontend origin to `cors_origins` in `../project/src/noor_foods_api/config.py`.
