# Noor Foods UI — Code Flow & Architecture Guide

This guide explains how `noor-foods-ui` works from top to bottom so any junior developer can read the code, trace the data flow, and confidently make changes without guessing.

---

## 1. Big Picture: Full-Stack Flow

```mermaid
flowchart LR
    UI["noor-foods-ui<br/>(HTML + CSS + Tailwind + JS)<br/>http://127.0.0.1:5500"]
    API["FastAPI Backend<br/>(project/src/noor_foods_api)<br/>http://127.0.0.1:8000"]
    STATIC["Static Images<br/>(project/static/images/categories)"]
    DB["PostgreSQL 18<br/>(noor-foods-db)<br/>localhost:5433"]

    UI -- "fetch() JSON (GET /categories, /products, /orders)" --> API
    UI -- "<img src='.../static/...'>" --> STATIC
    API -- "SQLModel / SQLAlchemy" --> DB
    API -- "StaticFiles mount (/static)" --> STATIC
```

- **Frontend (`noor-foods-ui`)** never talks to PostgreSQL directly. It only calls FastAPI over HTTP using `fetch()`.
- **Backend (`project`)** queries PostgreSQL, returns JSON, and serves product category images from `/static/images/categories/`.
- **CORS** in `project/src/noor_foods_api/config.py` allows `http://127.0.0.1:5500` (VS Code Live Server) to call `http://127.0.0.1:8000`.

---

## 2. How the 3 Frontend Files Divide the Work

| File | Responsibility | Think of it as... |
| --- | --- | --- |
| `index.html` | Page layout, semantic landmarks, Tailwind utility classes, and `id="..."` hooks for JS | **The Skeleton** |
| `styles.css` | Color variables (`:root`), Google Fonts, and reusable component styles (`.aisle-card`, `.product-card`, `.dispatch-slip`, `.status-badge`) | **The Brand & Theme** |
| `index.js` | App state, `fetch()` API calls, DOM rendering, event listeners, filtering, and pagination | **The Brain** |

> **Why is `<script src="./index.js" defer></script>` used in `index.html`?**  
> `defer` tells the browser to download `index.js` in parallel and run it **only after the HTML is fully parsed**, so every `document.getElementById(...)` is guaranteed to find its element.

---

## 3. Step-by-Step Startup Flow (`index.js`)

When a user opens `index.html`, read `index.js` starting from **`init()` at the very bottom**:

```mermaid
sequenceDiagram
    participant Browser
    participant JS as index.js
    participant API as FastAPI (127.0.0.1:8000)

    Browser->>JS: Page loaded -> init()
    JS->>JS: bindEvents() (attach click/input/change listeners)
    JS->>API: GET /categories
    API-->>JS: [ {category_id, name}, ... ]
    JS->>JS: Save categoryNameById map + render aisle cards & dropdown
    JS->>JS: Set header badge to "API Connected"
    par Load Catalog & Dispatch in parallel
        JS->>API: GET /products?limit=12&offset=0
        API-->>JS: [ {product_id, sku, name, unit_price, image_url, ...} ]
        JS->>JS: renderProducts()
    and
        JS->>API: GET /orders?limit=10&offset=0
        API-->>JS: [ {order_id, customer_name, status, ...} ]
        JS->>JS: renderOrders() -> auto-select first order
        JS->>API: GET /orders/{first_order_id}
        API-->>JS: { ...order, items: [...], items_total }
        JS->>JS: Populate sticky Dispatch Slip
    end
```

**Why `loadCategories()` runs *before* `loadProducts()`:**  
Each product returned by `/products` only has `category_id` (a number like `1`). Loading categories first lets us build `state.categoryNameById` (`1 -> "Rice"`) so product cards can display `"Rice"` instead of `"Category #1"`.

---

## 4. The Core Loop: How Every User Interaction Works

Every filter, click, search, and pagination button follows the exact same 4-step loop:

```text
User Action (click / type / select)
        │
        ▼
1. Update `state` (and reset `offset = 0` when filters change)
        │
        ▼
2. Call `loadProducts()` or `loadOrders()` (builds URL query params + fetches JSON)
        │
        ▼
3. Call `renderProducts()` or `renderOrders()` (turns JSON into HTML strings)
        │
        ▼
4. Replace container `.innerHTML` + update pagination buttons & counters
```

### What lives inside `state`?
```js
const state = {
  categories: [],                // Raw list from GET /categories
  categoryNameById: new Map(),   // Fast lookup: 1 -> "Rice"
  productsView: "grid",          // "grid" or "list" layout toggle
  lastProducts: [],              // Cached current page so Grid/List toggle needs no re-fetch
  products: {
    category_id: "",             // Selected aisle
    search: "",                  // Search box text
    in_stock: false,             // Checkbox state
    offset: 0,                   // Pagination offset (steps by 12)
  },
  orders: {
    status: "",                  // pending | confirmed | out_for_delivery | delivered | cancelled
    city: "",                    // City filter
    customer_id: "",             // Customer ID filter
    offset: 0,                   // Pagination offset (steps by 10)
    selectedOrderId: null,       // Which order is highlighted & shown in Dispatch Slip
  },
};
```

> **Senior Dev Habit:** Keep all UI state in one object (`state`) instead of reading values randomly from the DOM. When a bug happens, you can inspect `state` in DevTools and immediately know what the app thinks is selected.

---

## 5. HTML-to-JS Contract (`els` Object)

Every interactive part of `index.html` has an `id` that is collected once at the top of `index.js` inside `els`:

| Section | HTML `id` | What `index.js` does with it |
| --- | --- | --- |
| **Header** | `api-status` | Flips between `API Connected` (green dot) and `API Offline` (red dot) |
| **Summary Strip** | `stat-categories`, `stat-products`, `stat-orders` | Displays live counts |
| **Aisles** | `categories-list`, `categories-count-label` | Renders clickable photographic aisle cards with `data-category-id` |
| **Product Filters** | `product-search`, `product-category-filter`, `product-in-stock-filter` | Updates `state.products` and re-fetches `GET /products` |
| **Catalog View** | `view-grid-btn`, `view-list-btn`, `products-grid`, `products-active-subtitle` | Switches between Grid and List cards without re-fetching |
| **Product Paging** | `products-page-info`, `products-prev`, `products-next` | Steps `state.products.offset` by `±12` |
| **Order Filters** | `order-status-filter`, `order-city-filter`, `order-customer-filter` | Updates `state.orders` and re-fetches `GET /orders` |
| **Orders Ledger** | `orders-table-body`, `orders-page-info`, `orders-prev`, `orders-next` | Renders clickable rows (`data-order-id`) and steps `offset` by `±10` |
| **Dispatch Slip** | `order-detail-title`, `order-detail-customer`, `order-detail-meta`, `order-detail-status`, `order-detail-items`, `order-detail-total`, `order-detail-delivery`, `order-detail-grand-total` | Displays `GET /orders/{order_id}` line items and calculates `items_total + delivery_fee` |

---

## 6. Six Practical JS Patterns Used in `index.js`

Juniors often see these patterns in production code — here is why each one is used:

1. **Centralized `apiGet(path, params)` helper**  
   Uses `new URL(...)` and `url.searchParams.set(...)` to automatically skip empty filters (`""`, `null`, `undefined`) and throw a clear error if `response.ok` is `false`.
2. **XSS protection with `escapeHtml(value)`**  
   Because we build cards with `.innerHTML`, any text coming from the database (`product.name`, `order.customer_name`) is passed through `escapeHtml()` so characters like `<`, `>`, or `"` can never break the HTML or inject scripts.
3. **Debounced search with `debounce(fn, 250)`**  
   Waits 250ms after the user stops typing before calling FastAPI, instead of sending an API request on every single keystroke.
4. **Event Delegation (`event.target.closest(...)`)**  
   Instead of attaching 12 separate click listeners to 12 aisle cards (or 10 order rows), we attach **one** listener to the parent container (`#categories-list` or `#orders-table-body`). It keeps working even after `.innerHTML` replaces the children.
5. **Graceful image fallback (`onerror`)**  
   Every `<img>` has `onerror="this.onerror=null;this.src='.../placeholder.jpg';"` so a missing image never shows a broken-image icon. Setting `this.onerror=null` prevents an infinite loop if the fallback also fails.
6. **Keyboard accessibility on table rows**  
   Order rows have `tabindex="0"` and a `keydown` listener for `Enter` and `Space`, so keyboard users can navigate and open any Dispatch Slip just like mouse users.

---

## 7. Reading Tailwind Classes Quickly

Instead of reading Tailwind class lists word-by-word, mentally group them into 4 buckets:

| Bucket | Examples in `index.html` | Plain CSS Meaning |
| --- | --- | --- |
| **1. Layout** | `grid grid-cols-1 lg:grid-cols-12 gap-6`, `flex items-center justify-between` | CSS Grid / Flexbox structure and spacing between children |
| **2. Spacing & Size** *(number × 4px)* | `p-5` (20px), `px-4` (16px X), `py-3` (12px Y), `h-9` (36px), `mt-2` (8px) | Padding, margin, width, height |
| **3. Appearance** | `bg-[#fdfcf9]`, `text-sm`, `text-[#57544c]`, `border`, `rounded-2xl` | Background, font size, color, border, corner radius |
| **4. Prefixes** | `sm:`, `md:`, `lg:`, `xl:`, `hover:`, `disabled:` | Responsive breakpoints (`lg:` = ≥1024px) and interactive states |

---

## 8. How to Make Changes Safely (Mini Cookbook)

- **Want to show a new product field (e.g. `product.added_on`)?**  
  Open `renderProducts()` in `index.js` and add `${escapeHtml(product.added_on)}` to both the Grid and List card templates.
- **Want to change how many items load per page?**  
  Change `PRODUCTS_LIMIT` (currently `12`) or `ORDERS_LIMIT` (currently `10`) at the top of `index.js`.
- **Want to point to a deployed backend URL?**  
  Change `API_BASE_URL` on line 1 of `index.js` (and add your frontend domain to `cors_origins` in `project/src/noor_foods_api/config.py`).
- **Want to change brand colors or fonts?**  
  Edit the CSS variables inside `:root` at the top of `styles.css`.
