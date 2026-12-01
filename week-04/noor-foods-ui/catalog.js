// ============================================================================
// CATALOG PAGE SCRIPT (catalog.js)
// ============================================================================
// Loads products from FastAPI with category, search, in-stock, Grid/List view,
// and pagination. Also reads `?category_id=` from the URL so links from
// `aisles.html` open pre-filtered to that aisle.
// ============================================================================

const PRODUCTS_PER_PAGE = 12;

const state = {
  categories: [],
  // WHY Map: Gives instant O(1) lookup from `product.category_id` -> aisle name.
  categoryNameById: new Map(),
  productsView: "grid",
  lastLoadedProducts: [],
  filters: {
    categoryId: "",
    searchText: "",
    inStockOnly: false,
    offset: 0,
  },
};

const dom = {
  filterForm: document.getElementById("products-filter-form"),
  activeSubtitle: document.getElementById("products-active-subtitle"),
  searchInput: document.getElementById("product-search"),
  categorySelect: document.getElementById("product-category-filter"),
  inStockCheckbox: document.getElementById("product-in-stock-filter"),
  viewGridButton: document.getElementById("view-grid-btn"),
  viewListButton: document.getElementById("view-list-btn"),
  productsGrid: document.getElementById("products-grid"),
  pageInfo: document.getElementById("products-page-info"),
  prevButton: document.getElementById("products-prev"),
  nextButton: document.getElementById("products-next"),
};

// Reads `?category_id=` from the page URL when coming from `aisles.html`.
function readInitialCategoryFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("category_id") ?? "";
}

// Keeps the browser URL in sync with the selected aisle without reloading the page.
function syncCategoryToUrl(categoryId) {
  const url = new URL(window.location.href);
  if (categoryId) {
    url.searchParams.set("category_id", categoryId);
  } else {
    url.searchParams.delete("category_id");
  }
  window.history.replaceState({}, "", url);
}

async function fetchCategoriesForDropdown() {
  const categories = await fetchJsonFromApi("/categories");
  state.categories = categories;
  state.categoryNameById = new Map(
    categories.map((category) => [category.category_id, category.name]),
  );

  dom.categorySelect.innerHTML = [
    `<option value="">All aisles</option>`,
    ...categories.map(
      (category) =>
        `<option value="${escapeHtml(category.category_id)}">${escapeHtml(category.name)}</option>`,
    ),
  ].join("");

  dom.categorySelect.value = state.filters.categoryId;
}

function renderActiveSubtitle() {
  const { categoryId, inStockOnly, searchText } = state.filters;
  const trimmedSearch = searchText.trim();

  let aisleLabel = "all aisles";
  if (categoryId) {
    aisleLabel = state.categoryNameById.get(Number(categoryId)) ?? `Aisle #${categoryId}`;
  }

  const parts = [`Showing ${aisleLabel}`];
  if (inStockOnly) {
    parts.push("in stock only");
  }
  if (trimmedSearch) {
    parts.push(`matching "${trimmedSearch}"`);
  }
  dom.activeSubtitle.textContent = parts.join(" · ");
}

async function fetchFilteredProducts() {
  renderActiveSubtitle();
  dom.productsGrid.innerHTML = `
    <div class="col-span-full py-12 text-center text-sm text-[#848075]">
      Loading catalog...
    </div>
  `;

  try {
    const queryParams = {
      limit: PRODUCTS_PER_PAGE,
      offset: state.filters.offset,
      category_id: state.filters.categoryId,
      search: state.filters.searchText.trim(),
      in_stock: state.filters.inStockOnly ? true : undefined,
    };

    const products = await fetchJsonFromApi("/products", queryParams);
    state.lastLoadedProducts = products;
    renderProducts(products);
  } catch (error) {
    console.error("Failed to fetch products:", error);
    dom.productsGrid.innerHTML = `
      <div class="col-span-full py-10 px-4 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/60 border border-[#8c2626]/20 rounded-2xl">
        Could not reach the API at <code class="font-mono-num">${escapeHtml(API_BASE_URL)}</code>. Start FastAPI and refresh.
      </div>
    `;
  }
}

function getStockBadge(product) {
  if (product.is_discontinued) {
    return { label: "Discontinued", dotClass: "bg-[#848075]", textClass: "text-[#848075]" };
  }
  if (product.stock_quantity === 0) {
    return { label: "Out of stock", dotClass: "bg-[#8c2626]", textClass: "text-[#8c2626]" };
  }
  if (product.stock_quantity <= 50) {
    return { label: `${product.stock_quantity} left`, dotClass: "bg-[#85520c]", textClass: "text-[#85520c]" };
  }
  return { label: `${product.stock_quantity} in stock`, dotClass: "bg-[#164e38]", textClass: "text-[#57544c]" };
}

function buildProductDisplayData(product) {
  const categoryName =
    state.categoryNameById.get(product.category_id) ?? `Aisle #${product.category_id}`;
  const brand = product.attributes?.brand;
  const size = product.attributes?.size;

  return {
    id: product.product_id,
    sku: product.sku,
    name: product.name,
    priceLabel: formatRupees(product.unit_price),
    metaLine: [categoryName, brand, size].filter(Boolean).map(escapeHtml).join(" · "),
    imageUrl: product.image_url ? `${API_BASE_URL}${product.image_url}` : PLACEHOLDER_IMAGE,
    imageAlt: product.image_alt || product.name,
    opacityClass: product.is_discontinued ? "opacity-75" : "",
    stock: getStockBadge(product),
  };
}

function renderGridCard(product) {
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
          <h2 class="text-[15px] font-medium text-[#1a1916] leading-snug">
            ${escapeHtml(item.name)}
          </h2>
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

function renderListCard(product) {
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
        <h2 class="mt-0.5 text-sm font-medium text-[#1a1916] truncate">
          ${escapeHtml(item.name)}
        </h2>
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

function updatePagination(returnedCount) {
  if (returnedCount === 0) {
    dom.pageInfo.textContent = "0 products";
    dom.prevButton.disabled = state.filters.offset === 0;
    dom.nextButton.disabled = true;
    return;
  }

  const start = state.filters.offset + 1;
  const end = state.filters.offset + returnedCount;
  dom.pageInfo.textContent = `Showing ${start}–${end}`;
  dom.prevButton.disabled = state.filters.offset === 0;
  dom.nextButton.disabled = returnedCount < PRODUCTS_PER_PAGE;
}

function renderProducts(products) {
  dom.productsGrid.className =
    state.productsView === "list"
      ? "grid grid-cols-1 md:grid-cols-2 gap-3"
      : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";

  if (products.length === 0) {
    dom.productsGrid.innerHTML = `
      <div class="col-span-full py-12 text-center text-sm text-[#848075] bg-[#fdfcf9] border border-[rgba(26,25,22,0.1)] rounded-2xl">
        No products match your current filters.
      </div>
    `;
    updatePagination(0);
    return;
  }

  const renderer = state.productsView === "list" ? renderListCard : renderGridCard;
  dom.productsGrid.innerHTML = products.map(renderer).join("");
  updatePagination(products.length);
}

function switchProductsView(viewMode) {
  state.productsView = viewMode;
  const isGrid = viewMode === "grid";

  const activeClasses =
    "px-2.5 h-full rounded-[8px] text-xs font-medium bg-[#fdfcf9] text-[#1a1916] shadow-2xs cursor-pointer transition-colors";
  const idleClasses =
    "px-2.5 h-full rounded-[8px] text-xs font-medium text-[#57544c] hover:text-[#1a1916] cursor-pointer transition-colors";

  dom.viewGridButton.setAttribute("aria-pressed", String(isGrid));
  dom.viewListButton.setAttribute("aria-pressed", String(!isGrid));
  dom.viewGridButton.className = isGrid ? activeClasses : idleClasses;
  dom.viewListButton.className = isGrid ? idleClasses : activeClasses;

  renderProducts(state.lastLoadedProducts);
}

function attachEventListeners() {
  dom.filterForm.addEventListener("submit", (event) => event.preventDefault());

  dom.categorySelect.addEventListener("change", () => {
    state.filters.categoryId = dom.categorySelect.value;
    state.filters.offset = 0;
    syncCategoryToUrl(state.filters.categoryId);
    fetchFilteredProducts();
  });

  dom.inStockCheckbox.addEventListener("change", () => {
    state.filters.inStockOnly = dom.inStockCheckbox.checked;
    state.filters.offset = 0;
    fetchFilteredProducts();
  });

  const handleSearchInput = debounce(() => {
    state.filters.searchText = dom.searchInput.value;
    state.filters.offset = 0;
    fetchFilteredProducts();
  }, 250);
  dom.searchInput.addEventListener("input", handleSearchInput);

  dom.viewGridButton.addEventListener("click", () => switchProductsView("grid"));
  dom.viewListButton.addEventListener("click", () => switchProductsView("list"));

  dom.prevButton.addEventListener("click", () => {
    state.filters.offset = Math.max(0, state.filters.offset - PRODUCTS_PER_PAGE);
    fetchFilteredProducts();
  });

  dom.nextButton.addEventListener("click", () => {
    state.filters.offset += PRODUCTS_PER_PAGE;
    fetchFilteredProducts();
  });
}

// ----------------------------------------------------------------------------
// ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Step 1 -> Read `?category_id=` from URL if navigated from `aisles.html`
// Step 2 -> Attach filter, view-toggle, and pagination listeners
// Step 3 -> Fetch `/categories` to fill dropdown & `categoryNameById` Map
// Step 4 -> Fetch filtered `/products` and render the catalog
// ----------------------------------------------------------------------------
async function init() {
  state.filters.categoryId = readInitialCategoryFromUrl();
  attachEventListeners();

  try {
    await fetchCategoriesForDropdown();
    renderApiStatusBadge(true, "API Connected");
    await fetchFilteredProducts();
  } catch (error) {
    console.error("Failed to initialize catalog page:", error);
    renderApiStatusBadge(false, "API Offline");
  }
}

init();
