// ============================================================================
// AISLES PAGE SCRIPT (aisles.js)
// ============================================================================
// Loads all grocery categories from FastAPI, counts how many products belong
// to each aisle, and links each aisle card to `./catalog.html?category_id=...`.
// ============================================================================

const state = {
  categories: [],
  // WHY Map: Stores `category_id -> productCount` for instant O(1) lookup
  // while rendering each aisle card.
  productCountByCategoryId: new Map(),
  searchText: "",
};

const dom = {
  aisleSearchInput: document.getElementById("aisle-search"),
  aislesCountLabel: document.getElementById("aisles-count-label"),
  aislesGrid: document.getElementById("aisles-grid"),
};

function countProductsPerCategory(products) {
  const counts = new Map();
  for (const product of products) {
    const previousCount = counts.get(product.category_id) ?? 0;
    counts.set(product.category_id, previousCount + 1);
  }
  return counts;
}

function renderAisleCard(category) {
  const count = state.productCountByCategoryId.get(category.category_id) ?? 0;
  const countLabel = count === 1 ? "1 product" : `${count} products`;
  const imageUrl = buildCategoryImageUrl(category.name);
  const catalogLink = `./catalog.html?category_id=${encodeURIComponent(category.category_id)}`;

  return `
    <a
      href="${catalogLink}"
      class="product-card p-3 flex flex-col justify-between gap-3 group"
    >
      <div class="space-y-3">
        <div class="relative aspect-[4/3] w-full rounded-[10px] overflow-hidden bg-[#ede8dd]">
          <img
            src="${escapeHtml(imageUrl)}"
            alt="${escapeHtml(category.name)}"
            loading="lazy"
            onerror="this.onerror=null;this.src='${escapeHtml(PLACEHOLDER_IMAGE)}';"
            class="w-full h-full object-cover"
          />
          <span class="absolute top-2.5 left-2.5 font-mono-num text-[11px] px-2 py-0.5 rounded-md bg-[#fdfcf9]/92 text-[#1a1916] border border-[rgba(26,25,22,0.1)]">
            Aisle #${escapeHtml(category.category_id)}
          </span>
        </div>

        <div class="px-1 flex items-baseline justify-between gap-2">
          <h2 class="text-base font-medium text-[#1a1916]">
            ${escapeHtml(category.name)}
          </h2>
          <span class="font-mono-num text-xs text-[#848075]">
            ${escapeHtml(countLabel)}
          </span>
        </div>
      </div>

      <div class="px-1 pt-2.5 border-t border-[rgba(26,25,22,0.08)] flex items-center justify-between text-xs font-medium text-[#164e38]">
        <span>Browse aisle</span>
        <span aria-hidden="true">&rarr;</span>
      </div>
    </a>
  `;
}

function renderAislesGrid() {
  const query = state.searchText.trim().toLowerCase();
  const visibleCategories = state.categories.filter((category) =>
    category.name.toLowerCase().includes(query),
  );

  dom.aislesCountLabel.textContent = `${visibleCategories.length} of ${state.categories.length} aisles`;

  if (visibleCategories.length === 0) {
    dom.aislesGrid.innerHTML = `
      <div class="col-span-full py-12 text-center text-sm text-[#848075] bg-[#fdfcf9] border border-[rgba(26,25,22,0.1)] rounded-2xl">
        No aisles match "${escapeHtml(state.searchText)}".
      </div>
    `;
    return;
  }

  dom.aislesGrid.innerHTML = visibleCategories.map(renderAisleCard).join("");
}

function attachEventListeners() {
  dom.aisleSearchInput.addEventListener("input", () => {
    state.searchText = dom.aisleSearchInput.value;
    renderAislesGrid();
  });
}

// ----------------------------------------------------------------------------
// ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Step 1 -> Attach search input listener
// Step 2 -> Fetch `/categories` and `/products?limit=100` in parallel
// Step 3 -> Count products per aisle and render the photographic aisle grid
// ----------------------------------------------------------------------------
async function init() {
  attachEventListeners();

  try {
    // WHY Promise.all: Categories and products do not depend on each other, so
    // fetching both at the same time cuts initial load time in half.
    const [categories, products] = await Promise.all([
      fetchJsonFromApi("/categories"),
      fetchJsonFromApi("/products", { limit: 100 }),
    ]);

    state.categories = categories;
    state.productCountByCategoryId = countProductsPerCategory(products);

    renderApiStatusBadge(true, "API Connected");
    renderAislesGrid();
  } catch (error) {
    console.error("Failed to load aisles:", error);
    renderApiStatusBadge(false, "API Offline");
    dom.aislesGrid.innerHTML = `
      <div class="col-span-full py-10 px-4 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/60 border border-[#8c2626]/20 rounded-2xl">
        Could not reach the API at <code class="font-mono-num">${escapeHtml(API_BASE_URL)}</code>. Start FastAPI and refresh.
      </div>
    `;
  }
}

init();
