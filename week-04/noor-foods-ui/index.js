const API_BASE_URL = "http://127.0.0.1:8000";
const PLACEHOLDER_IMAGE = `${API_BASE_URL}/static/images/categories/placeholder.jpg`;

const PRODUCTS_LIMIT = 12;
const ORDERS_LIMIT = 10;

const state = {
  categories: [],
  categoryNameById: new Map(),
  productsView: "grid", // "grid" | "list"
  lastProducts: [],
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
  productsActiveSubtitle: document.getElementById("products-active-subtitle"),
  productSearch: document.getElementById("product-search"),
  productCategoryFilter: document.getElementById("product-category-filter"),
  productInStockFilter: document.getElementById("product-in-stock-filter"),
  viewGridBtn: document.getElementById("view-grid-btn"),
  viewListBtn: document.getElementById("view-list-btn"),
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
  orderDetailCustomer: document.getElementById("order-detail-customer"),
  orderDetailMeta: document.getElementById("order-detail-meta"),
  orderDetailStatus: document.getElementById("order-detail-status"),
  orderDetailItems: document.getElementById("order-detail-items"),
  orderDetailDelivery: document.getElementById("order-detail-delivery"),
  orderDetailTotal: document.getElementById("order-detail-total"),
  orderDetailGrandTotal: document.getElementById("order-detail-grand-total"),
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

function categoryImageUrl(name) {
  if (!name) return PLACEHOLDER_IMAGE;
  const slug = name.trim().toLowerCase().replaceAll(" ", "-");
  return `${API_BASE_URL}/static/images/categories/${slug}.jpg`;
}

function formatPrice(value) {
  const num = Number(value ?? 0);
  return `Rs. ${num.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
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
  const dotColor = connected ? "bg-[#164e38]" : "bg-[#8c2626]";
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

// 1. CATEGORIES (Photographic Aisle Cards)
async function loadCategories() {
  const categories = await apiGet("/categories");
  state.categories = categories;
  state.categoryNameById = new Map(
    categories.map((cat) => [cat.category_id, cat.name]),
  );

  els.statCategories.textContent = String(categories.length);
  els.categoriesCountLabel.textContent = `${categories.length} aisles`;

  renderCategoryCards();
  renderCategorySelect();
}

function renderCategoryCards() {
  const activeId = String(state.products.category_id);

  const items = [
    { category_id: "", name: "All aisles", img: PLACEHOLDER_IMAGE },
    ...state.categories.map((cat) => ({
      category_id: String(cat.category_id),
      name: cat.name,
      img: categoryImageUrl(cat.name),
    })),
  ];

  els.categoriesList.innerHTML = items
    .map((cat) => {
      const isActive = cat.category_id === activeId;
      return `
        <button
          type="button"
          data-category-id="${escapeHtml(cat.category_id)}"
          aria-pressed="${isActive}"
          class="aisle-card ${isActive ? "is-active" : ""} group cursor-pointer flex flex-col gap-2"
        >
          <div class="aspect-[4/3] w-full rounded-[9px] overflow-hidden bg-[#ede8dd]">
            <img
              src="${escapeHtml(cat.img)}"
              alt="${escapeHtml(cat.name)}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
              class="w-full h-full object-cover"
            />
          </div>
          <div class="px-1.5 pb-1 flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-[#1a1916] truncate">
              ${escapeHtml(cat.name)}
            </span>
            ${
              isActive
                ? `<span class="w-1.5 h-1.5 rounded-full bg-[#164e38] shrink-0" aria-hidden="true"></span>`
                : ""
            }
          </div>
        </button>
      `;
    })
    .join("");
}

function renderCategorySelect() {
  const currentValue = String(state.products.category_id);
  const options = [
    `<option value="">All aisles</option>`,
    ...state.categories.map(
      (cat) =>
        `<option value="${escapeHtml(cat.category_id)}">${escapeHtml(cat.name)}</option>`,
    ),
  ];
  els.productCategoryFilter.innerHTML = options.join("");
  els.productCategoryFilter.value = currentValue;
}

function updateProductsSubtitle() {
  const catId = state.products.category_id;
  const catName = catId
    ? (state.categoryNameById.get(Number(catId)) ?? `Aisle #${catId}`)
    : "all aisles";
  const parts = [`Showing ${catName}`];
  if (state.products.in_stock) parts.push("in stock only");
  if (state.products.search.trim())
    parts.push(`matching "${state.products.search.trim()}"`);
  els.productsActiveSubtitle.textContent = parts.join(" · ");
}

// 2. PRODUCTS
async function loadProducts() {
  updateProductsSubtitle();
  els.productsGrid.innerHTML = `
    <div class="col-span-full py-12 text-center text-sm text-[#848075]">
      Loading catalog...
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
    state.lastProducts = products;
    renderProducts(products);
  } catch (error) {
    console.error(error);
    els.productsGrid.innerHTML = `
      <div class="col-span-full py-10 px-4 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/60 border border-[#8c2626]/20 rounded-2xl">
        Could not reach the API at <code class="font-mono-num">${escapeHtml(API_BASE_URL)}</code>. Start FastAPI and refresh.
      </div>
    `;
  }
}

function getStockInfo(product) {
  if (product.is_discontinued) {
    return {
      label: "Discontinued",
      dot: "bg-[#848075]",
      text: "text-[#848075]",
    };
  }
  if (product.stock_quantity === 0) {
    return {
      label: "Out of stock",
      dot: "bg-[#8c2626]",
      text: "text-[#8c2626]",
    };
  }
  if (product.stock_quantity <= 50) {
    return {
      label: `${product.stock_quantity} left`,
      dot: "bg-[#85520c]",
      text: "text-[#85520c]",
    };
  }
  return {
    label: `${product.stock_quantity} in stock`,
    dot: "bg-[#164e38]",
    text: "text-[#57544c]",
  };
}

function renderProducts(products) {
  els.statProducts.textContent = String(products.length);

  if (state.productsView === "list") {
    els.productsGrid.className = "grid grid-cols-1 md:grid-cols-2 gap-3";
  } else {
    els.productsGrid.className =
      "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";
  }

  if (products.length === 0) {
    els.productsGrid.innerHTML = `
      <div class="col-span-full py-12 text-center text-sm text-[#848075] bg-[#fdfcf9] border border-[rgba(26,25,22,0.1)] rounded-2xl">
        No products match your current filters.
      </div>
    `;
    els.productsPageInfo.textContent = "0 products";
    els.productsPrev.disabled = state.products.offset === 0;
    els.productsNext.disabled = true;
    return;
  }

  els.productsGrid.innerHTML = products
    .map((product) => {
      const stock = getStockInfo(product);
      const categoryName =
        state.categoryNameById.get(product.category_id) ??
        `Aisle #${product.category_id}`;
      const brand = product.attributes?.brand;
      const size = product.attributes?.size;
      const metaParts = [categoryName, brand, size].filter(Boolean);

      const imgSrc = product.image_url
        ? `${API_BASE_URL}${product.image_url}`
        : PLACEHOLDER_IMAGE;
      const imgAlt = product.image_alt || product.name;

      if (state.productsView === "list") {
        return `
          <article
            data-product-id="${escapeHtml(product.product_id)}"
            class="product-card p-3 flex items-center gap-4 ${product.is_discontinued ? "opacity-75" : ""}"
          >
            <div class="w-24 aspect-[4/3] rounded-[10px] overflow-hidden bg-[#ede8dd] shrink-0">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="${escapeHtml(imgAlt)}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
                class="w-full h-full object-cover"
              />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 text-[11px] font-mono-num text-[#848075]">
                <span>${escapeHtml(product.sku)}</span>
                <span>&middot;</span>
                <span class="truncate font-sans">${metaParts.map(escapeHtml).join(" · ")}</span>
              </div>
              <h3 class="mt-0.5 text-sm font-medium text-[#1a1916] truncate">
                ${escapeHtml(product.name)}
              </h3>
              <div class="mt-2 flex items-center justify-between gap-3">
                <span class="font-mono-num text-sm font-medium text-[#1a1916]">
                  ${escapeHtml(formatPrice(product.unit_price))}
                </span>
                <span class="inline-flex items-center gap-1.5 text-xs ${stock.text}">
                  <span class="w-1.5 h-1.5 rounded-full ${stock.dot}" aria-hidden="true"></span>
                  <span class="tabular-nums">${escapeHtml(stock.label)}</span>
                </span>
              </div>
            </div>
          </article>
        `;
      }

      return `
        <article
          data-product-id="${escapeHtml(product.product_id)}"
          class="product-card p-3 flex flex-col justify-between gap-3 ${product.is_discontinued ? "opacity-75" : ""}"
        >
          <div class="space-y-3">
            <div class="relative aspect-[4/3] w-full rounded-[10px] overflow-hidden bg-[#ede8dd]">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="${escapeHtml(imgAlt)}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
                class="w-full h-full object-cover"
              />
              <span class="absolute top-2.5 left-2.5 font-mono-num text-[11px] px-2 py-0.5 rounded-md bg-[#fdfcf9]/92 text-[#1a1916] border border-[rgba(26,25,22,0.1)]">
                ${escapeHtml(product.sku)}
              </span>
            </div>

            <div class="px-1 space-y-1">
              <p class="text-xs text-[#848075] truncate">
                ${metaParts.map(escapeHtml).join(" · ")}
              </p>
              <h3 class="text-[15px] font-medium text-[#1a1916] leading-snug">
                ${escapeHtml(product.name)}
              </h3>
            </div>
          </div>

          <div class="px-1 pt-3 border-t border-[rgba(26,25,22,0.08)] flex items-baseline justify-between gap-2">
            <p class="font-mono-num text-base font-medium text-[#1a1916]">
              ${escapeHtml(formatPrice(product.unit_price))}
            </p>
            <span class="inline-flex items-center gap-1.5 text-xs ${stock.text}">
              <span class="w-1.5 h-1.5 rounded-full ${stock.dot}" aria-hidden="true"></span>
              <span class="tabular-nums">${escapeHtml(stock.label)}</span>
            </span>
          </div>
        </article>
      `;
    })
    .join("");

  const start = state.products.offset + 1;
  const end = state.products.offset + products.length;
  els.productsPageInfo.textContent = `Showing ${start}–${end}`;
  els.productsPrev.disabled = state.products.offset === 0;
  els.productsNext.disabled = products.length < PRODUCTS_LIMIT;
}

// 3. ORDERS + DISPATCH SLIP
async function loadOrders() {
  els.ordersTableBody.innerHTML = `
    <tr>
      <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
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

    if (orders.length > 0) {
      const stillVisible = orders.some(
        (o) => o.order_id === state.orders.selectedOrderId,
      );
      if (!stillVisible) {
        state.orders.selectedOrderId = orders[0].order_id;
      }
      renderOrders(orders);
      await loadOrderDetail(state.orders.selectedOrderId);
    } else {
      state.orders.selectedOrderId = null;
      renderOrders(orders);
      renderEmptyOrderDetail();
    }
  } catch (error) {
    console.error(error);
    els.ordersTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/50">
          Could not load orders from <code class="font-mono-num">${escapeHtml(API_BASE_URL)}/orders</code>.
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
        <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
          No orders match your current filters.
        </td>
      </tr>
    `;
    els.ordersPageInfo.textContent = "0 orders";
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
        deliveryFee === 0 ? "text-[#164e38]" : "text-[#57544c]";
      const isSelected = order.order_id === state.orders.selectedOrderId;

      return `
        <tr
          data-order-id="${escapeHtml(order.order_id)}"
          tabindex="0"
          class="order-row ${isSelected ? "is-selected" : ""}"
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
              ${escapeHtml(formatStatusLabel(order.status))}
            </span>
          </td>
          <td class="py-3.5 px-4 font-mono-num text-xs text-[#57544c] whitespace-nowrap">
            ${escapeHtml(formatDateTime(order.ordered_at))}
          </td>
          <td class="py-3.5 px-4 text-right font-mono-num text-xs font-medium ${deliveryClass} whitespace-nowrap">
            ${escapeHtml(deliveryLabel)}
          </td>
        </tr>
      `;
    })
    .join("");

  const start = state.orders.offset + 1;
  const end = state.orders.offset + orders.length;
  els.ordersPageInfo.textContent = `Showing ${start}–${end}`;
  els.ordersPrev.disabled = state.orders.offset === 0;
  els.ordersNext.disabled = orders.length < ORDERS_LIMIT;
}

function highlightSelectedOrderRow(orderId) {
  els.ordersTableBody.querySelectorAll("tr[data-order-id]").forEach((row) => {
    const isMatch = Number(row.dataset.orderId) === orderId;
    row.classList.toggle("is-selected", isMatch);
  });
}

async function loadOrderDetail(orderId) {
  state.orders.selectedOrderId = orderId;
  highlightSelectedOrderRow(orderId);

  els.orderDetailTitle.textContent = `Order #${orderId}`;
  els.orderDetailItems.innerHTML = `<li class="py-4 text-xs text-[#848075]">Loading items...</li>`;

  try {
    const order = await apiGet(`/orders/${orderId}`);
    const deliveryFee = Number(order.delivery_fee ?? 0);
    const itemsTotal = Number(order.items_total ?? 0);
    const grandTotal = itemsTotal + deliveryFee;

    els.orderDetailTitle.textContent = `Order #${order.order_id}`;
    els.orderDetailCustomer.textContent = `${order.customer_name} (#${order.customer_id})`;
    els.orderDetailMeta.innerHTML = `
      Ordered ${escapeHtml(formatDateTime(order.ordered_at))}
      ${order.delivered_at ? `<br />Delivered ${escapeHtml(formatDateTime(order.delivered_at))}` : ""}
    `;

    els.orderDetailStatus.className = `status-badge status-${order.status}`;
    els.orderDetailStatus.textContent = formatStatusLabel(order.status);

    els.orderDetailItems.innerHTML = order.items
      .map(
        (item) => `
          <li class="py-2.5 flex items-baseline justify-between gap-4">
            <div class="min-w-0">
              <p class="font-medium text-[#1a1916] leading-snug">${escapeHtml(item.product_name)}</p>
              <p class="font-mono-num text-xs text-[#848075]">
                ${escapeHtml(item.quantity)} &times; ${escapeHtml(formatPrice(item.unit_price))}
              </p>
            </div>
            <p class="font-mono-num text-sm font-medium text-[#1a1916] shrink-0">
              ${escapeHtml(formatPrice(item.line_total))}
            </p>
          </li>
        `,
      )
      .join("");

    els.orderDetailTotal.textContent = formatPrice(itemsTotal);
    els.orderDetailDelivery.textContent =
      deliveryFee === 0 ? "Free" : formatPrice(deliveryFee);
    els.orderDetailGrandTotal.textContent = formatPrice(grandTotal);
  } catch (error) {
    console.error(error);
    els.orderDetailItems.innerHTML = `
      <li class="py-3 text-sm text-[#8c2626]">Could not load line items for order #${escapeHtml(orderId)}.</li>
    `;
  }
}

function renderEmptyOrderDetail() {
  els.orderDetailTitle.textContent = "No order selected";
  els.orderDetailCustomer.textContent = "—";
  els.orderDetailMeta.textContent = "Adjust filters to inspect an order.";
  els.orderDetailStatus.className = "status-badge bg-[#ede8dd] text-[#57544c]";
  els.orderDetailStatus.textContent = "—";
  els.orderDetailItems.innerHTML = "";
  els.orderDetailTotal.textContent = "Rs. 0";
  els.orderDetailDelivery.textContent = "—";
  els.orderDetailGrandTotal.textContent = "Rs. 0";
}

// Event listeners
function bindEvents() {
  // Aisle cards click -> filter products
  els.categoriesList.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-category-id]");
    if (!btn) return;
    state.products.category_id = btn.dataset.categoryId ?? "";
    state.products.offset = 0;
    els.productCategoryFilter.value = state.products.category_id;
    renderCategoryCards();
    loadProducts();
  });

  // Product filters
  els.productsFilterForm.addEventListener("submit", (e) => e.preventDefault());

  els.productCategoryFilter.addEventListener("change", () => {
    state.products.category_id = els.productCategoryFilter.value;
    state.products.offset = 0;
    renderCategoryCards();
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

  // Grid / List view toggle
  function setView(view) {
    state.productsView = view;
    const isGrid = view === "grid";
    els.viewGridBtn.setAttribute("aria-pressed", String(isGrid));
    els.viewListBtn.setAttribute("aria-pressed", String(!isGrid));
    els.viewGridBtn.className = isGrid
      ? "px-2.5 h-full rounded-[8px] text-xs font-medium bg-[#fdfcf9] text-[#1a1916] shadow-2xs cursor-pointer transition-colors"
      : "px-2.5 h-full rounded-[8px] text-xs font-medium text-[#57544c] hover:text-[#1a1916] cursor-pointer transition-colors";
    els.viewListBtn.className = !isGrid
      ? "px-2.5 h-full rounded-[8px] text-xs font-medium bg-[#fdfcf9] text-[#1a1916] shadow-2xs cursor-pointer transition-colors"
      : "px-2.5 h-full rounded-[8px] text-xs font-medium text-[#57544c] hover:text-[#1a1916] cursor-pointer transition-colors";
    renderProducts(state.lastProducts);
  }

  els.viewGridBtn.addEventListener("click", () => setView("grid"));
  els.viewListBtn.addEventListener("click", () => setView("list"));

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

  // Clicking or pressing Enter on any order row loads its Dispatch Slip
  els.ordersTableBody.addEventListener("click", (event) => {
    const row = event.target.closest("tr[data-order-id]");
    if (!row) return;
    const orderId = Number(row.dataset.orderId);
    if (!Number.isNaN(orderId)) {
      loadOrderDetail(orderId);
    }
  });

  els.ordersTableBody.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("tr[data-order-id]");
    if (!row) return;
    event.preventDefault();
    const orderId = Number(row.dataset.orderId);
    if (!Number.isNaN(orderId)) {
      loadOrderDetail(orderId);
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
