// ============================================================================
// SHARED API & FORMATTING HELPERS (api.js)
// ============================================================================
// Loaded before each page's script so aisles.js, catalog.js, and dispatch.js
// share one consistent API client, currency formatter, and XSS escaper.
// ============================================================================

const API_BASE_URL = "http://127.0.0.1:8000";
const PLACEHOLDER_IMAGE = `${API_BASE_URL}/static/images/categories/placeholder.jpg`;

// WHY escapeHtml: When rendering dynamic database text inside `.innerHTML`,
// escaping special characters prevents broken markup or XSS injection.
function escapeHtml(value) {
  // WHY `??`: Falls back to "" only for null/undefined, keeping `0` intact.
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Turns a category name like "Cooking oil" into "/static/images/categories/cooking-oil.jpg"
function buildCategoryImageUrl(categoryName) {
  if (!categoryName) {
    return PLACEHOLDER_IMAGE;
  }
  const slug = categoryName.trim().toLowerCase().replaceAll(" ", "-");
  return `${API_BASE_URL}/static/images/categories/${slug}.jpg`;
}

function formatRupees(amount) {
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
  return statusLabels[status] ?? status;
}

// WHY debounce (closure): Waits until typing pauses for `delayMs` before
// firing a search request, avoiding one API call per keystroke.
function debounce(callback, delayMs = 250) {
  let timerId = null;
  return function debouncedFunction(...args) {
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      callback(...args);
    }, delayMs);
  };
}

// Centralized GET helper that builds URL query strings and validates HTTP status.
async function fetchJsonFromApi(path, queryParams = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);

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

// Centralized write helper (POST, PATCH, DELETE) so every form submission
// sends JSON headers consistently and surfaces FastAPI validation errors.
async function sendJsonToApi(path, method, payload = null) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
  };

  if (payload !== null) {
    options.body = JSON.stringify(payload);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, options);

  if (!response.ok) {
    const errorMessage = await extractApiErrorMessage(response);
    throw new Error(errorMessage);
  }

  // WHY 204 check: DELETE responses return 204 No Content with an empty body,
  // so calling `response.json()` on them would throw a SyntaxError.
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

// Reads FastAPI's JSON `{ "detail": ... }` error shape into a readable string.
async function extractApiErrorMessage(response) {
  try {
    const errorBody = await response.json();
    if (typeof errorBody.detail === "string") {
      return errorBody.detail;
    }
    if (Array.isArray(errorBody.detail) && errorBody.detail.length > 0) {
      return errorBody.detail[0].msg ?? `Request failed (${response.status})`;
    }
  } catch {
    // Ignore non-JSON error responses and fall back to HTTP status text.
  }
  return `Request failed (${response.status})`;
}

function renderApiStatusBadge(isConnected, label) {
  const badge = document.getElementById("api-status");
  if (!badge) {
    return;
  }
  const dotColorClass = isConnected ? "bg-[#164e38]" : "bg-[#8c2626]";
  badge.innerHTML = `
    <span class="w-2 h-2 rounded-full ${dotColorClass}" aria-hidden="true"></span>
    <span>${escapeHtml(label)}</span>
  `;
}
