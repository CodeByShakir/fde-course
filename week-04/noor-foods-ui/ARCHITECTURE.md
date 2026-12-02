# Noor Foods UI — Code Flow & Architecture Guide

This guide explains how `noor-foods-ui` is structured from top to bottom so any developer can trace the data flow, understand every JavaScript pattern, and make changes safely.

---

## 1. Big Picture: Full-Stack Flow

```mermaid
flowchart LR
    UI["noor-foods-ui<br/>(index, aisles, catalog, dispatch)<br/>http://127.0.0.1:5500"]
    API["FastAPI Backend<br/>(project/src/noor_foods_api)<br/>http://127.0.0.1:8000"]
    STATIC["Static Images<br/>(project/static/images/categories)"]
    DB["PostgreSQL 18<br/>(noor-foods-db)<br/>localhost:5433"]

    UI -- "GET / POST / PATCH / DELETE JSON" --> API
    UI -- "<img src='.../static/...'>" --> STATIC
    API -- "SQLModel / SQLAlchemy" --> DB
    API -- "StaticFiles mount (/static)" --> STATIC
```

- **Frontend (`noor-foods-ui`)** never talks to PostgreSQL directly. Every read and write goes through FastAPI over HTTP (`fetch()`).
- **Backend (`project`)** validates payloads with SQLModel/Pydantic, enforces business rules and DB constraints, returns JSON, and serves category images from `/static/images/categories/`.
- **CORS** in `project/src/noor_foods_api/config.py` allows `http://127.0.0.1:5500` (VS Code Live Server) to call `http://127.0.0.1:8000`.

---

## 2. Multi-Page File Organization

Instead of cramming every CRUD form into a single giant file, the UI is split cleanly by responsibility:

| File(s) | Responsibility | Endpoints Used |
| --- | --- | --- |
| `styles.css` | Shared design tokens (`:root`), typography, card/table/slip styles, and status badges | — |
| `api.js` | Shared HTTP helpers (`fetchJsonFromApi`, `sendJsonToApi`), `escapeHtml`, `debounce`, and PKR/date formatters | — |
| `index.html` + `index.js` | All-in-one read-only Overview Dashboard (`index.simple.js` included as an annotated study copy) | `GET /categories`, `/products`, `/orders`, `/orders/{id}` |
| `aisles.html` + `aisles.js` | Dedicated Grocery Aisles directory + **Category CRUD** | `GET/POST/PATCH/DELETE /categories`, `GET /products` |
| `catalog.html` + `catalog.js` | Dedicated Product Catalog + **Product CRUD** + `?category_id=` URL sync | `GET/POST/PATCH/DELETE /products`, `GET /categories`, `GET /suppliers` |
| `dispatch.html` + `dispatch.js` | Dedicated Orders Ledger + sticky Dispatch Slip + **Order CRUD** | `GET/POST/PATCH/DELETE /orders`, `GET /orders/{id}`, `GET /products` |

> **Script loading order:** Dedicated pages load `<script src="./api.js" defer></script>` followed by `<script src="./<page>.js" defer></script>`. `defer` executes scripts in order **after** the HTML is parsed so `document.getElementById(...)` always succeeds.

---

## 3. Core Read & CRUD Loop

Every page script follows the same predictable data flow:

```mermaid
sequenceDiagram
    participant User
    participant PageJS as Page Script (aisles / catalog / dispatch)
    participant ApiJS as api.js
    participant API as FastAPI (127.0.0.1:8000)

    User->>PageJS: Submit form / Click Edit or Delete / Change filter
    PageJS->>ApiJS: sendJsonToApi(path, method, payload) or fetchJsonFromApi(path, params)
    ApiJS->>API: HTTP Request (GET / POST / PATCH / DELETE)
    API-->>ApiJS: JSON response (or 204 No Content / 4xx error detail)
    ApiJS-->>PageJS: Parsed data (or throws Error with FastAPI detail message)
    PageJS->>PageJS: Update `state` -> Call `render*()` -> Show feedback banner
```

1. **Single source of truth (`state`):** Filters, pagination offsets, active form mode (`Create` vs `Edit`), and lookup `Map`s live in one `state` object at the top of each file.
2. **Separated functions:** Data fetching (`fetch*`), state transitions (`openEdit*`, `switchProductsView`), and HTML rendering (`render*`) are kept in small, single-purpose functions.
3. **Clear entry point (`init()`):** Placed at the bottom of every page script with a step-by-step startup overview comment.

---

## 4. Key JavaScript Patterns Used Across the App

1. **Read vs. Write API Helpers (`api.js`)**
   - `fetchJsonFromApi(path, queryParams)` builds query strings cleanly with `new URL(...)`, skipping empty filters.
   - `sendJsonToApi(path, method, payload)` attaches `Content-Type: application/json`, handles empty `204 No Content` responses on `DELETE`, and extracts FastAPI's `{ "detail": ... }` validation messages when an error occurs.
2. **XSS Protection (`escapeHtml`)**
   - Every dynamic string inserted into `.innerHTML` passes through `escapeHtml()` so characters like `<`, `>`, or `"` never break markup.
3. **Fast ID Lookups with `Map`**
   - `categoryNameById` (`catalog.js`) and `productById` (`dispatch.js`) provide instant `O(1)` lookups by numeric ID instead of scanning arrays repeatedly with `.find()`.
4. **Debounced Inputs (`debounce`)**
   - Uses a closure over `timerId` to wait 250–300ms after typing pauses before firing search/city/customer queries.
5. **Event Delegation (`event.target.closest(...)`)**
   - Attaches one listener on parent containers (`#aisles-grid`, `#products-grid`, `#orders-table-body`, `#new-order-items-list`) so Edit/Delete buttons and dynamic order lines keep working across re-renders.
6. **URL Query Sync (`URLSearchParams` + `history.replaceState`)**
   - Clicking an aisle on `aisles.html` opens `catalog.html?category_id=<id>`. Changing the aisle dropdown in `catalog.js` updates the URL in-place without reloading the page.

---

## 5. Reading Tailwind Classes Quickly (4 Mental Buckets)

| Bucket | Examples | Plain CSS Meaning |
| --- | --- | --- |
| **1. Layout** | `grid grid-cols-1 lg:grid-cols-12 gap-6`, `flex items-center justify-between` | CSS Grid / Flexbox structure and gap |
| **2. Spacing & Size** *(number × 4px)* | `p-6` (24px), `px-4` (16px X), `h-10` (40px), `mt-2` (8px) | Padding, margin, width, height |
| **3. Appearance** | `bg-[#fdfcf9]`, `text-sm`, `text-[#57544c]`, `border`, `rounded-2xl` | Surface color, font size, ink color, border, corner radius |
| **4. Prefixes** | `sm:`, `md:`, `lg:`, `xl:`, `hover:`, `disabled:` | Responsive breakpoints and interactive states |
