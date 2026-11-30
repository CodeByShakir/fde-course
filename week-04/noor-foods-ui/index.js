const API_BASE_URL = "http://127.0.0.1:8000";
const PLACEHOLDER_IMAGE = `${API_BASE_URL}/static/images/categories/placeholder.jpg`;

const PRODUCTS_LIMIT = 12;
const ORDERS_LIMIT = 10;

const state = {
  categories: [],
  categoryNameById: new Map(),
  products: {
    category_id: "",
    search: "",
    in_stock: false,
    offset: 0,
  },
  orders: {
    status: "",
    city: "",
    customer_id: "",
    offset: 0,
    selectedOrderId: null,
  },
};

// DOM elements
const els = {
  apiStatus: document.getElementById("api-status"),
  statCategories: document.getElementById("stat-categories"),
  statProducts: document.getElementById("stat-products"),
  statOrders: document.getElementById("stat-orders"),

  categoriesList: document.getElementById("categories-list"),
  categoriesCountLabel: document.getElementById("categories-count-label"),

  productsFilterForm: document.getElementById("products-filter-form"),
  productSearch: document.getElementById("product-search"),
  productCategoryFilter: document.getElementById("product-category-filter"),
  productInStockFilter: document.getElementById("product-in-stock-filter"),
  productsGrid: document.getElementById("products-grid"),
  productsPageInfo: document.getElementById("products-page-info"),
  productsPrev: document.getElementById("products-prev"),
  productsNext: document.getElementById("products-next"),

  ordersFilterForm: document.getElementById("orders-filter-form"),
  orderStatusFilter: document.getElementById("order-status-filter"),
  orderCityFilter: document.getElementById("order-city-filter"),
  orderCustomerFilter: document.getElementById("order-customer-filter"),
  ordersTableBody: document.getElementById("orders-table-body"),
  ordersPageInfo: document.getElementById("orders-page-info"),
  ordersPrev: document.getElementById("orders-prev"),
  ordersNext: document.getElementById("orders-next"),

  orderDetailPanel: document.getElementById("order-detail-panel"),
  orderDetailTitle: document.getElementById("order-detail-title"),
  orderDetailMeta: document.getElementById("order-detail-meta"),
  orderDetailStatus: document.getElementById("order-detail-status"),
  orderDetailItems: document.getElementById("order-detail-items"),
  orderDetailDelivery: document.getElementById("order-detail-delivery"),
  orderDetailTotal: document.getElementById("order-detail-total"),
};

// Helpers
function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatPrice(value) {
  const num = Number(value ?? 0);
  return `Rs. ${num.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatStatusLabel(status) {
  const labels = {
    pending: "Pending",
    confirmed: "Confirmed",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return labels[status] ?? status;
}

function debounce(fn, delayMs = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

function setApiStatus(connected, message) {
  const dotColor = connected ? "bg-emerald-600" : "bg-red-500";
  els.apiStatus.innerHTML = `
    <span class="w-2 h-2 rounded-full ${dotColor}" aria-hidden="true"></span>
    <span>${escapeHtml(message)}</span>
  `;
}

async function apiGet(path, params = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url.pathname}`);
  }
  return response.json();
}

// 1. CATEGORIES
async function loadCategories() {
  const categories = await apiGet("/categories");
  state.categories = categories;
  state.categoryNameById = new Map(
    categories.map((cat) => [cat.category_id, cat.name]),
  );

  els.statCategories.textContent = String(categories.length);
  els.categoriesCountLabel.textContent = `${categories.length} categories`;

  renderCategoryPills();
  renderCategorySelect();
}

function renderCategoryPills() {
  const activeId = String(state.products.category_id);

  const pills = [
    { category_id: "", name: "All Categories" },
    ...state.categories,
  ];

  els.categoriesList.innerHTML = pills
    .map((cat) => {
      const idStr = String(cat.category_id);
      const isActive = idStr === activeId;
      return `
        <button
          type="button"
          data-category-id="${escapeHtml(idStr)}"
          aria-pressed="${isActive}"
          class="category-pill ${isActive ? "is-active" : "text-stone-700"} px-4 py-2 rounded-full border border-[#e6dfd5] bg-white text-sm font-medium cursor-pointer"
        >
          ${escapeHtml(cat.name)}
        </button>
      `;
    })
    .join("");
}

function renderCategorySelect() {
  const currentValue = String(state.products.category_id);
  const options = [
    `<option value="">All Categories</option>`,
    ...state.categories.map(
      (cat) =>
        `<option value="${escapeHtml(cat.category_id)}">${escapeHtml(cat.name)}</option>`,
    ),
  ];
  els.productCategoryFilter.innerHTML = options.join("");
  els.productCategoryFilter.value = currentValue;
}

// 2. PRODUCTS
async function loadProducts() {
  els.productsGrid.innerHTML = `
    <div class="col-span-full py-12 text-center text-sm text-stone-500">
      Loading products...
    </div>
  `;

  try {
    const params = {
      limit: PRODUCTS_LIMIT,
      offset: state.products.offset,
    };
    if (state.products.category_id)
      params.category_id = state.products.category_id;
    if (state.products.search.trim())
      params.search = state.products.search.trim();
    if (state.products.in_stock) params.in_stock = true;

    const products = await apiGet("/products", params);
    renderProducts(products);
  } catch (error) {
    console.error(error);
    els.productsGrid.innerHTML = `
      <div class="col-span-full py-10 px-4 text-center text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
        Could not load products. Make sure FastAPI is running on <code>${escapeHtml(API_BASE_URL)}</code>.
      </div>
    `;
  }
}

function getStockBadge(product) {
  if (product.is_discontinued) {
    return {
      text: "Discontinued",
      classes: "bg-stone-100 text-stone-600",
      stockClasses: "text-stone-500",
    };
  }
  if (product.stock_quantity === 0) {
    return {
      text: "Out of stock",
      classes: "bg-amber-50 text-amber-800",
      stockClasses: "text-amber-700",
    };
  }
  if (product.stock_quantity <= 50) {
    return {
      text: "Low stock",
      classes: "bg-amber-50 text-amber-800",
      stockClasses: "text-amber-700",
    };
  }
  return {
    text: "In stock",
    classes: "bg-emerald-50 text-emerald-700",
    stockClasses: "text-stone-700",
  };
}

function renderProducts(products) {
  els.statProducts.textContent = String(products.length);

  if (products.length === 0) {
    els.productsGrid.innerHTML = `
      <div class="col-span-full py-12 text-center text-sm text-stone-500 bg-white border border-[#e6dfd5] rounded-xl">
        No products match your current filters.
      </div>
    `;
    els.productsPageInfo.textContent = "Showing 0 products";
    els.productsPrev.disabled = state.products.offset === 0;
    els.productsNext.disabled = true;
    return;
  }

  els.productsGrid.innerHTML = products
    .map((product) => {
      const badge = getStockBadge(product);
      const categoryName =
        state.categoryNameById.get(product.category_id) ??
        `Category #${product.category_id}`;
      const brand = product.attributes?.brand;
      const size = product.attributes?.size;
      const metaParts = [categoryName, brand, size].filter(Boolean);

      const imgSrc = product.image_url
        ? `${API_BASE_URL}${product.image_url}`
        : PLACEHOLDER_IMAGE;
      const imgAlt = product.image_alt || product.name;

      return `
        <article
          data-product-id="${escapeHtml(product.product_id)}"
          class="product-card bg-white border border-[#e6dfd5] rounded-xl overflow-hidden flex flex-col justify-between ${
            product.is_discontinued ? "opacity-80" : ""
          }"
        >
          <div>
            <div class="aspect-[4/3] w-full bg-[#f3efe8] overflow-hidden border-b border-[#f0ebe3]">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="${escapeHtml(imgAlt)}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
                class="w-full h-full object-cover"
              />
            </div>

            <div class="p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-mono font-semibold text-stone-500 bg-[#f3efe8] px-2 py-0.5 rounded">
                  ${escapeHtml(product.sku)}
                </span>
                <span class="text-xs font-medium px-2.5 py-0.5 rounded-full ${badge.classes}">
                  ${badge.text}
                </span>
              </div>

              <div>
                <h3 class="text-base font-semibold text-stone-900 leading-snug">
                  ${escapeHtml(product.name)}
                </h3>
                <p class="mt-1 text-xs text-stone-500">
                  ${metaParts.map(escapeHtml).join(" &middot; ")}
                </p>
              </div>
            </div>
          </div>

          <div class="px-5 pb-5 pt-3 border-t border-[#f0ebe3] flex items-end justify-between">
            <div>
              <p class="text-[11px] text-stone-400">Unit price</p>
              <p class="text-lg font-bold text-stone-900 tabular-nums">
                ${escapeHtml(formatPrice(product.unit_price))}
              </p>
            </div>
            <div class="text-right">
              <p class="text-[11px] text-stone-400">Stock</p>
              <p class="text-sm font-semibold ${badge.stockClasses} tabular-nums">
                ${escapeHtml(product.stock_quantity)} units
              </p>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const start = state.products.offset + 1;
  const end = state.products.offset + products.length;
  els.productsPageInfo.textContent = `Showing ${start}–${end} products`;
  els.productsPrev.disabled = state.products.offset === 0;
  els.productsNext.disabled = products.length < PRODUCTS_LIMIT;
}

// 3. ORDERS
async function loadOrders() {
  els.ordersTableBody.innerHTML = `
    <tr>
      <td colspan="7" class="py-10 text-center text-sm text-stone-500">
        Loading orders...
      </td>
    </tr>
  `;

  try {
    const params = {
      limit: ORDERS_LIMIT,
      offset: state.orders.offset,
    };
    if (state.orders.status) params.status = state.orders.status;
    if (state.orders.city.trim()) params.city = state.orders.city.trim();
    if (state.orders.customer_id) params.customer_id = state.orders.customer_id;

    const orders = await apiGet("/orders", params);
    renderOrders(orders);

    if (orders.length > 0) {
      const stillVisible = orders.some(
        (o) => o.order_id === state.orders.selectedOrderId,
      );
      const nextOrderId = stillVisible
        ? state.orders.selectedOrderId
        : orders[0].order_id;
      await loadOrderDetail(nextOrderId);
    } else {
      renderEmptyOrderDetail();
    }
  } catch (error) {
    console.error(error);
    els.ordersTableBody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-sm text-red-700 bg-red-50">
          Could not load orders from <code>${escapeHtml(API_BASE_URL)}/orders</code>.
        </td>
      </tr>
    `;
  }
}

function renderOrders(orders) {
  els.statOrders.textContent = String(orders.length);

  if (orders.length === 0) {
    els.ordersTableBody.innerHTML = `
      <tr>
        <td colspan="7" class="py-10 text-center text-sm text-stone-500">
          No orders match your current filters.
        </td>
      </tr>
    `;
    els.ordersPageInfo.textContent = "Showing 0 orders";
    els.ordersPrev.disabled = state.orders.offset === 0;
    els.ordersNext.disabled = true;
    return;
  }

  els.ordersTableBody.innerHTML = orders
    .map((order) => {
      const deliveryFee = Number(order.delivery_fee ?? 0);
      const deliveryLabel =
        deliveryFee === 0 ? "Free" : formatPrice(deliveryFee);
      const deliveryClass =
        deliveryFee === 0 ? "text-emerald-700" : "text-stone-700";

      return `
        <tr data-order-id="${escapeHtml(order.order_id)}" class="hover:bg-[#faf8f5] transition-colors">
          <td class="py-3.5 px-4 font-mono font-semibold text-stone-900 tabular-nums">
            #${escapeHtml(order.order_id)}
          </td>
          <td class="py-3.5 px-4">
            <span class="font-medium text-stone-900 block">${escapeHtml(order.customer_name)}</span>
            <span class="text-xs text-stone-500 tabular-nums">Customer #${escapeHtml(order.customer_id)}</span>
          </td>
          <td class="py-3.5 px-4">
            <span class="status-badge status-${escapeHtml(order.status)}">
              ${escapeHtml(formatStatusLabel(order.status))}
            </span>
          </td>
          <td class="py-3.5 px-4 text-stone-600 tabular-nums whitespace-nowrap">
            ${escapeHtml(formatDateTime(order.ordered_at))}
          </td>
          <td class="py-3.5 px-4 text-stone-600 tabular-nums whitespace-nowrap">
            ${escapeHtml(formatDateTime(order.delivered_at))}
          </td>
          <td class="py-3.5 px-4 text-right font-medium ${deliveryClass} tabular-nums">
            ${escapeHtml(deliveryLabel)}
          </td>
          <td class="py-3.5 px-4 text-right">
            <button
              type="button"
              data-view-order="${escapeHtml(order.order_id)}"
              class="text-xs font-semibold text-[#166534] hover:underline cursor-pointer"
            >
              View items
            </button>
          </td>
        </tr>
      `;
    })
    .join("");

  const start = state.orders.offset + 1;
  const end = state.orders.offset + orders.length;
  els.ordersPageInfo.textContent = `Showing ${start}–${end} orders`;
  els.ordersPrev.disabled = state.orders.offset === 0;
  els.ordersNext.disabled = orders.length < ORDERS_LIMIT;
}

async function loadOrderDetail(orderId) {
  state.orders.selectedOrderId = orderId;
  els.orderDetailTitle.textContent = `Order #${orderId} — Loading...`;

  try {
    const order = await apiGet(`/orders/${orderId}`);
    const deliveryFee = Number(order.delivery_fee ?? 0);

    els.orderDetailTitle.textContent = `Order #${order.order_id} — Line Items`;
    els.orderDetailMeta.textContent = `${order.customer_name} · Ordered ${formatDateTime(
      order.ordered_at,
    )}${order.delivered_at ? ` · Delivered ${formatDateTime(order.delivered_at)}` : ""}`;

    els.orderDetailStatus.className = `status-badge status-${order.status}`;
    els.orderDetailStatus.textContent = formatStatusLabel(order.status);

    els.orderDetailItems.innerHTML = order.items
      .map(
        (item) => `
          <li class="py-2.5 flex items-center justify-between gap-4">
            <div>
              <p class="font-medium text-stone-900">${escapeHtml(item.product_name)}</p>
              <p class="text-xs text-stone-500 tabular-nums">
                ${escapeHtml(item.quantity)} &times; ${escapeHtml(formatPrice(item.unit_price))}
              </p>
            </div>
            <p class="font-semibold text-stone-900 tabular-nums">
              ${escapeHtml(formatPrice(item.line_total))}
            </p>
          </li>
        `,
      )
      .join("");

    els.orderDetailDelivery.textContent =
      deliveryFee === 0 ? "Free" : formatPrice(deliveryFee);
    els.orderDetailTotal.textContent = formatPrice(order.items_total);
  } catch (error) {
    console.error(error);
    els.orderDetailTitle.textContent = `Order #${orderId} — Failed to load`;
    els.orderDetailItems.innerHTML = `
      <li class="py-3 text-sm text-red-700">Could not load line items for this order.</li>
    `;
  }
}

function renderEmptyOrderDetail() {
  els.orderDetailTitle.textContent = "No order selected";
  els.orderDetailMeta.textContent = "Adjust your filters to view order items.";
  els.orderDetailStatus.className = "status-badge bg-stone-100 text-stone-600";
  els.orderDetailStatus.textContent = "—";
  els.orderDetailItems.innerHTML = "";
  els.orderDetailDelivery.textContent = "—";
  els.orderDetailTotal.textContent = "Rs. 0.00";
}

// Event listeners
function bindEvents() {
  // Category pills click -> filter products
  els.categoriesList.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-category-id]");
    if (!btn) return;
    state.products.category_id = btn.dataset.categoryId ?? "";
    state.products.offset = 0;
    els.productCategoryFilter.value = state.products.category_id;
    renderCategoryPills();
    loadProducts();
  });

  // Product filters
  els.productsFilterForm.addEventListener("submit", (e) => e.preventDefault());

  els.productCategoryFilter.addEventListener("change", () => {
    state.products.category_id = els.productCategoryFilter.value;
    state.products.offset = 0;
    renderCategoryPills();
    loadProducts();
  });

  els.productInStockFilter.addEventListener("change", () => {
    state.products.in_stock = els.productInStockFilter.checked;
    state.products.offset = 0;
    loadProducts();
  });

  els.productSearch.addEventListener(
    "input",
    debounce(() => {
      state.products.search = els.productSearch.value;
      state.products.offset = 0;
      loadProducts();
    }, 250),
  );

  // Products pagination
  els.productsPrev.addEventListener("click", () => {
    state.products.offset = Math.max(0, state.products.offset - PRODUCTS_LIMIT);
    loadProducts();
  });

  els.productsNext.addEventListener("click", () => {
    state.products.offset += PRODUCTS_LIMIT;
    loadProducts();
  });

  // Order filters
  els.ordersFilterForm.addEventListener("submit", (e) => e.preventDefault());

  els.orderStatusFilter.addEventListener("change", () => {
    state.orders.status = els.orderStatusFilter.value;
    state.orders.offset = 0;
    loadOrders();
  });

  const handleOrderTextFilter = debounce(() => {
    state.orders.city = els.orderCityFilter.value;
    state.orders.customer_id = els.orderCustomerFilter.value;
    state.orders.offset = 0;
    loadOrders();
  }, 300);

  els.orderCityFilter.addEventListener("input", handleOrderTextFilter);
  els.orderCustomerFilter.addEventListener("input", handleOrderTextFilter);

  // Orders pagination
  els.ordersPrev.addEventListener("click", () => {
    state.orders.offset = Math.max(0, state.orders.offset - ORDERS_LIMIT);
    loadOrders();
  });

  els.ordersNext.addEventListener("click", () => {
    state.orders.offset += ORDERS_LIMIT;
    loadOrders();
  });

  // Order "View items" button
  els.ordersTableBody.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-view-order]");
    if (!btn) return;
    const orderId = Number(btn.dataset.viewOrder);
    if (!Number.isNaN(orderId)) {
      loadOrderDetail(orderId);
      els.orderDetailPanel.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  });
}

// Initialize app
async function init() {
  bindEvents();
  try {
    await loadCategories();
    setApiStatus(true, "API Connected");
    await Promise.all([loadProducts(), loadOrders()]);
  } catch (error) {
    console.error("Failed to connect to Noor Foods API:", error);
    setApiStatus(false, "API Offline");
  }
}

init();
