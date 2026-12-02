// ============================================================================
// CATALOG PAGE SCRIPT — FULL PRODUCT CRUD (catalog.js)
// ============================================================================
// Supports Create (`POST /products`), Read (`GET /products`),
// Update (`PATCH /products/{id}`), and Delete (`DELETE /products/{id}`),
// plus aisle/search/in-stock filters, Grid/List view, and URL query sync.
// ============================================================================

const PRODUCTS_PER_PAGE = 12;

const state = {
  categories: [],
  suppliers: [],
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
  // `editingProduct` is null in Create mode, or holds the product object in Edit mode.
  editingProduct: null,
  isFormOpen: false,
  isSubmitting: false,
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

  pageFeedback: document.getElementById("catalog-page-feedback"),
  toggleFormButton: document.getElementById("toggle-product-form-btn"),
  cancelFormButton: document.getElementById("cancel-product-form-btn"),
  formPanel: document.getElementById("product-form-panel"),
  formEndpointLabel: document.getElementById("product-form-endpoint"),
  formHeading: document.getElementById("product-form-heading"),
  productForm: document.getElementById("product-form"),
  nameInput: document.getElementById("product-name-input"),
  skuInput: document.getElementById("product-sku-input"),
  aisleInput: document.getElementById("product-aisle-input"),
  supplierInput: document.getElementById("product-supplier-input"),
  priceInput: document.getElementById("product-price-input"),
  stockInput: document.getElementById("product-stock-input"),
  brandInput: document.getElementById("product-brand-input"),
  sizeInput: document.getElementById("product-size-input"),
  discontinuedInput: document.getElementById("product-discontinued-input"),
  submitButton: document.getElementById("submit-product-form-btn"),
};

// ----------------------------------------------------------------------------
// URL & LOOKUP HELPERS
// ----------------------------------------------------------------------------

function readInitialCategoryFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("category_id") ?? "";
}

function syncCategoryToUrl(categoryId) {
  const url = new URL(window.location.href);
  if (categoryId) {
    url.searchParams.set("category_id", categoryId);
  } else {
    url.searchParams.delete("category_id");
  }
  window.history.replaceState({}, "", url);
}

async function fetchCategoriesAndSuppliers() {
  // WHY Promise.all: Categories and suppliers are independent lookup lists, so
  // fetching both concurrently prepares all dropdowns in a single round-trip.
  const [categories, suppliers] = await Promise.all([
    fetchJsonFromApi("/categories"),
    fetchJsonFromApi("/suppliers"),
  ]);

  state.categories = categories;
  state.suppliers = suppliers;
  state.categoryNameById = new Map(
    categories.map((category) => [category.category_id, category.name]),
  );

  renderDropdownOptions();
}

function renderDropdownOptions() {
  const categoryOptions = state.categories
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat.category_id)}">${escapeHtml(cat.name)}</option>`,
    )
    .join("");

  dom.categorySelect.innerHTML = `<option value="">All aisles</option>${categoryOptions}`;
  dom.categorySelect.value = state.filters.categoryId;

  dom.aisleInput.innerHTML = categoryOptions;
  dom.supplierInput.innerHTML = state.suppliers
    .map(
      (sup) =>
        `<option value="${escapeHtml(sup.supplier_id)}">${escapeHtml(sup.name)}</option>`,
    )
    .join("");
}

// ----------------------------------------------------------------------------
// FEEDBACK BANNER
// ----------------------------------------------------------------------------

function renderFeedbackBanner(type, message) {
  const styleClasses =
    type === "error"
      ? "bg-[#f6e2e2] text-[#8c2626] border border-[#8c2626]/20"
      : "bg-[#e8f0eb] text-[#164e38] border border-[#164e38]/20";

  dom.pageFeedback.className = `text-xs font-medium px-4 py-2.5 rounded-[10px] ${styleClasses}`;
  dom.pageFeedback.textContent = message;
  dom.pageFeedback.hidden = false;
}

function clearFeedbackBanner() {
  dom.pageFeedback.hidden = true;
  dom.pageFeedback.textContent = "";
}

// ----------------------------------------------------------------------------
// FETCH & RENDER PRODUCTS
// ----------------------------------------------------------------------------

function renderActiveSubtitle() {
  const { categoryId, inStockOnly, searchText } = state.filters;
  const trimmedSearch = searchText.trim();

  let aisleLabel = "all aisles";
  if (categoryId) {
    aisleLabel =
      state.categoryNameById.get(Number(categoryId)) ?? `Aisle #${categoryId}`;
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

function renderCardActions(productId) {
  return `
    <div class="flex items-center gap-1.5">
      <button
        type="button"
        data-edit-product="${escapeHtml(productId)}"
        class="px-2.5 py-1 rounded-md text-xs font-medium text-[#57544c] hover:text-[#1a1916] hover:bg-[#ede8dd] cursor-pointer transition-colors"
      >
        Edit
      </button>
      <button
        type="button"
        data-delete-product="${escapeHtml(productId)}"
        class="px-2.5 py-1 rounded-md text-xs font-medium text-[#8c2626] hover:bg-[#f6e2e2] cursor-pointer transition-colors"
      >
        Delete
      </button>
    </div>
  `;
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

      <div class="px-1 pt-3 border-t border-[rgba(26,25,22,0.08)] space-y-2.5">
        <div class="flex items-baseline justify-between gap-2">
          <p class="font-mono-num text-base font-medium text-[#1a1916]">
            ${escapeHtml(item.priceLabel)}
          </p>
          <span class="inline-flex items-center gap-1.5 text-xs ${item.stock.textClass}">
            <span class="w-1.5 h-1.5 rounded-full ${item.stock.dotClass}" aria-hidden="true"></span>
            <span class="tabular-nums">${escapeHtml(item.stock.label)}</span>
          </span>
        </div>

        <div class="flex items-center justify-end pt-1 border-t border-[rgba(26,25,22,0.06)]">
          ${renderCardActions(item.id)}
        </div>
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
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-[11px] font-mono-num text-[#848075] min-w-0">
            <span>${escapeHtml(item.sku)}</span>
            <span>&middot;</span>
            <span class="truncate font-sans">${item.metaLine}</span>
          </div>
          ${renderCardActions(item.id)}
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

// ----------------------------------------------------------------------------
// PRODUCT CREATE / EDIT / DELETE HANDLERS
// ----------------------------------------------------------------------------

function openCreateProductForm() {
  state.editingProduct = null;
  state.isFormOpen = true;
  dom.productForm.reset();

  dom.skuInput.disabled = false;
  dom.stockInput.value = "0";
  if (state.filters.categoryId) {
    dom.aisleInput.value = state.filters.categoryId;
  }

  dom.formEndpointLabel.textContent = "POST /products";
  dom.formHeading.textContent = "Add a new product";
  dom.submitButton.textContent = "Create product";

  dom.formPanel.hidden = false;
  dom.toggleFormButton.setAttribute("aria-expanded", "true");
  dom.nameInput.focus();
}

function openEditProductForm(product) {
  state.editingProduct = product;
  state.isFormOpen = true;

  dom.nameInput.value = product.name;
  dom.skuInput.value = product.sku;
  // WHY disabled on Edit: SKU is a permanent warehouse identifier and is not
  // part of `ProductUpdate` in FastAPI.
  dom.skuInput.disabled = true;
  dom.aisleInput.value = String(product.category_id);
  dom.supplierInput.value = String(product.supplier_id);
  dom.priceInput.value = String(product.unit_price);
  dom.stockInput.value = String(product.stock_quantity);
  dom.brandInput.value = product.attributes?.brand ?? "";
  dom.sizeInput.value = product.attributes?.size ?? "";
  dom.discontinuedInput.checked = Boolean(product.is_discontinued);

  dom.formEndpointLabel.textContent = `PATCH /products/${product.product_id}`;
  dom.formHeading.textContent = `Edit ${product.sku}`;
  dom.submitButton.textContent = "Save changes";

  dom.formPanel.hidden = false;
  dom.toggleFormButton.setAttribute("aria-expanded", "true");
  dom.formPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  dom.nameInput.focus();
}

function closeProductForm() {
  state.editingProduct = null;
  state.isFormOpen = false;
  dom.productForm.reset();
  dom.skuInput.disabled = false;
  dom.formPanel.hidden = true;
  dom.toggleFormButton.setAttribute("aria-expanded", "false");
}

function setSubmittingState(isSubmitting) {
  state.isSubmitting = isSubmitting;
  dom.submitButton.disabled = isSubmitting;
  if (isSubmitting) {
    dom.submitButton.textContent = "Saving...";
  } else if (state.editingProduct !== null) {
    dom.submitButton.textContent = "Save changes";
  } else {
    dom.submitButton.textContent = "Create product";
  }
}

function buildAttributesPayload() {
  // WHY spread existing attributes: Preserves extra JSONB keys (like `grain` or
  // `aged_months` from seed data) when editing `brand` and `size`.
  const baseAttributes = { ...(state.editingProduct?.attributes ?? {}) };
  const brand = dom.brandInput.value.trim();
  const size = dom.sizeInput.value.trim();

  if (brand) {
    baseAttributes.brand = brand;
  } else {
    delete baseAttributes.brand;
  }

  if (size) {
    baseAttributes.size = size;
  } else {
    delete baseAttributes.size;
  }

  return baseAttributes;
}

async function handleProductFormSubmit(event) {
  event.preventDefault();
  if (state.isSubmitting) {
    return;
  }

  const categoryId = Number(dom.aisleInput.value);
  const categoryName = state.categoryNameById.get(categoryId) ?? "";
  const categorySlug = categoryName.trim().toLowerCase().replaceAll(" ", "-");
  const defaultImagePath = categorySlug
    ? `/static/images/categories/${categorySlug}.jpg`
    : null;

  const basePayload = {
    name: dom.nameInput.value.trim(),
    category_id: categoryId,
    supplier_id: Number(dom.supplierInput.value),
    unit_price: Number(dom.priceInput.value),
    stock_quantity: Number(dom.stockInput.value),
    is_discontinued: dom.discontinuedInput.checked,
    attributes: buildAttributesPayload(),
    image_url: defaultImagePath,
    image_alt: dom.nameInput.value.trim(),
  };

  setSubmittingState(true);
  clearFeedbackBanner();

  try {
    if (state.editingProduct === null) {
      const createPayload = {
        ...basePayload,
        sku: dom.skuInput.value.trim().toUpperCase(),
      };
      const created = await sendJsonToApi("/products", "POST", createPayload);
      closeProductForm();
      await fetchFilteredProducts();
      renderFeedbackBanner(
        "success",
        `Created product "${created.name}" (${created.sku}).`,
      );
    } else {
      const productId = state.editingProduct.product_id;
      const updated = await sendJsonToApi(
        `/products/${productId}`,
        "PATCH",
        basePayload,
      );
      closeProductForm();
      await fetchFilteredProducts();
      renderFeedbackBanner(
        "success",
        `Updated product "${updated.name}" (${updated.sku}).`,
      );
    }
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  } finally {
    setSubmittingState(false);
  }
}

async function handleDeleteProduct(productId) {
  const product = state.lastLoadedProducts.find(
    (item) => item.product_id === productId,
  );
  if (!product) {
    return;
  }

  const confirmed = window.confirm(
    `Delete product "${product.name}" (${product.sku})?`,
  );
  if (!confirmed) {
    return;
  }

  clearFeedbackBanner();
  try {
    await sendJsonToApi(`/products/${productId}`, "DELETE");
    if (state.editingProduct?.product_id === productId) {
      closeProductForm();
    }
    await fetchFilteredProducts();
    renderFeedbackBanner(
      "success",
      `Deleted product "${product.name}" (${product.sku}).`,
    );
  } catch (error) {
    renderFeedbackBanner(
      "error",
      `${error.message} (Tip: products with past orders cannot be deleted — use Edit to mark them Discontinued instead.)`,
    );
  }
}

// ----------------------------------------------------------------------------
// EVENT LISTENERS
// ----------------------------------------------------------------------------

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

  dom.toggleFormButton.addEventListener("click", () => {
    if (state.isFormOpen && state.editingProduct === null) {
      closeProductForm();
    } else {
      openCreateProductForm();
    }
  });

  dom.cancelFormButton.addEventListener("click", closeProductForm);
  dom.productForm.addEventListener("submit", handleProductFormSubmit);

  // WHY Event Delegation: One click listener on `#products-grid` handles Edit
  // and Delete buttons across all dynamically rendered cards in both Grid & List views.
  dom.productsGrid.addEventListener("click", (event) => {
    const editButton = event.target.closest("button[data-edit-product]");
    if (editButton) {
      const productId = Number(editButton.dataset.editProduct);
      const product = state.lastLoadedProducts.find(
        (item) => item.product_id === productId,
      );
      if (product) {
        clearFeedbackBanner();
        openEditProductForm(product);
      }
      return;
    }

    const deleteButton = event.target.closest("button[data-delete-product]");
    if (deleteButton) {
      const productId = Number(deleteButton.dataset.deleteProduct);
      handleDeleteProduct(productId);
    }
  });
}

// ----------------------------------------------------------------------------
// ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Step 1 -> Read `?category_id=` from URL if navigated from `aisles.html`
// Step 2 -> Attach filter, view-toggle, pagination, and CRUD form listeners
// Step 3 -> Fetch `/categories` and `/suppliers` in parallel for dropdowns
// Step 4 -> Fetch filtered `/products` and render the catalog
// ----------------------------------------------------------------------------
async function init() {
  state.filters.categoryId = readInitialCategoryFromUrl();
  attachEventListeners();

  try {
    await fetchCategoriesAndSuppliers();
    renderApiStatusBadge(true, "API Connected");
    await fetchFilteredProducts();
  } catch (error) {
    console.error("Failed to initialize catalog page:", error);
    renderApiStatusBadge(false, "API Offline");
  }
}

init();
