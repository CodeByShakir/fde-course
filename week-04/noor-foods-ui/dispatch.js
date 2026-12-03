// ============================================================================
// DISPATCH PAGE SCRIPT — FULL ORDER CRUD (dispatch.js)
// ============================================================================
// Supports Create (`POST /orders`), Read (`GET /orders` & `GET /orders/{id}`),
// Update (`PATCH /orders/{id}`), and Delete (`DELETE /orders/{id}`).
// ============================================================================

const ORDERS_PER_PAGE = 15;
const FREE_DELIVERY_THRESHOLD = 2500;
const STANDARD_DELIVERY_FEE = 150;

const state = {
  status: "",
  city: "",
  customerId: "",
  offset: 0,
  selectedOrderId: null,
  selectedOrderDetail: null,

  // Catalog products loaded once so the "Place a new order" builder can show
  // real product names and calculate live subtotals.
  products: [],
  // WHY Map: Instant O(1) price lookup (`productById.get(id)`) when computing
  // the live estimated total inside the order item builder.
  productById: new Map(),
  draftItems: [],
  isCreateOpen: false,
  isSubmittingCreate: false,
  isSubmittingUpdate: false,
};

const dom = {
  filterForm: document.getElementById("orders-filter-form"),
  statusSelect: document.getElementById("order-status-filter"),
  cityInput: document.getElementById("order-city-filter"),
  customerInput: document.getElementById("order-customer-filter"),
  tableBody: document.getElementById("orders-table-body"),
  pageInfo: document.getElementById("orders-page-info"),
  prevButton: document.getElementById("orders-prev"),
  nextButton: document.getElementById("orders-next"),
  pageFeedback: document.getElementById("dispatch-page-feedback"),

  toggleCreateButton: document.getElementById("toggle-create-order-btn"),
  cancelCreateButton: document.getElementById("cancel-create-order-btn"),
  createPanel: document.getElementById("create-order-panel"),
  createForm: document.getElementById("create-order-form"),
  newCustomerIdInput: document.getElementById("new-order-customer-id"),
  newStatusSelect: document.getElementById("new-order-status"),
  addOrderItemButton: document.getElementById("add-order-item-btn"),
  newOrderItemsList: document.getElementById("new-order-items-list"),
  newOrderEstimate: document.getElementById("new-order-estimate"),
  submitCreateButton: document.getElementById("submit-create-order-btn"),

  detailTitle: document.getElementById("order-detail-title"),
  detailCustomer: document.getElementById("order-detail-customer"),
  detailMeta: document.getElementById("order-detail-meta"),
  detailStatus: document.getElementById("order-detail-status"),
  detailItems: document.getElementById("order-detail-items"),
  detailTotal: document.getElementById("order-detail-total"),
  detailDelivery: document.getElementById("order-detail-delivery"),
  detailGrandTotal: document.getElementById("order-detail-grand-total"),

  updateForm: document.getElementById("update-order-form"),
  editStatusSelect: document.getElementById("edit-order-status"),
  editDeliveryFeeInput: document.getElementById("edit-order-delivery-fee"),
  submitUpdateButton: document.getElementById("submit-update-order-btn"),
  deleteOrderButton: document.getElementById("delete-order-btn"),
};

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
// LOAD PRODUCTS FOR ORDER BUILDER
// ----------------------------------------------------------------------------

async function fetchProductsForOrderBuilder() {
  const products = await fetchJsonFromApi("/products", { limit: 100 });
  state.products = products.filter((product) => !product.is_discontinued);
  state.productById = new Map(
    state.products.map((product) => [product.product_id, product]),
  );
  resetDraftItems();
}

function resetDraftItems() {
  const defaultProductId = state.products[0]?.product_id ?? 1;
  state.draftItems = [{ product_id: defaultProductId, quantity: 1 }];
  renderDraftItems();
}

// ----------------------------------------------------------------------------
// NEW ORDER ITEM BUILDER
// ----------------------------------------------------------------------------

function buildProductSelectOptionsHtml(selectedProductId) {
  return state.products
    .map((product) => {
      const selectedAttr =
        product.product_id === selectedProductId ? "selected" : "";
      const label = `${product.sku} — ${product.name} (${formatRupees(product.unit_price)})`;
      return `<option value="${escapeHtml(product.product_id)}" ${selectedAttr}>${escapeHtml(label)}</option>`;
    })
    .join("");
}

function calculateDraftEstimate() {
  // WHY Array.reduce: Sums `unit_price * quantity` across all draft rows into
  // one clean subtotal number without mutating external variables.
  const subtotal = state.draftItems.reduce((sum, item) => {
    const product = state.productById.get(item.product_id);
    const unitPrice = Number(product?.unit_price ?? 0);
    return sum + unitPrice * item.quantity;
  }, 0);

  const deliveryFee =
    subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  return { subtotal, deliveryFee, grandTotal: subtotal + deliveryFee };
}

function renderDraftEstimate() {
  const { subtotal, deliveryFee, grandTotal } = calculateDraftEstimate();
  const feeLabel = deliveryFee === 0 ? "Free delivery" : `${formatRupees(deliveryFee)} delivery`;
  dom.newOrderEstimate.textContent = `Subtotal: ${formatRupees(subtotal)} · ${feeLabel} · Estimated total: ${formatRupees(grandTotal)}`;
}

function renderDraftItems() {
  dom.newOrderItemsList.innerHTML = state.draftItems
    .map((draft, index) => {
      const canRemove = state.draftItems.length > 1;
      const removeButtonHtml = canRemove
        ? `<button type="button" data-remove-draft="${index}" class="h-9 px-2.5 rounded-[8px] text-xs font-medium text-[#8c2626] hover:bg-[#f6e2e2] cursor-pointer transition-colors">Remove</button>`
        : "";

      return `
        <div data-draft-index="${index}" class="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <select
            data-draft-product="${index}"
            aria-label="Product for line ${index + 1}"
            class="flex-1 min-w-[220px] h-9 px-3 text-xs bg-[#f6f3ec] border border-[rgba(26,25,22,0.14)] rounded-[8px] text-[#1a1916] focus:border-[#164e38]"
          >
            ${buildProductSelectOptionsHtml(draft.product_id)}
          </select>

          <input
            data-draft-quantity="${index}"
            type="number"
            min="1"
            value="${escapeHtml(draft.quantity)}"
            aria-label="Quantity for line ${index + 1}"
            class="w-24 h-9 px-3 text-xs font-mono-num bg-[#f6f3ec] border border-[rgba(26,25,22,0.14)] rounded-[8px] text-[#1a1916] focus:border-[#164e38]"
          />

          ${removeButtonHtml}
        </div>
      `;
    })
    .join("");

  renderDraftEstimate();
}

function toggleCreateOrderPanel(forceOpen) {
  const nextState = forceOpen ?? !state.isCreateOpen;
  state.isCreateOpen = nextState;
  dom.createPanel.hidden = !nextState;
  dom.toggleCreateButton.setAttribute("aria-expanded", String(nextState));

  if (nextState) {
    resetDraftItems();
    dom.newCustomerIdInput.focus();
  }
}

// ----------------------------------------------------------------------------
// FETCH & RENDER ORDERS LEDGER
// ----------------------------------------------------------------------------

async function fetchFilteredOrders() {
  dom.tableBody.innerHTML = `
    <tr>
      <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
        Loading orders...
      </td>
    </tr>
  `;

  try {
    const queryParams = {
      limit: ORDERS_PER_PAGE,
      offset: state.offset,
      status: state.status,
      city: state.city.trim(),
      customer_id: state.customerId,
    };

    const orders = await fetchJsonFromApi("/orders", queryParams);
    renderApiStatusBadge(true, "API Connected");

    if (orders.length === 0) {
      state.selectedOrderId = null;
      state.selectedOrderDetail = null;
      renderOrdersTable([]);
      renderEmptyDispatchSlip();
      return;
    }

    const isSelectedVisible = orders.some(
      (order) => order.order_id === state.selectedOrderId,
    );
    if (!isSelectedVisible) {
      state.selectedOrderId = orders[0].order_id;
    }

    renderOrdersTable(orders);
    await fetchOrderDetail(state.selectedOrderId);
  } catch (error) {
    console.error("Failed to load orders:", error);
    renderApiStatusBadge(false, "API Offline");
    dom.tableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 text-center text-sm text-[#8c2626] bg-[#f6e2e2]/50">
          Could not load orders from <code class="font-mono-num">${escapeHtml(API_BASE_URL)}/orders</code>.
        </td>
      </tr>
    `;
  }
}

function updatePagination(returnedCount) {
  if (returnedCount === 0) {
    dom.pageInfo.textContent = "0 orders";
    dom.prevButton.disabled = state.offset === 0;
    dom.nextButton.disabled = true;
    return;
  }

  const start = state.offset + 1;
  const end = state.offset + returnedCount;
  dom.pageInfo.textContent = `Showing ${start}–${end}`;
  dom.prevButton.disabled = state.offset === 0;
  dom.nextButton.disabled = returnedCount < ORDERS_PER_PAGE;
}

function renderOrdersTable(orders) {
  if (orders.length === 0) {
    dom.tableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-10 text-center text-sm text-[#848075]">
          No orders match your current filters.
        </td>
      </tr>
    `;
    updatePagination(0);
    return;
  }

  dom.tableBody.innerHTML = orders
    .map((order) => {
      const deliveryFee = Number(order.delivery_fee ?? 0);
      const isFree = deliveryFee === 0;
      const deliveryLabel = isFree ? "Free" : formatRupees(deliveryFee);
      const deliveryClass = isFree ? "text-[#164e38]" : "text-[#57544c]";
      const selectedClass =
        order.order_id === state.selectedOrderId ? "is-selected" : "";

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

  updatePagination(orders.length);
}

function highlightSelectedRow(orderId) {
  dom.tableBody.querySelectorAll("tr[data-order-id]").forEach((row) => {
    const isMatch = Number(row.dataset.orderId) === orderId;
    row.classList.toggle("is-selected", isMatch);
  });
}

// ----------------------------------------------------------------------------
// FETCH & RENDER DISPATCH SLIP
// ----------------------------------------------------------------------------

async function fetchOrderDetail(orderId) {
  state.selectedOrderId = orderId;
  highlightSelectedRow(orderId);

  dom.detailTitle.textContent = `Order #${orderId}`;
  dom.detailItems.innerHTML = `<li class="py-4 text-xs text-[#848075]">Loading items...</li>`;

  try {
    const orderDetail = await fetchJsonFromApi(`/orders/${orderId}`);
    state.selectedOrderDetail = orderDetail;
    renderDispatchSlip(orderDetail);
  } catch (error) {
    console.error(`Failed to fetch order #${orderId}:`, error);
    dom.detailItems.innerHTML = `
      <li class="py-3 text-sm text-[#8c2626]">
        Could not load line items for order #${escapeHtml(orderId)}.
      </li>
    `;
  }
}

function renderDispatchSlip(order) {
  const deliveryFee = Number(order.delivery_fee ?? 0);
  const itemsTotal = Number(order.items_total ?? 0);
  const grandTotal = itemsTotal + deliveryFee;

  dom.detailTitle.textContent = `Order #${order.order_id}`;
  dom.detailCustomer.textContent = `${order.customer_name} (#${order.customer_id})`;

  const orderedLine = `Ordered ${escapeHtml(formatOrderTimestamp(order.ordered_at))}`;
  const deliveredLine = order.delivered_at
    ? `<br />Delivered ${escapeHtml(formatOrderTimestamp(order.delivered_at))}`
    : "";
  dom.detailMeta.innerHTML = orderedLine + deliveredLine;

  dom.detailStatus.className = `status-badge status-${order.status}`;
  dom.detailStatus.textContent = formatOrderStatusLabel(order.status);

  dom.detailItems.innerHTML = order.items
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

  dom.detailTotal.textContent = formatRupees(itemsTotal);
  dom.detailDelivery.textContent =
    deliveryFee === 0 ? "Free" : formatRupees(deliveryFee);
  dom.detailGrandTotal.textContent = formatRupees(grandTotal);

  // Populate inline Update controls inside the Dispatch Slip
  dom.editStatusSelect.value = order.status;
  dom.editDeliveryFeeInput.value = String(deliveryFee);
  dom.updateForm.hidden = false;
}

function renderEmptyDispatchSlip() {
  dom.detailTitle.textContent = "No order selected";
  dom.detailCustomer.textContent = "—";
  dom.detailMeta.textContent = "Adjust filters to inspect an order.";
  dom.detailStatus.className = "status-badge bg-[#ede8dd] text-[#57544c]";
  dom.detailStatus.textContent = "—";
  dom.detailItems.innerHTML = "";
  dom.detailTotal.textContent = "Rs. 0";
  dom.detailDelivery.textContent = "—";
  dom.detailGrandTotal.textContent = "Rs. 0";
  dom.updateForm.hidden = true;
}

// ----------------------------------------------------------------------------
// ORDER CREATE / UPDATE / DELETE HANDLERS
// ----------------------------------------------------------------------------

async function handleCreateOrderSubmit(event) {
  event.preventDefault();
  if (state.isSubmittingCreate) {
    return;
  }

  const customerId = Number(dom.newCustomerIdInput.value);
  const validItems = state.draftItems.filter(
    (item) => item.product_id > 0 && item.quantity > 0,
  );

  if (validItems.length === 0) {
    renderFeedbackBanner("error", "Add at least one product with quantity >= 1.");
    return;
  }

  state.isSubmittingCreate = true;
  dom.submitCreateButton.disabled = true;
  dom.submitCreateButton.textContent = "Placing...";
  clearFeedbackBanner();

  try {
    const createdOrder = await sendJsonToApi("/orders", "POST", {
      customer_id: customerId,
      status: dom.newStatusSelect.value,
      items: validItems,
    });

    toggleCreateOrderPanel(false);
    state.offset = 0;
    state.selectedOrderId = createdOrder.order_id;
    await fetchFilteredOrders();
    renderFeedbackBanner(
      "success",
      `Placed Order #${createdOrder.order_id} for ${createdOrder.customer_name}.`,
    );
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  } finally {
    state.isSubmittingCreate = false;
    dom.submitCreateButton.disabled = false;
    dom.submitCreateButton.textContent = "Place order";
  }
}

async function handleUpdateOrderSubmit(event) {
  event.preventDefault();
  if (state.isSubmittingUpdate || state.selectedOrderId === null) {
    return;
  }

  const orderId = state.selectedOrderId;
  state.isSubmittingUpdate = true;
  dom.submitUpdateButton.disabled = true;
  dom.submitUpdateButton.textContent = "Saving...";
  clearFeedbackBanner();

  try {
    const updatedOrder = await sendJsonToApi(`/orders/${orderId}`, "PATCH", {
      status: dom.editStatusSelect.value,
      delivery_fee: Number(dom.editDeliveryFeeInput.value || 0),
    });

    state.selectedOrderDetail = updatedOrder;
    await fetchFilteredOrders();
    renderFeedbackBanner(
      "success",
      `Updated Order #${updatedOrder.order_id} (${formatOrderStatusLabel(updatedOrder.status)}).`,
    );
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  } finally {
    state.isSubmittingUpdate = false;
    dom.submitUpdateButton.disabled = false;
    dom.submitUpdateButton.textContent = "Save changes";
  }
}

async function handleDeleteOrder() {
  if (state.selectedOrderId === null) {
    return;
  }

  const orderId = state.selectedOrderId;
  const confirmed = window.confirm(
    `Delete Order #${orderId}? It will be soft-deleted (archived via deleted_at) while keeping order history intact.`,
  );
  if (!confirmed) {
    return;
  }

  clearFeedbackBanner();
  try {
    await sendJsonToApi(`/orders/${orderId}`, "DELETE");
    state.selectedOrderId = null;
    await fetchFilteredOrders();
    renderFeedbackBanner("success", `Deleted Order #${orderId}.`);
  } catch (error) {
    renderFeedbackBanner("error", error.message);
  }
}

// ----------------------------------------------------------------------------
// EVENT LISTENERS
// ----------------------------------------------------------------------------

function attachEventListeners() {
  dom.filterForm.addEventListener("submit", (event) => event.preventDefault());

  dom.statusSelect.addEventListener("change", () => {
    state.status = dom.statusSelect.value;
    state.offset = 0;
    fetchFilteredOrders();
  });

  const handleTextFilter = debounce(() => {
    state.city = dom.cityInput.value;
    state.customerId = dom.customerInput.value;
    state.offset = 0;
    fetchFilteredOrders();
  }, 300);
  dom.cityInput.addEventListener("input", handleTextFilter);
  dom.customerInput.addEventListener("input", handleTextFilter);

  dom.prevButton.addEventListener("click", () => {
    state.offset = Math.max(0, state.offset - ORDERS_PER_PAGE);
    fetchFilteredOrders();
  });

  dom.nextButton.addEventListener("click", () => {
    state.offset += ORDERS_PER_PAGE;
    fetchFilteredOrders();
  });

  // Create order panel & dynamic draft item events
  dom.toggleCreateButton.addEventListener("click", () => toggleCreateOrderPanel());
  dom.cancelCreateButton.addEventListener("click", () =>
    toggleCreateOrderPanel(false),
  );

  dom.addOrderItemButton.addEventListener("click", () => {
    const defaultProductId = state.products[0]?.product_id ?? 1;
    state.draftItems.push({ product_id: defaultProductId, quantity: 1 });
    renderDraftItems();
  });

  // WHY Event Delegation on `#new-order-items-list`: Handles product changes,
  // quantity edits, and row removals for any number of dynamically added lines.
  dom.newOrderItemsList.addEventListener("change", (event) => {
    const productSelect = event.target.closest("select[data-draft-product]");
    if (productSelect) {
      const idx = Number(productSelect.dataset.draftProduct);
      state.draftItems[idx].product_id = Number(productSelect.value);
      renderDraftEstimate();
    }
  });

  dom.newOrderItemsList.addEventListener("input", (event) => {
    const qtyInput = event.target.closest("input[data-draft-quantity]");
    if (qtyInput) {
      const idx = Number(qtyInput.dataset.draftQuantity);
      state.draftItems[idx].quantity = Math.max(1, Number(qtyInput.value || 1));
      renderDraftEstimate();
    }
  });

  dom.newOrderItemsList.addEventListener("click", (event) => {
    const removeButton = event.target.closest("button[data-remove-draft]");
    if (removeButton && state.draftItems.length > 1) {
      const idx = Number(removeButton.dataset.removeDraft);
      state.draftItems.splice(idx, 1);
      renderDraftItems();
    }
  });

  dom.createForm.addEventListener("submit", handleCreateOrderSubmit);
  dom.updateForm.addEventListener("submit", handleUpdateOrderSubmit);
  dom.deleteOrderButton.addEventListener("click", handleDeleteOrder);

  // WHY Event Delegation on `<tbody>`: One listener handles clicks and keyboard
  // selection across all dynamically rendered order rows.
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

  dom.tableBody.addEventListener("click", selectOrderFromEvent);
  dom.tableBody.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    selectOrderFromEvent(event);
  });
}

// ----------------------------------------------------------------------------
// ENTRY POINT (init)
// ----------------------------------------------------------------------------
// Step 1 -> Attach filter, pagination, row-selection, and CRUD form listeners
// Step 2 -> Fetch products (for the order builder) and initial orders in parallel
// Step 3 -> Render orders ledger and auto-load row #1 into the Dispatch Slip
// ----------------------------------------------------------------------------
async function init() {
  attachEventListeners();

  // WHY Promise.all: Loading the product list for the order builder and the
  // initial orders page concurrently speeds up initial page readiness.
  await Promise.all([fetchProductsForOrderBuilder(), fetchFilteredOrders()]);
}

init();
