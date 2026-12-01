// ============================================================================
// DISPATCH PAGE SCRIPT (dispatch.js)
// ============================================================================
// Loads paginated customer orders from `GET /orders` with status, city, and
// customer ID filters, and loads line items from `GET /orders/{id}` into the
// sticky Dispatch Slip whenever a row is selected.
// ============================================================================

const ORDERS_PER_PAGE = 15;

const state = {
  status: "",
  city: "",
  customerId: "",
  offset: 0,
  selectedOrderId: null,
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

  detailTitle: document.getElementById("order-detail-title"),
  detailCustomer: document.getElementById("order-detail-customer"),
  detailMeta: document.getElementById("order-detail-meta"),
  detailStatus: document.getElementById("order-detail-status"),
  detailItems: document.getElementById("order-detail-items"),
  detailTotal: document.getElementById("order-detail-total"),
  detailDelivery: document.getElementById("order-detail-delivery"),
  detailGrandTotal: document.getElementById("order-detail-grand-total"),
};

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
      const selectedClass = order.order_id === state.selectedOrderId ? "is-selected" : "";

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

async function fetchOrderDetail(orderId) {
  state.selectedOrderId = orderId;
  highlightSelectedRow(orderId);

  dom.detailTitle.textContent = `Order #${orderId}`;
  dom.detailItems.innerHTML = `<li class="py-4 text-xs text-[#848075]">Loading items...</li>`;

  try {
    const orderDetail = await fetchJsonFromApi(`/orders/${orderId}`);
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
  dom.detailDelivery.textContent = deliveryFee === 0 ? "Free" : formatRupees(deliveryFee);
  dom.detailGrandTotal.textContent = formatRupees(grandTotal);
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
}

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

  // WHY Event Delegation: One listener on `<tbody>` handles clicks and keyboard
  // selection for all dynamically rendered order rows.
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
// Step 1 -> Attach filter, pagination, and row-selection listeners
// Step 2 -> Fetch initial `/orders` page and auto-load row #1 into Dispatch Slip
// ----------------------------------------------------------------------------
async function init() {
  attachEventListeners();
  await fetchFilteredOrders();
}

init();
