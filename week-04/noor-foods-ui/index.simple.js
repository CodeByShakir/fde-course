const API_URL = "http://127.0.0.1:8000";
const PLACEHOLDER_IMG = `${API_URL}/static/images/categories/placeholder.jpg`;

// Simple app state
let categoryNames = {}; // Example: { 1: "Rice", 2: "Flour" }
let selectedCategoryId = "";
let productOffset = 0;
let productView = "grid"; // "grid" or "list"
let currentProducts = [];

let orderOffset = 0;
let selectedOrderId = null;

// Helper: fetch JSON from FastAPI
async function fetchJson(endpoint) {
  const response = await fetch(`${API_URL}${endpoint}`);
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json();
}

// Helper: format price as "Rs. 2,450"
function formatPrice(amount) {
  return "Rs. " + Number(amount || 0).toLocaleString("en-PK");
}

// Helper: format ISO date nicely
function formatDate(isoDate) {
  if (!isoDate) return "—";
  return new Date(isoDate).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// Helper: turn category name into image URL ("Cooking oil" -> "cooking-oil.jpg")
function getCategoryImage(name) {
  if (!name) return PLACEHOLDER_IMG;
  const slug = name.toLowerCase().replaceAll(" ", "-");
  return `${API_URL}/static/images/categories/${slug}.jpg`;
}

// ==========================================
// 1. CATEGORIES (GET /categories)
// ==========================================
async function loadCategories() {
  const categories = await fetchJson("/categories");

  // Save id -> name so products can show category names
  categoryNames = {};
  categories.forEach((cat) => {
    categoryNames[cat.category_id] = cat.name;
  });

  // Update counts
  document.getElementById("stat-categories").textContent = categories.length;
  document.getElementById("categories-count-label").textContent =
    `${categories.length} aisles`;

  // Fill the category dropdown in the Products section
  const dropdown = document.getElementById("product-category-filter");
  dropdown.innerHTML = `<option value="">All aisles</option>`;
  categories.forEach((cat) => {
    dropdown.innerHTML += `<option value="${cat.category_id}">${cat.name}</option>`;
  });
  dropdown.value = selectedCategoryId;

  // Render photographic aisle cards
  showCategoryCards(categories);
}

function showCategoryCards(categories) {
  const container = document.getElementById("categories-list");
  const allItems = [
    { category_id: "", name: "All aisles", img: PLACEHOLDER_IMG },
  ];

  categories.forEach((cat) => {
    allItems.push({
      category_id: String(cat.category_id),
      name: cat.name,
      img: getCategoryImage(cat.name),
    });
  });

  container.innerHTML = allItems
    .map((cat) => {
      const activeClass =
        cat.category_id === selectedCategoryId ? "is-active" : "";
      return `
        <button
          type="button"
          class="aisle-card ${activeClass} cursor-pointer flex flex-col gap-2"
          onclick="selectCategory('${cat.category_id}')"
        >
          <div class="aspect-[4/3] w-full rounded-[9px] overflow-hidden bg-[#ede8dd]">
            <img
              src="${cat.img}"
              alt="${cat.name}"
              onerror="this.src='${PLACEHOLDER_IMG}'"
              class="w-full h-full object-cover"
            />
          </div>
          <span class="px-1.5 pb-1 text-xs font-medium text-[#1a1916] truncate">${cat.name}</span>
        </button>
      `;
    })
    .join("");
}

function selectCategory(categoryId) {
  selectedCategoryId = categoryId;
  productOffset = 0;
  document.getElementById("product-category-filter").value = categoryId;
  loadCategories();
  loadProducts();
}

// ==========================================
// 2. PRODUCTS (GET /products)
// ==========================================
async function loadProducts() {
  const search = document.getElementById("product-search").value.trim();
  const inStockOnly = document.getElementById(
    "product-in-stock-filter",
  ).checked;

  // Build query parameters
  const params = new URLSearchParams({ limit: 12, offset: productOffset });
  if (selectedCategoryId) params.set("category_id", selectedCategoryId);
  if (search) params.set("search", search);
  if (inStockOnly) params.set("in_stock", "true");

  // Update subtitle
  const aisleLabel = selectedCategoryId
    ? categoryNames[selectedCategoryId]
    : "all aisles";
  document.getElementById("products-active-subtitle").textContent =
    `Showing ${aisleLabel}`;

  // Fetch and render
  currentProducts = await fetchJson(`/products?${params}`);
  showProducts(currentProducts);
}

function showProducts(products) {
  const grid = document.getElementById("products-grid");
  document.getElementById("stat-products").textContent = products.length;

  // Switch Grid vs List columns
  grid.className =
    productView === "list"
      ? "grid grid-cols-1 md:grid-cols-2 gap-3"
      : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";

  if (products.length === 0) {
    grid.innerHTML = `<p class="col-span-full py-10 text-center text-sm text-[#848075]">No products found.</p>`;
  } else {
    grid.innerHTML = products
      .map((p) => {
        const imgSrc = p.image_url
          ? `${API_URL}${p.image_url}`
          : PLACEHOLDER_IMG;
        const category = categoryNames[p.category_id] || "";
        const stockText = p.is_discontinued
          ? "Discontinued"
          : p.stock_quantity === 0
            ? "Out of stock"
            : `${p.stock_quantity} in stock`;

        if (productView === "list") {
          return `
            <article class="product-card p-3 flex items-center gap-4">
              <img src="${imgSrc}" alt="${p.image_alt || p.name}" onerror="this.src='${PLACEHOLDER_IMG}'"
                class="w-24 aspect-[4/3] rounded-[10px] object-cover bg-[#ede8dd] shrink-0" />
              <div class="min-w-0 flex-1">
                <p class="text-xs font-mono-num text-[#848075]">${p.sku} · ${category}</p>
                <h3 class="text-sm font-medium text-[#1a1916] truncate">${p.name}</h3>
                <div class="mt-1 flex justify-between text-xs">
                  <span class="font-mono-num font-medium text-[#1a1916]">${formatPrice(p.unit_price)}</span>
                  <span class="text-[#57544c]">${stockText}</span>
                </div>
              </div>
            </article>
          `;
        }

        return `
          <article class="product-card p-3 flex flex-col justify-between gap-3">
            <div class="space-y-3">
              <div class="relative aspect-[4/3] rounded-[10px] overflow-hidden bg-[#ede8dd]">
                <img src="${imgSrc}" alt="${p.image_alt || p.name}" onerror="this.src='${PLACEHOLDER_IMG}'"
                  class="w-full h-full object-cover" />
                <span class="absolute top-2.5 left-2.5 font-mono-num text-[11px] px-2 py-0.5 rounded-md bg-[#fdfcf9]/90 text-[#1a1916]">
                  ${p.sku}
                </span>
              </div>
              <div class="px-1">
                <p class="text-xs text-[#848075]">${category}</p>
                <h3 class="text-[15px] font-medium text-[#1a1916] leading-snug">${p.name}</h3>
              </div>
            </div>
            <div class="px-1 pt-3 border-t border-[rgba(26,25,22,0.08)] flex items-baseline justify-between">
              <span class="font-mono-num text-base font-medium text-[#1a1916]">${formatPrice(p.unit_price)}</span>
              <span class="text-xs text-[#57544c]">${stockText}</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // Update pagination info & buttons
  document.getElementById("products-page-info").textContent =
    products.length > 0
      ? `Showing ${productOffset + 1}–${productOffset + products.length}`
      : "0 products";
  document.getElementById("products-prev").disabled = productOffset === 0;
  document.getElementById("products-next").disabled = products.length < 12;
}

// ==========================================
// 3. ORDERS (GET /orders)
// ==========================================
async function loadOrders() {
  const status = document.getElementById("order-status-filter").value;
  const city = document.getElementById("order-city-filter").value.trim();
  const customerId = document
    .getElementById("order-customer-filter")
    .value.trim();

  const params = new URLSearchParams({ limit: 10, offset: orderOffset });
  if (status) params.set("status", status);
  if (city) params.set("city", city);
  if (customerId) params.set("customer_id", customerId);

  const orders = await fetchJson(`/orders?${params}`);
  showOrders(orders);

  // Automatically show the first order in the Dispatch Slip
  if (orders.length > 0) {
    loadOrderDetail(orders[0].order_id);
  }
}

function showOrders(orders) {
  const tbody = document.getElementById("orders-table-body");
  document.getElementById("stat-orders").textContent = orders.length;

  if (orders.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-10 text-center text-sm text-[#848075]">No orders found.</td></tr>`;
  } else {
    tbody.innerHTML = orders
      .map((order) => {
        const feeText =
          Number(order.delivery_fee) === 0
            ? "Free"
            : formatPrice(order.delivery_fee);
        const statusText = order.status.replaceAll("_", " ");
        const selectedClass =
          order.order_id === selectedOrderId ? "is-selected" : "";

        return `
          <tr class="order-row ${selectedClass}" onclick="loadOrderDetail(${order.order_id})">
            <td class="py-3.5 px-4 font-mono-num text-xs font-medium">#${order.order_id}</td>
            <td class="py-3.5 px-4">
              <span class="font-medium block">${order.customer_name}</span>
              <span class="font-mono-num text-[11px] text-[#848075]">#${order.customer_id}</span>
            </td>
            <td class="py-3.5 px-4">
              <span class="status-badge status-${order.status}">${statusText}</span>
            </td>
            <td class="py-3.5 px-4 font-mono-num text-xs text-[#57544c]">${formatDate(order.ordered_at)}</td>
            <td class="py-3.5 px-4 text-right font-mono-num text-xs font-medium">${feeText}</td>
          </tr>
        `;
      })
      .join("");
  }

  document.getElementById("orders-page-info").textContent =
    orders.length > 0
      ? `Showing ${orderOffset + 1}–${orderOffset + orders.length}`
      : "0 orders";
  document.getElementById("orders-prev").disabled = orderOffset === 0;
  document.getElementById("orders-next").disabled = orders.length < 10;
}

// ==========================================
// 4. ORDER DETAIL SLIP (GET /orders/{id})
// ==========================================
async function loadOrderDetail(orderId) {
  selectedOrderId = orderId;
  const order = await fetchJson(`/orders/${orderId}`);

  const deliveryFee = Number(order.delivery_fee || 0);
  const itemsTotal = Number(order.items_total || 0);

  document.getElementById("order-detail-title").textContent =
    `Order #${order.order_id}`;
  document.getElementById("order-detail-customer").textContent =
    `${order.customer_name} (#${order.customer_id})`;
  document.getElementById("order-detail-meta").textContent =
    `Ordered ${formatDate(order.ordered_at)}`;

  const statusBadge = document.getElementById("order-detail-status");
  statusBadge.className = `status-badge status-${order.status}`;
  statusBadge.textContent = order.status.replaceAll("_", " ");

  document.getElementById("order-detail-items").innerHTML = order.items
    .map(
      (item) => `
        <li class="py-2.5 flex justify-between gap-4">
          <div>
            <p class="font-medium text-[#1a1916]">${item.product_name}</p>
            <p class="font-mono-num text-xs text-[#848075]">${item.quantity} × ${formatPrice(item.unit_price)}</p>
          </div>
          <p class="font-mono-num text-sm font-medium">${formatPrice(item.line_total)}</p>
        </li>
      `,
    )
    .join("");

  document.getElementById("order-detail-total").textContent =
    formatPrice(itemsTotal);
  document.getElementById("order-detail-delivery").textContent =
    deliveryFee === 0 ? "Free" : formatPrice(deliveryFee);
  document.getElementById("order-detail-grand-total").textContent = formatPrice(
    itemsTotal + deliveryFee,
  );
}

// ==========================================
// 5. BUTTON & FILTER EVENTS
// ==========================================
document
  .getElementById("product-category-filter")
  .addEventListener("change", (e) => {
    selectCategory(e.target.value);
  });

document
  .getElementById("product-in-stock-filter")
  .addEventListener("change", () => {
    productOffset = 0;
    loadProducts();
  });

document.getElementById("product-search").addEventListener("input", () => {
  productOffset = 0;
  loadProducts();
});

document.getElementById("view-grid-btn").addEventListener("click", () => {
  productView = "grid";
  showProducts(currentProducts);
});

document.getElementById("view-list-btn").addEventListener("click", () => {
  productView = "list";
  showProducts(currentProducts);
});

document.getElementById("products-prev").addEventListener("click", () => {
  productOffset = Math.max(0, productOffset - 12);
  loadProducts();
});

document.getElementById("products-next").addEventListener("click", () => {
  productOffset += 12;
  loadProducts();
});

document
  .getElementById("order-status-filter")
  .addEventListener("change", () => {
    orderOffset = 0;
    loadOrders();
  });

document.getElementById("order-city-filter").addEventListener("input", () => {
  orderOffset = 0;
  loadOrders();
});

document
  .getElementById("order-customer-filter")
  .addEventListener("input", () => {
    orderOffset = 0;
    loadOrders();
  });

document.getElementById("orders-prev").addEventListener("click", () => {
  orderOffset = Math.max(0, orderOffset - 10);
  loadOrders();
});

document.getElementById("orders-next").addEventListener("click", () => {
  orderOffset += 10;
  loadOrders();
});

// ==========================================
// 6. START THE APP
// ==========================================
async function startApp() {
  try {
    await loadCategories();
    document.getElementById("api-status").innerHTML = `
      <span class="w-2 h-2 rounded-full bg-[#164e38]"></span>
      <span>API Connected</span>
    `;
    await loadProducts();
    await loadOrders();
  } catch (error) {
    console.error(error);
    document.getElementById("api-status").innerHTML = `
      <span class="w-2 h-2 rounded-full bg-[#8c2626]"></span>
      <span>API Offline</span>
    `;
  }
}

startApp();
