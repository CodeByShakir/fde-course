# Noor Foods UI — Pantry Ledger & Order Dispatch

Frontend interface for the **Noor Foods API**, built with semantic HTML, custom CSS, Tailwind CSS (CDN), and vanilla JavaScript.

## Features

- **Live API Status Indicator:** Automatically verifies connection to `http://127.0.0.1:8000` on load.
- **Ruled Merchant Ledger Strip:** Displays live aisle count, products in view, orders loaded, and Noor Foods' `Rs. 2,500` free delivery threshold.
- **Photographic Aisle Cards (`GET /categories`):** Displays standardized 800×600 category images from `/static/images/categories/` and filters the catalog when clicked.
- **Product Catalog (`GET /products`):**
  - Debounced search, aisle filter, and in-stock toggle
  - **Grid / List** layout switcher
  - Product images with automatic `placeholder.jpg` fallback, SKU bin tags, PKR pricing, stock status, and pagination
- **Order Dispatch Ledger & Sticky Dispatch Slip (`GET /orders` & `GET /orders/{order_id}`):**
  - Filter by status, city, or customer ID with pagination
  - Click (or press `Enter` on) any order row to inspect its itemized packing slip, subtotal, delivery fee, and grand total

## Files

- `index.html` — Page structure and Tailwind CSS layout
- `styles.css` — Warm paper/cardamom-green palette, typography (`Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono`), aisle card styles, and dispatch slip styling
- `index.js` — Fetch API client, state management, filtering, pagination, and DOM rendering
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Junior-friendly step-by-step guide explaining the full-stack flow, state loop, JS patterns, and Tailwind structure

## How to Run

1. Start the FastAPI backend from `../project`:
   ```powershell
   uv run uvicorn noor_foods_api.main:app --reload
   ```
2. Open `index.html` with **VS Code Live Server** (`http://127.0.0.1:5500`).

> If your FastAPI server runs on a different host or port, update `API_BASE_URL` at the top of `index.js` and add your frontend origin to `cors_origins` in `../project/src/noor_foods_api/config.py`.
