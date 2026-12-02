// ============================================================================
// AISLES PAGE SCRIPT — FULL CATEGORY CRUD (aisles.js)
// ============================================================================
// Supports Create (`POST /categories`), Read (`GET /categories`),
// Update (`PATCH /categories/{id}`), and Delete (`DELETE /categories/{id}`),
// plus live product counts per aisle and links into `./catalog.html`.
// ============================================================================

const state = {
  categories: [],
  // WHY Map: Stores `category_id -> productCount` for instant O(1) lookup
  // while rendering each aisle card.
  productCountByCategoryId: new Map(),
  searchText: "",
  // When `editingCategoryId` is null, the form creates a new aisle (`POST`).
  // When set to a number, the form renames that aisle (`PATCH`).
  editingCategoryId: null,
  isFormOpen: false,
  isSubmitting: false,
};

const dom = {
  aisleSearchInput: document.getElementById("aisle-search"),
  aislesCountLabel: document.getElementById("aisles-count-label"),
  aislesGrid: document.getElementById("aisles-grid"),
  pageFeedback: document.getElementById("aisles-page-feedback"),

  toggleFormButton: document.getElementById("toggle-aisle-form-btn"),
  cancelFormButton: document.getElementById("cancel-aisle-form-btn"),
  formPanel: document.getElementById("aisle-form-panel"),
  formEndpointLabel: document.getElementById("aisle-form-endpoint"),
  formHeading: document.getElementById("aisle-form-heading"),
  form: document.getElementById("aisle-form"),
  nameInput: document.getElementById("aisle-name-input"),
  submitButton: document.getElementById("submit-aisle-form-btn"),
};

// ----------------------------------------------------------------------------
// DATA HELPERS
// ----------------------------------------------------------------------------

function countProductsPerCategory(products) {
  const counts = new Map();
  for (const product of products) {
    const previousCount = counts.get(product.category_id) ?? 0;
    counts.set(product.category_id, previousCount + 1);
  }
  return counts;
}

// ----------------------------------------------------------------------------
// RENDER FUNCTIONS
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

function renderAisleCard(category) {
  const count = state.productCountByCategoryId.get(category.category_id) ?? 0;
  const countLabel = count === 1 ? "1 product" : `${count} products`;
  const imageUrl = buildCategoryImageUrl(category.name);
  const catalogLink = `./catalog.html?category_id=${encodeURIComponent(category.category_id)}`;

  return `
    <article
      data-category-card="${escapeHtml(category.category_id)}"
      class="product-card p-3 flex flex-col justify-between gap-3"
    >
      <div class="space-y-3">
        <a
          href="${catalogLink}"
          class="block relative aspect-[4/3] w-full rounded-[10px] overflow-hidden bg-[#ede8dd]"
        >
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
        </a>

        <div class="px-1 flex items-baseline justify-between gap-2">
          <h2 class="text-base font-medium text-[#1a1916]">
            ${escapeHtml(category.name)}
          </h2>
          <span class="font-mono-num text-xs text-[#848075]">
            ${escapeHtml(countLabel)}
          </span>
        </div>
      </div>

      <div class="px-1 pt-2.5 border-t border-[rgba(26,25,22,0.08)] flex items-center justify-between gap-2">
        <a
          href="${catalogLink}"
          class="text-xs font-medium text-[#164e38] hover:underline"
        >
          Browse aisle &rarr;
        </a>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            data-edit-category="${escapeHtml(category.category_id)}"
            class="px-2.5 py-1 rounded-md text-xs font-medium text-[#57544c] hover:text-[#1a1916] hover:bg-[#ede8dd] cursor-pointer transition-colors"
          >
            Edit
          </button>
          <button
            type="button"
            data-delete-category="${escapeHtml(category.category_id)}"
            class="px-2.5 py-1 rounded-md text-xs font-medium text-[#8c2626] hover:bg-[#f6e2e2] cursor-pointer transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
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

// ----------------------------------------------------------------------------
// FORM MODE & CRUD HANDLERS
// ----------------------------------------------------------------------------

function openCreateAisleForm() {
  state.editingCategoryId = null;
  state.isFormOpen = true;
  dom.form.reset();

  dom.formEndpointLabel.textContent = "POST /categories";
  dom.formHeading.textContent = "Add a new grocery aisle";
  dom.submitButton.textContent = "Create aisle";

  dom.formPanel.hidden = false;
  dom.toggleFormButton.setAttribute("aria-expanded", "true");
  dom.nameInput.focus();
}

function openEditAisleForm(category) {
  state.editingCategoryId = category.category_id;
  state.isFormOpen = true;

  dom.formEndpointLabel.textContent = `PATCH /categories/${category.category_id}`;
  dom.formHeading.textContent = `Rename aisle #${category.category_id}`;
  dom.submitButton.textContent = "Save changes";
  dom.nameInput.value = category.name;

  dom.formPanel.hidden = false;
  dom.toggleFormButton.setAttribute("aria-expanded", "true");
  dom.formPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  dom.nameInput.focus();
}

function closeAisleForm() {
  state.editingCategoryId = null;
  state.isFormOpen = false;
  dom.form.reset();
  dom.formPanel.hidden = true;
  dom.toggleFormButton.setAttribute("aria-expanded", "false");
}

function setSubmittingState(isSubmitting) {
  state.isSubmitting = isSubmitting;
  dom.submitButton.disabled = isSubmitting;
  if (isSubmitting) {
    dom.submitButton.textContent = "Saving...";
  } else if (state.editingCategoryId !== null) {
    dom.submitButton.textContent = "Save changes";
  } else {
    dom.submitButton.textContent = "Create aisle";
  }
}

async function handleAisleFormSubmit(event) {
  event.preventDefault();
  if (state.isSubmitting) {
    return;
  }

  const trimmedName = dom.nameInput.value.trim();
  if (trimmedName.length < 2) {
    renderFeedbackBanner("error", "Aisle name must be at least 2 characters.");
    return;
  }

  setSubmittingState(true);
  clearFeedbackBanner();

  try {
    if (state.editingCategoryId === null) {
      const created = await sendJsonToApi("/categories", "POST", {
        name: trimmedName,
      });
      state.categories.push(created);
      closeAisleForm();
      renderAislesGrid();
      renderFeedbackBanner(
        "success",
        `Created "${created.name}" (Aisle #${created.category_id}).`,
      );
    } else {
      const categoryId = state.editingCategoryId;
      const updated = await sendJsonToApi(`/categories/${categoryId}`, "PATCH", {
        name: trimmedName,
      });
      state.categories = state.categories.map((cat) =>
        cat.category_id === categoryId ? updated : cat,
      );
      closeAisleForm();
      renderAislesGrid();
      renderFeedbackBanner(
        "success",
        `Renamed aisle #${updated.category_id} to "${updated.name}".`,
      );
    }
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  } finally {
    setSubmittingState(false);
  }
}

async function handleDeleteCategory(categoryId) {
  const category = state.categories.find((cat) => cat.category_id === categoryId);
  if (!category) {
    return;
  }

  const productCount = state.productCountByCategoryId.get(categoryId) ?? 0;
  if (productCount > 0) {
    renderFeedbackBanner(
      "error",
      `Cannot delete "${category.name}" while ${productCount} product(s) still belong to it. Move or delete those products first.`,
    );
    return;
  }

  const confirmed = window.confirm(
    `Delete aisle "${category.name}" (#${category.category_id})?`,
  );
  if (!confirmed) {
    return;
  }

  clearFeedbackBanner();
  try {
    await sendJsonToApi(`/categories/${categoryId}`, "DELETE");
    state.categories = state.categories.filter(
      (cat) => cat.category_id !== categoryId,
    );
    if (state.editingCategoryId === categoryId) {
      closeAisleForm();
    }
    renderAislesGrid();
    renderFeedbackBanner("success", `Deleted aisle "${category.name}".`);
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  }
}

// ----------------------------------------------------------------------------
// EVENT LISTENERS
// ----------------------------------------------------------------------------

function attachEventListeners() {
  dom.aisleSearchInput.addEventListener("input", () => {
    state.searchText = dom.aisleSearchInput.value;
    renderAislesGrid();
  });

  dom.toggleFormButton.addEventListener("click", () => {
    if (state.isFormOpen && state.editingCategoryId === null) {
      closeAisleForm();
    } else {
      openCreateAisleForm();
    }
  });

  dom.cancelFormButton.addEventListener("click", closeAisleForm);
  dom.form.addEventListener("submit", handleAisleFormSubmit);

  // WHY Event Delegation: One click listener on `#aisles-grid` handles Edit and
  // Delete buttons across all dynamically rendered aisle cards.
  dom.aislesGrid.addEventListener("click", (event) => {
    const editButton = event.target.closest("button[data-edit-category]");
    if (editButton) {
      const categoryId = Number(editButton.dataset.editCategory);
      const category = state.categories.find(
        (cat) => cat.category_id === categoryId,
      );
      if (category) {
        clearFeedbackBanner();
        openEditAisleForm(category);
      }
      return;
    }

    const deleteButton = event.target.closest("button[data-delete-category]");
    if (deleteButton) {
      const categoryId = Number(deleteButton.dataset.deleteCategory);
      handleDeleteCategory(categoryId);
    }
  });
}

// ----------------------------------------------------------------------------
// ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Step 1 -> Attach search, Create/Edit form, and delegated card action listeners
// Step 2 -> Fetch `/categories` and `/products?limit=100` in parallel
// Step 3 -> Count products per aisle and render the aisle directory
// ----------------------------------------------------------------------------
async function init() {
  attachEventListeners();

  try {
    // WHY Promise.all: Categories and products do not depend on each other, so
    // fetching both concurrently halves initial load latency.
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
