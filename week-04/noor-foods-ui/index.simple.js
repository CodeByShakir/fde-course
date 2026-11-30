// ============================================================================
// NOOR FOODS UI — MAIN SCRIPT (index.js)
// ============================================================================
// Connects index.html to the FastAPI backend with:
//   - Small, single-purpose functions (fetch vs. state vs. render)
//   - Short "why" comments explaining each intermediate JS pattern
//   - A clear step-by-step init() entry point at the bottom
// ============================================================================

const API_BASE_URL = "http://127.0.0.1:8000";
const PLACEHOLDER_IMAGE = `${API_BASE_URL}/static/images/categories/placeholder.jpg`;

const PRODUCTS_PER_PAGE = 12;
const ORDERS_PER_PAGE = 10;

// ----------------------------------------------------------------------------
// 1. APP STATE (Single Source of Truth)
// ----------------------------------------------------------------------------
// WHY: Keeping all filters, pagination offsets, and cached lists in one `state`
// object makes the app predictable. Instead of reading values out of random HTML
// elements, every render function simply reads from `state`.
const state = {
  categories: [],

  // WHY Map: Looking up a category name by ID inside a product loop with
  // `categories.find(...)` scans the array every time. A `Map` gives instant
  // O(1) lookup: `state.categoryNameById.get(1)` -> "Rice".
  categoryNameById: new Map(),

  productsView: "grid", // "grid" or "list"
  lastLoadedProducts: [],

  productFilters: {
    categoryId: "",
    searchText: "",
    inStockOnly: false,
    offset: 0,
  },

  orderFilters: {
    status: "",
    city: "",
    customerId: "",
    offset: 0,
    selectedOrderId: null,
  },
};

// ----------------------------------------------------------------------------
// 2. DOM REFERENCES
// ----------------------------------------------------------------------------
// WHY: Querying `document.getElementById` once at startup avoids repeating DOM
// lookups inside every render function and documents every HTML id we depend on.
const dom = {
  apiStatus: document.getElementById("api-status"),
  statCategories: document.getElementById("stat-categories"),
  statProducts: document.getElementById("stat-products"),
  statOrders: document.getElementById("stat-orders"),

  categoriesList: document.getElementById("categories-list"),
  categoriesCountLabel: document.getElementById("categories-count-label"),

  productsFilterForm: document.getElementById("products-filter-form"),
  productsActiveSubtitle: document.getElementById("products-active-subtitle"),
  productSearchInput: document.getElementById("product-search"),
  productCategorySelect: document.getElementById("product-category-filter"),
  productInStockCheckbox: document.getElementById("product-in-stock-filter"),
  viewGridButton: document.getElementById("view-grid-btn"),
  viewListButton: document.getElementById("view-list-btn"),
  productsGrid: document.getElementById("products-grid"),
  productsPageInfo: document.getElementById("products-page-info"),
  productsPrevButton: document.getElementById("products-prev"),
  productsNextButton: document.getElementById("products-next"),

  ordersFilterForm: document.getElementById("orders-filter-form"),
  orderStatusSelect: document.getElementById("order-status-filter"),
  orderCityInput: document.getElementById("order-city-filter"),
  orderCustomerInput: document.getElementById("order-customer-filter"),
  ordersTableBody: document.getElementById("orders-table-body"),
  ordersPageInfo: document.getElementById("orders-page-info"),
  ordersPrevButton: document.getElementById("orders-prev"),
  ordersNextButton: document.getElementById("orders-next"),

  orderDetailTitle: document.getElementById("order-detail-title"),
  orderDetailCustomer: document.getElementById("order-detail-customer"),
  orderDetailMeta: document.getElementById("order-detail-meta"),
  orderDetailStatus: document.getElementById("order-detail-status"),
  orderDetailItems: document.getElementById("order-detail-items"),
  orderDetailDelivery: document.getElementById("order-detail-delivery"),
  orderDetailTotal: document.getElementById("order-detail-total"),
  orderDetailGrandTotal: document.getElementById("order-detail-grand-total"),
};

// ----------------------------------------------------------------------------
// 3. SMALL UTILITY HELPERS
// ----------------------------------------------------------------------------

// WHY escapeHtml: Because we render cards using `.innerHTML`, escaping special
// characters prevents database strings (like `<` or `"`) from breaking the HTML
// layout or causing XSS security bugs.
function escapeHtml(value) {
  // WHY `??` (nullish coalescing): Falls back to "" only when `value` is null
  // or undefined. Unlike `||`, it preserves valid falsy values like `0`.
  const safeText = String(value ?? "");
  return safeText
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Converts a category name like "Cooking oil" into "/static/images/categories/cooking-oil.jpg"
function buildCategoryImageUrl(categoryName) {
  if (!categoryName) {
    return PLACEHOLDER_IMAGE;
  }
  const slug = categoryName.trim().toLowerCase().replaceAll(" ", "-");
  return `${API_BASE_URL}/static/images/categories/${slug}.jpg`;
}

function formatRupees(amount) {
  // WHY `?? 0`: Ensures null/undefined becomes 0 without accidentally altering valid numbers.
  const numericAmount = Number(amount ?? 0);
  const formatted = numericAmount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return `Rs. ${formatted}`;
}

function formatOrderTimestamp(isoString) {
  if (!isoString) {
    return "—";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatOrderStatusLabel(status) {
  const statusLabels = {
    pending: "Pending",
    confirmed: "Confirmed",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  // WHY `??`: Returns the friendly label if known, or falls back to the raw status.
  return statusLabels[status] ?? status;
}

// WHY debounce (uses a closure): When a user types "basmati" into search, we
// don't want 7 separate API requests (b, ba, bas, ...). Debounce remembers a
// `timerId` inside a closure and waits until typing pauses for `delayMs`.
function debounce(callback, delayMs = 250) {
  let timerId = null;

  return function debouncedFunction(...args) {
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      callback(...args);
    }, delayMs);
  };
}

// Centralized GET helper so every API call handles query params and HTTP errors consistently.
async function fetchJsonFromApi(path, queryParams = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);

  // Only attach query parameters that actually have a value.
  for (const [key, value] of Object.entries(queryParams)) {
    const hasValue = value !== "" && value !== null && value !== undefined;
    if (hasValue) {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`API request failed (${response.status}): ${url.pathname}`);
  }
  return response.json();
}

function renderApiStatusBadge(isConnected, label) {
  const dotColorClass = isConnected ? "bg-[#164e38]" : "bg-[#8c2626]";
  dom.apiStatus.innerHTML = `
    <span class="w-2 h-2 rounded-full ${dotColorClass}" aria-hidden="true"></span>
    <span>${escapeHtml(label)}</span>
  `;
}

// ----------------------------------------------------------------------------
// 4. CATEGORIES (GET /categories)
// ----------------------------------------------------------------------------

async function fetchAndRenderCategories() {
  const categories = await fetchJsonFromApi("/categories");

  // Update state
  state.categories = categories;
  state.categoryNameById = new Map(
    categories.map((category) => [category.category_id, category.name]),
  );

  // Update counters and UI
  dom.statCategories.textContent = String(categories.length);
  dom.categoriesCountLabel.textContent = `${categories.length} aisles`;

  renderCategoryAisleCards();
  renderCategoryDropdown();
}

function renderCategoryAisleCards() {
  const activeCategoryId = String(state.productFilters.categoryId);

  const aisleCardsData = [
    { id: "", name: "All aisles", imageUrl: PLACEHOLDER_IMAGE },
    ...state.categories.map((category) => ({
      id: String(category.category_id),
      name: category.name,
      imageUrl: buildCategoryImageUrl(category.name),
    })),
  ];

  const html = aisleCardsData
    .map((aisle) => {
      const isActive = aisle.id === activeCategoryId;
      const activeClass = isActive ? "is-active" : "";
      const activeDot = isActive
        ? `<span class="w-1.5 h-1.5 rounded-full bg-[#164e38] shrink-0" aria-hidden="true"></span>`
        : "";

      return `
        <button
          type="button"
          data-category-id="${escapeHtml(aisle.id)}"
          aria-pressed="${isActive}"
          class="aisle-card ${activeClass} group cursor-pointer flex flex-col gap-2"
        >
          <div class="aspect-[4/3] w-full rounded-[9px] overflow-hidden bg-[#ede8dd]">
            <img
              src="${escapeHtml(aisle.imageUrl)}"
              alt="${escapeHtml(aisle.name)}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
              class="w-full h-full object-cover"
            />
          </div>
          <div class="px-1.5 pb-1 flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-[#1a1916] truncate">
              ${escapeHtml(aisle.name)}
            </span>
            ${activeDot}
          </div>
        </button>
      `;
    })
    .join("");

  dom.categoriesList.innerHTML = html;
}

function renderCategoryDropdown() {
  const optionsHtml = [
    `<option value="">All aisles</option>`,
    ...state.categories.map(
      (category) =>
        `<option value="${escapeHtml(category.category_id)}">${escapeHtml(category.name)}</option>`,
    ),
  ].join("");

  dom.productCategorySelect.innerHTML = optionsHtml;
  dom.productCategorySelect.value = String(state.productFilters.categoryId);
}

// Updates both the aisle cards and dropdown whenever the selected category changes.
function selectCategoryAisle(categoryId) {
  state.productFilters.categoryId = categoryId;
  state.productFilters.offset = 0;
  dom.productCategorySelect.value = categoryId;

  renderCategoryAisleCards();
  fetchFilteredProducts();
}

// ----------------------------------------------------------------------------
// 5. PRODUCTS (GET /products)
// ----------------------------------------------------------------------------

function renderProductsSubtitle() {
  const { categoryId, inStockOnly, searchText } = state.productFilters;
  const trimmedSearch = searchText.trim();

  let aisleLabel = "all aisles";
  if (categoryId) {
    aisleLabel =
      state.categoryNameById.get(Number(categoryId)) ?? `Aisle #${categoryId}`;
  }

  const summaryParts = [`Showing ${aisleLabel}`];
  if (inStockOnly) {
    summaryParts.push("in stock only");
  }
  if (trimmedSearch) {
    summaryParts.push(`matching "${trimmedSearch}"`);
  }

  dom.productsActiveSubtitle.textContent = summaryParts.join(" · ");
}

async function fetchFilteredProducts() {
  renderProductsSubtitle();
  dom.productsGrid.innerHTML = `
    <div class="col-span-full py-12 text-center text-sm text-[#848075]">
      Loading catalog...
    </div>
  `;

  try {
    const queryParams = {
      limit: PRODUCTS_PER_PAGE,
      offset: state.productFilters.offset,
      category_id: state.productFilters.categoryId,
      search: state.productFilters.searchText.trim(),
      in_stock: state.productFilters.inStockOnly ? true : undefined,
    };

    const products = await fetchJsonFromApi("/products", queryParams);
    state.lastLoadedProducts = products;
    renderProductsSection(products);
  } catch (error) {
    console.error("Failed to fetch products:", error);
    dom.productsGrid.innerHTML = `
      <div class="col-span-full py-10 px-4 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/60 border border-[#8c2626]/20 rounded-2xl">
        Could not reach the API at <code class="font-mono-num">${escapeHtml(API_BASE_URL)}</code>. Start FastAPI and refresh.
      </div>
    `;
  }
}

function getProductStockBadge(product) {
  if (product.is_discontinued) {
    return {
      label: "Discontinued",
      dotClass: "bg-[#848075]",
      textClass: "text-[#848075]",
    };
  }
  if (product.stock_quantity === 0) {
    return {
      label: "Out of stock",
      dotClass: "bg-[#8c2626]",
      textClass: "text-[#8c2626]",
    };
  }
  if (product.stock_quantity <= 50) {
    return {
      label: `${product.stock_quantity} left`,
      dotClass: "bg-[#85520c]",
      textClass: "text-[#85520c]",
    };
  }
  return {
    label: `${product.stock_quantity} in stock`,
    dotClass: "bg-[#164e38]",
    textClass: "text-[#57544c]",
  };
}

function buildProductDisplayData(product) {
  const categoryName =
    state.categoryNameById.get(product.category_id) ??
    `Aisle #${product.category_id}`;
  const brand = product.attributes?.brand;
  const size = product.attributes?.size;

  return {
    id: product.product_id,
    sku: product.sku,
    name: product.name,
    priceLabel: formatRupees(product.unit_price),
    metaLine: [categoryName, brand, size]
      .filter(Boolean)
      .map(escapeHtml)
      .join(" · "),
    imageUrl: product.image_url
      ? `${API_BASE_URL}${product.image_url}`
      : PLACEHOLDER_IMAGE,
    imageAlt: product.image_alt || product.name,
    opacityClass: product.is_discontinued ? "opacity-75" : "",
    stock: getProductStockBadge(product),
  };
}

function renderProductCardGrid(product) {
  const item = buildProductDisplayData(product);

  return `
    <article
      data-product-id="${escapeHtml(item.id)}"
      class="product-card p-3 flex flex-col justify-between gap-3 ${item.opacityClass}"
    >
      <div class="space-y-3">
        <div class="relative aspect-[4/3] w-full rounded-[10px] overflow-hidden bg-[#ede8dd]">
          <img
            src="${escapeHtml(item.imageUrl)}"
            alt="${escapeHtml(item.imageAlt)}"
            loading="lazy"
            onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
            class="w-full h-full object-cover"
          />
          <span class="absolute top-2.5 left-2.5 font-mono-num text-[11px] px-2 py-0.5 rounded-md bg-[#fdfcf9]/92 text-[#1a1916] border border-[rgba(26,25,22,0.1)]">
            ${escapeHtml(item.sku)}
          </span>
        </div>

        <div class="px-1 space-y-1">
          <p class="text-xs text-[#848075] truncate">${item.metaLine}</p>
          <h3 class="text-[15px] font-medium text-[#1a1916] leading-snug">
            ${escapeHtml(item.name)}
          </h3>
        </div>
      </div>

      <div class="px-1 pt-3 border-t border-[rgba(26,25,22,0.08)] flex items-baseline justify-between gap-2">
        <p class="font-mono-num text-base font-medium text-[#1a1916]">
          ${escapeHtml(item.priceLabel)}
        </p>
        <span class="inline-flex items-center gap-1.5 text-xs ${item.stock.textClass}">
          <span class="w-1.5 h-1.5 rounded-full ${item.stock.dotClass}" aria-hidden="true"></span>
          <span class="tabular-nums">${escapeHtml(item.stock.label)}</span>
        </span>
      </div>
    </article>
  `;
}

function renderProductCardList(product) {
  const item = buildProductDisplayData(product);

  return `
    <article
      data-product-id="${escapeHtml(item.id)}"
      class="product-card p-3 flex items-center gap-4 ${item.opacityClass}"
    >
      <div class="w-24 aspect-[4/3] rounded-[10px] overflow-hidden bg-[#ede8dd] shrink-0">
        <img
          src="${escapeHtml(item.imageUrl)}"
          alt="${escapeHtml(item.imageAlt)}"
          loading="lazy"
          onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
          class="w-full h-full object-cover"
        />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-[11px] font-mono-num text-[#848075]">
          <span>${escapeHtml(item.sku)}</span>
          <span>&middot;</span>
          <span class="truncate font-sans">${item.metaLine}</span>
        </div>
        <h3 class="mt-0.5 text-sm font-medium text-[#1a1916] truncate">
          ${escapeHtml(item.name)}
        </h3>
        <div class="mt-2 flex items-center justify-between gap-3">
          <span class="font-mono-num text-sm font-medium text-[#1a1916]">
            ${escapeHtml(item.priceLabel)}
          </span>
          <span class="inline-flex items-center gap-1.5 text-xs ${item.stock.textClass}">
            <span class="w-1.5 h-1.5 rounded-full ${item.stock.dotClass}" aria-hidden="true"></span>
            <span class="tabular-nums">${escapeHtml(item.stock.label)}</span>
          </span>
        </div>
      </div>
    </article>
  `;
}

function updateProductsPagination(returnedCount) {
  if (returnedCount === 0) {
    dom.productsPageInfo.textContent = "0 products";
    dom.productsPrevButton.disabled = state.productFilters.offset === 0;
    dom.productsNextButton.disabled = true;
    return;
  }

  const start = state.productFilters.offset + 1;
  const end = state.productFilters.offset + returnedCount;
  dom.productsPageInfo.textContent = `Showing ${start}–${end}`;
  dom.productsPrevButton.disabled = state.productFilters.offset === 0;
  dom.productsNextButton.disabled = returnedCount < PRODUCTS_PER_PAGE;
}

function renderProductsSection(products) {
  dom.statProducts.textContent = String(products.length);

  if (state.productsView === "list") {
    dom.productsGrid.className = "grid grid-cols-1 md:grid-cols-2 gap-3";
  } else {
    dom.productsGrid.className =
      "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";
  }

  if (products.length === 0) {
    dom.productsGrid.innerHTML = `
      <div class="col-span-full py-12 text-center text-sm text-[#848075] bg-[#fdfcf9] border border-[rgba(26,25,22,0.1)] rounded-2xl">
        No products match your current filters.
      </div>
    `;
    updateProductsPagination(0);
    return;
  }

  const cardRenderer =
    state.productsView === "list"
      ? renderProductCardList
      : renderProductCardGrid;
  dom.productsGrid.innerHTML = products.map(cardRenderer).join("");
  updateProductsPagination(products.length);
}

function switchProductsView(viewMode) {
  state.productsView = viewMode;
  const isGrid = viewMode === "grid";

  const activeBtnClasses =
    "px-2.5 h-full rounded-[8px] text-xs font-medium bg-[#fdfcf9] text-[#1a1916] shadow-2xs cursor-pointer transition-colors";
  const idleBtnClasses =
    "px-2.5 h-full rounded-[8px] text-xs font-medium text-[#57544c] hover:text-[#1a1916] cursor-pointer transition-colors";

  dom.viewGridButton.setAttribute("aria-pressed", String(isGrid));
  dom.viewListButton.setAttribute("aria-pressed", String(!isGrid));
  dom.viewGridButton.className = isGrid ? activeBtnClasses : idleBtnClasses;
  dom.viewListButton.className = isGrid ? idleBtnClasses : activeBtnClasses;

  // Re-render from cached products without making an extra network request.
  renderProductsSection(state.lastLoadedProducts);
}

// ----------------------------------------------------------------------------
// 6. ORDERS LEDGER & DISPATCH SLIP (GET /orders & GET /orders/{id})
// ----------------------------------------------------------------------------

async function fetchFilteredOrders() {
  dom.ordersTableBody.innerHTML = `
    <tr>
      <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
        Loading orders...
      </td>
    </tr>
  `;

  try {
    const queryParams = {
      limit: ORDERS_PER_PAGE,
      offset: state.orderFilters.offset,
      status: state.orderFilters.status,
      city: state.orderFilters.city.trim(),
      customer_id: state.orderFilters.customerId,
    };

    const orders = await fetchJsonFromApi("/orders", queryParams);

    if (orders.length === 0) {
      state.orderFilters.selectedOrderId = null;
      renderOrdersTable([]);
      renderEmptyDispatchSlip();
      return;
    }

    // Keep the previously selected order if it is still on this page; otherwise select the first row.
    const isSelectedStillVisible = orders.some(
      (order) => order.order_id === state.orderFilters.selectedOrderId,
    );
    if (!isSelectedStillVisible) {
      state.orderFilters.selectedOrderId = orders[0].order_id;
    }

    renderOrdersTable(orders);
    await fetchOrderDetail(state.orderFilters.selectedOrderId);
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    dom.ordersTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/50">
          Could not load orders from <code class="font-mono-num">${escapeHtml(API_BASE_URL)}/orders</code>.
        </td>
      </tr>
    `;
  }
}

function updateOrdersPagination(returnedCount) {
  if (returnedCount === 0) {
    dom.ordersPageInfo.textContent = "0 orders";
    dom.ordersPrevButton.disabled = state.orderFilters.offset === 0;
    dom.ordersNextButton.disabled = true;
    return;
  }

  const start = state.orderFilters.offset + 1;
  const end = state.orderFilters.offset + returnedCount;
  dom.ordersPageInfo.textContent = `Showing ${start}–${end}`;
  dom.ordersPrevButton.disabled = state.orderFilters.offset === 0;
  dom.ordersNextButton.disabled = returnedCount < ORDERS_PER_PAGE;
}

function renderOrdersTable(orders) {
  dom.statOrders.textContent = String(orders.length);

  if (orders.length === 0) {
    dom.ordersTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
          No orders match your current filters.
        </td>
      </tr>
    `;
    updateOrdersPagination(0);
    return;
  }

  dom.ordersTableBody.innerHTML = orders
    .map((order) => {
      const deliveryFee = Number(order.delivery_fee ?? 0);
      const isFreeDelivery = deliveryFee === 0;
      const deliveryLabel = isFreeDelivery ? "Free" : formatRupees(deliveryFee);
      const deliveryClass = isFreeDelivery
        ? "text-[#164e38]"
        : "text-[#57544c]";
      const selectedClass =
        order.order_id === state.orderFilters.selectedOrderId
          ? "is-selected"
          : "";

      return `
        <tr
          data-order-id="${escapeHtml(order.order_id)}"
          tabindex="0"
          class="order-row ${selectedClass}"
        >
          <td class="py-3.5 px-4 font-mono-num text-xs font-medium text-[#1a1916]">
            #${escapeHtml(order.order_id)}
          </td>
          <td class="py-3.5 px-4">
            <span class="font-medium text-[#1a1916] block">${escapeHtml(order.customer_name)}</span>
            <span class="font-mono-num text-[11px] text-[#848075]">#${escapeHtml(order.customer_id)}</span>
          </td>
          <td class="py-3.5 px-4">
            <span class="status-badge status-${escapeHtml(order.status)}">
              ${escapeHtml(formatOrderStatusLabel(order.status))}
            </span>
          </td>
          <td class="py-3.5 px-4 font-mono-num text-xs text-[#57544c] whitespace-nowrap">
            ${escapeHtml(formatOrderTimestamp(order.ordered_at))}
          </td>
          <td class="py-3.5 px-4 text-right font-mono-num text-xs font-medium ${deliveryClass} whitespace-nowrap">
            ${escapeHtml(deliveryLabel)}
          </td>
        </tr>
      `;
    })
    .join("");

  updateOrdersPagination(orders.length);
}

function highlightSelectedOrderRow(orderId) {
  const rows = dom.ordersTableBody.querySelectorAll("tr[data-order-id]");
  rows.forEach((row) => {
    const isSelected = Number(row.dataset.orderId) === orderId;
    row.classList.toggle("is-selected", isSelected);
  });
}

async function fetchOrderDetail(orderId) {
  state.orderFilters.selectedOrderId = orderId;
  highlightSelectedOrderRow(orderId);

  dom.orderDetailTitle.textContent = `Order #${orderId}`;
  dom.orderDetailItems.innerHTML = `<li class="py-4 text-xs text-[#848075]">Loading items...</li>`;

  try {
    const orderDetail = await fetchJsonFromApi(`/orders/${orderId}`);
    renderOrderDispatchSlip(orderDetail);
  } catch (error) {
    console.error(`Failed to load order #${orderId}:`, error);
    dom.orderDetailItems.innerHTML = `
      <li class="py-3 text-sm text-[#8c2626]">
        Could not load line items for order #${escapeHtml(orderId)}.
      </li>
    `;
  }
}

function renderOrderDispatchSlip(order) {
  const deliveryFee = Number(order.delivery_fee ?? 0);
  const itemsTotal = Number(order.items_total ?? 0);
  const grandTotal = itemsTotal + deliveryFee;

  dom.orderDetailTitle.textContent = `Order #${order.order_id}`;
  dom.orderDetailCustomer.textContent = `${order.customer_name} (#${order.customer_id})`;

  const orderedLine = `Ordered ${escapeHtml(formatOrderTimestamp(order.ordered_at))}`;
  const deliveredLine = order.delivered_at
    ? `<br />Delivered ${escapeHtml(formatOrderTimestamp(order.delivered_at))}`
    : "";
  dom.orderDetailMeta.innerHTML = orderedLine + deliveredLine;

  dom.orderDetailStatus.className = `status-badge status-${order.status}`;
  dom.orderDetailStatus.textContent = formatOrderStatusLabel(order.status);

  dom.orderDetailItems.innerHTML = order.items
    .map(
      (item) => `
        <li class="py-2.5 flex items-baseline justify-between gap-4">
          <div class="min-w-0">
            <p class="font-medium text-[#1a1916] leading-snug">${escapeHtml(item.product_name)}</p>
            <p class="font-mono-num text-xs text-[#848075]">
              ${escapeHtml(item.quantity)} &times; ${escapeHtml(formatRupees(item.unit_price))}
            </p>
          </div>
          <p class="font-mono-num text-sm font-medium text-[#1a1916] shrink-0">
            ${escapeHtml(formatRupees(item.line_total))}
          </p>
        </li>
      `,
    )
    .join("");

  dom.orderDetailTotal.textContent = formatRupees(itemsTotal);
  dom.orderDetailDelivery.textContent =
    deliveryFee === 0 ? "Free" : formatRupees(deliveryFee);
  dom.orderDetailGrandTotal.textContent = formatRupees(grandTotal);
}

function renderEmptyDispatchSlip() {
  dom.orderDetailTitle.textContent = "No order selected";
  dom.orderDetailCustomer.textContent = "—";
  dom.orderDetailMeta.textContent = "Adjust filters to inspect an order.";
  dom.orderDetailStatus.className = "status-badge bg-[#ede8dd] text-[#57544c]";
  dom.orderDetailStatus.textContent = "—";
  dom.orderDetailItems.innerHTML = "";
  dom.orderDetailTotal.textContent = "Rs. 0";
  dom.orderDetailDelivery.textContent = "—";
  dom.orderDetailGrandTotal.textContent = "Rs. 0";
}

// ----------------------------------------------------------------------------
// 7. EVENT LISTENERS
// ----------------------------------------------------------------------------

function attachEventListeners() {
  // WHY Event Delegation: Category cards are dynamically re-rendered via `.innerHTML`.
  // Attaching ONE click listener to the parent `#categories-list` and using
  // `event.target.closest(...)` keeps clicks working without re-binding listeners.
  dom.categoriesList.addEventListener("click", (event) => {
    const clickedCard = event.target.closest("button[data-category-id]");
    if (!clickedCard) {
      return;
    }
    const categoryId = clickedCard.dataset.categoryId ?? "";
    selectCategoryAisle(categoryId);
  });

  // Prevent browser page reload if the user presses Enter inside a filter form.
  dom.productsFilterForm.addEventListener("submit", (event) =>
    event.preventDefault(),
  );
  dom.ordersFilterForm.addEventListener("submit", (event) =>
    event.preventDefault(),
  );

  // Product filters
  dom.productCategorySelect.addEventListener("change", () => {
    selectCategoryAisle(dom.productCategorySelect.value);
  });

  dom.productInStockCheckbox.addEventListener("change", () => {
    state.productFilters.inStockOnly = dom.productInStockCheckbox.checked;
    state.productFilters.offset = 0;
    fetchFilteredProducts();
  });

  const handleProductSearchInput = debounce(() => {
    state.productFilters.searchText = dom.productSearchInput.value;
    state.productFilters.offset = 0;
    fetchFilteredProducts();
  }, 250);
  dom.productSearchInput.addEventListener("input", handleProductSearchInput);

  // Grid / List switcher
  dom.viewGridButton.addEventListener("click", () =>
    switchProductsView("grid"),
  );
  dom.viewListButton.addEventListener("click", () =>
    switchProductsView("list"),
  );

  // Product pagination
  dom.productsPrevButton.addEventListener("click", () => {
    state.productFilters.offset = Math.max(
      0,
      state.productFilters.offset - PRODUCTS_PER_PAGE,
    );
    fetchFilteredProducts();
  });

  dom.productsNextButton.addEventListener("click", () => {
    state.productFilters.offset += PRODUCTS_PER_PAGE;
    fetchFilteredProducts();
  });

  // Order filters
  dom.orderStatusSelect.addEventListener("change", () => {
    state.orderFilters.status = dom.orderStatusSelect.value;
    state.orderFilters.offset = 0;
    fetchFilteredOrders();
  });

  const handleOrderTextFilter = debounce(() => {
    state.orderFilters.city = dom.orderCityInput.value;
    state.orderFilters.customerId = dom.orderCustomerInput.value;
    state.orderFilters.offset = 0;
    fetchFilteredOrders();
  }, 300);
  dom.orderCityInput.addEventListener("input", handleOrderTextFilter);
  dom.orderCustomerInput.addEventListener("input", handleOrderTextFilter);

  // Order pagination
  dom.ordersPrevButton.addEventListener("click", () => {
    state.orderFilters.offset = Math.max(
      0,
      state.orderFilters.offset - ORDERS_PER_PAGE,
    );
    fetchFilteredOrders();
  });

  dom.ordersNextButton.addEventListener("click", () => {
    state.orderFilters.offset += ORDERS_PER_PAGE;
    fetchFilteredOrders();
  });

  // WHY Event Delegation on table body: Handles clicks (and keyboard Enter/Space)
  // for all dynamically rendered order rows through one parent listener.
  function selectOrderFromEvent(event) {
    const clickedRow = event.target.closest("tr[data-order-id]");
    if (!clickedRow) {
      return;
    }
    const orderId = Number(clickedRow.dataset.orderId);
    if (!Number.isNaN(orderId)) {
      fetchOrderDetail(orderId);
    }
  }

  dom.ordersTableBody.addEventListener("click", selectOrderFromEvent);
  dom.ordersTableBody.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    selectOrderFromEvent(event);
  });
}

// ----------------------------------------------------------------------------
// 8. ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Execution Flow on Page Load:
//   Step 1 -> Attach all UI event listeners (`attachEventListeners`)
//   Step 2 -> Fetch `/categories` first so `state.categoryNameById` is ready
//   Step 3 -> Mark header badge as "API Connected"
//   Step 4 -> Fetch `/products` and `/orders` in parallel (`Promise.all`)
//   Step 5 -> Inside `fetchFilteredOrders`, auto-load `/orders/{id}` for row #1
// ----------------------------------------------------------------------------
async function init() {
  attachEventListeners();

  try {
    await fetchAndRenderCategories();
    renderApiStatusBadge(true, "API Connected");

    // WHY Promise.all: Products and Orders do not depend on each other, so
    // running both requests at the same time cuts initial page load time in half.
    await Promise.all([fetchFilteredProducts(), fetchFilteredOrders()]);
  } catch (error) {
    console.error("Failed to connect to Noor Foods API:", error);
    renderApiStatusBadge(false, "API Offline");
  }
}

init();
