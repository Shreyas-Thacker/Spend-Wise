/**
 * SpendWise — app.js
 * All frontend logic: navigation, API calls, rendering, CRUD
 */

// ─────────────────────────────────────────────
//  Constants & State
// ─────────────────────────────────────────────

const CATEGORY_COLORS = {
  "Food & Dining":     "#fb923c",
  "Transport":         "#60a5fa",
  "Shopping":          "#f472b6",
  "Bills & Utilities": "#a78bfa",
  "Health":            "#34d399",
  "Entertainment":     "#fbbf24",
  "Education":         "#22d3ee",
  "Other":             "#94a3b8",
};

let deleteTargetId = null;   // stores the ID of the expense pending deletion

// ─────────────────────────────────────────────
//  Utility Helpers
// ─────────────────────────────────────────────

/** Format a number as RM currency string */
const fmt = (n) => `RM ${Number(n).toFixed(2)}`;

/** Format ISO date string (YYYY-MM-DD) to readable e.g. "20 May 2025" */
function fmtDate(dateStr) {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${parseInt(d)} ${months[parseInt(m)-1]} ${y}`;
}

/** Show a brief toast notification */
function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.className = "toast"; }, 3000);
}

/** Render a category badge span */
function badgeHTML(category) {
  const color = CATEGORY_COLORS[category] || "#94a3b8";
  return `<span class="category-badge">
    <span class="cat-dot" style="background:${color}"></span>${category}
  </span>`;
}

// ─────────────────────────────────────────────
//  Navigation
// ─────────────────────────────────────────────

const pageTitles = { dashboard: "Dashboard", expenses: "All Expenses", add: "Add Expense" };

function switchView(viewName) {
  // Deactivate all views and nav items
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));

  document.getElementById("view-" + viewName).classList.add("active");
  document.querySelector(`.nav-item[data-view="${viewName}"]`).classList.add("active");
  document.getElementById("page-title").textContent = pageTitles[viewName];

  if (viewName === "dashboard") loadDashboard();
  if (viewName === "expenses") loadAllExpenses();
  if (viewName === "add") resetForm();
}

// Sidebar nav clicks
document.querySelectorAll(".nav-item").forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    switchView(link.dataset.view);
  });
});

// Top bar "Add Expense" button
document.getElementById("topbar-add-btn").addEventListener("click", () => switchView("add"));

// "View all" link on dashboard
document.querySelectorAll(".view-all-link").forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    switchView(link.dataset.view);
  });
});

// ─────────────────────────────────────────────
//  API Calls
// ─────────────────────────────────────────────

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

// ─────────────────────────────────────────────
//  Dashboard
// ─────────────────────────────────────────────

async function loadDashboard() {
  try {
    const [expenses, summary] = await Promise.all([
      apiFetch("/api/expenses"),
      apiFetch("/api/summary")
    ]);

    // ─ Summary cards
    document.getElementById("total-amount").textContent = fmt(summary.total);
    document.getElementById("total-count").textContent = `${summary.count} transaction${summary.count !== 1 ? "s" : ""}`;

    const cats = Object.entries(summary.by_category);
    if (cats.length > 0) {
      document.getElementById("top-category").textContent = cats[0][0];
      document.getElementById("top-category-amount").textContent = fmt(cats[0][1]);
    } else {
      document.getElementById("top-category").textContent = "—";
      document.getElementById("top-category-amount").textContent = "";
    }

    if (expenses.length > 0) {
      document.getElementById("latest-expense").textContent = expenses[0].title;
      document.getElementById("latest-expense-date").textContent = fmtDate(expenses[0].date);
    }

    // ─ Category breakdown bars
    renderCategoryBreakdown(summary.by_category, summary.total);

    // ─ Recent transactions (last 5)
    renderRecentTable(expenses.slice(0, 5));

  } catch (err) {
    showToast(err.message, true);
  }
}

function renderCategoryBreakdown(byCat, total) {
  const container = document.getElementById("category-breakdown");
  if (!byCat || Object.keys(byCat).length === 0) {
    container.innerHTML = `<p class="empty-state">No data yet. Add your first expense!</p>`;
    return;
  }

  container.innerHTML = Object.entries(byCat).map(([cat, amt]) => {
    const pct = total > 0 ? ((amt / total) * 100).toFixed(1) : 0;
    const color = CATEGORY_COLORS[cat] || "#94a3b8";
    return `
      <div class="cat-row">
        <div class="cat-name">
          <span class="cat-dot" style="background:${color}"></span>
          ${cat}
        </div>
        <div class="cat-bar-bg">
          <div class="cat-bar-fill" style="width:${pct}%;background:${color}"></div>
        </div>
        <div class="cat-amount">${fmt(amt)}</div>
        <div class="cat-pct">${pct}%</div>
      </div>`;
  }).join("");
}

function renderRecentTable(expenses) {
  const tbody = document.getElementById("recent-tbody");
  if (expenses.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No expenses yet. Click "+ Add Expense" to get started.</td></tr>`;
    return;
  }
  tbody.innerHTML = expenses.map(e => `
    <tr>
      <td>${e.title}</td>
      <td>${badgeHTML(e.category)}</td>
      <td>${fmtDate(e.date)}</td>
      <td style="color:var(--text-2)">${e.payment_method}</td>
      <td class="amount-cell">${fmt(e.amount)}</td>
    </tr>`).join("");
}

// ─────────────────────────────────────────────
//  All Expenses View
// ─────────────────────────────────────────────

async function loadAllExpenses(category = "All") {
  try {
    const url = category && category !== "All"
      ? `/api/expenses?category=${encodeURIComponent(category)}`
      : "/api/expenses";
    const expenses = await apiFetch(url);
    renderAllTable(expenses);
  } catch (err) {
    showToast(err.message, true);
  }
}

function renderAllTable(expenses) {
  const tbody = document.getElementById("all-tbody");
  if (expenses.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No expenses found for this filter.</td></tr>`;
    return;
  }
  tbody.innerHTML = expenses.map(e => `
    <tr>
      <td>
        <strong>${e.title}</strong>
        ${e.notes ? `<br><span style="font-size:11px;color:var(--text-2)">${e.notes}</span>` : ""}
      </td>
      <td>${badgeHTML(e.category)}</td>
      <td>${fmtDate(e.date)}</td>
      <td style="color:var(--text-2)">${e.payment_method}</td>
      <td class="amount-cell">${fmt(e.amount)}</td>
      <td>
        <button class="action-btn" onclick="openEditForm('${e.id}')">Edit</button>
        <button class="action-btn del" onclick="confirmDelete('${e.id}')">Delete</button>
      </td>
    </tr>`).join("");
}

// Filter dropdown change
document.getElementById("filter-category").addEventListener("change", function () {
  loadAllExpenses(this.value);
});

// ─────────────────────────────────────────────
//  Add / Edit Form
// ─────────────────────────────────────────────

function resetForm() {
  document.getElementById("edit-id").value = "";
  document.getElementById("expense-form").reset();
  document.getElementById("form-title").textContent = "Add New Expense";
  document.getElementById("submit-btn").textContent = "Save Expense";
  clearErrors();
  // Default date to today
  document.getElementById("f-date").value = new Date().toISOString().split("T")[0];
}

async function openEditForm(id) {
  try {
    const expense = await apiFetch(`/api/expenses/${id}`);
    switchView("add");
    document.getElementById("form-title").textContent = "Edit Expense";
    document.getElementById("submit-btn").textContent = "Update Expense";
    document.getElementById("edit-id").value = expense.id;
    document.getElementById("f-title").value = expense.title;
    document.getElementById("f-amount").value = expense.amount;
    document.getElementById("f-category").value = expense.category;
    document.getElementById("f-date").value = expense.date;
    document.getElementById("f-payment").value = expense.payment_method;
    document.getElementById("f-notes").value = expense.notes || "";
    clearErrors();
  } catch (err) {
    showToast(err.message, true);
  }
}

function clearErrors() {
  ["title","amount","category","date","payment"].forEach(f => {
    document.getElementById("err-" + f).textContent = "";
  });
}

function validateForm() {
  clearErrors();
  let valid = true;

  const title = document.getElementById("f-title").value.trim();
  const amount = document.getElementById("f-amount").value;
  const category = document.getElementById("f-category").value;
  const date = document.getElementById("f-date").value;
  const payment = document.getElementById("f-payment").value;

  if (!title) { document.getElementById("err-title").textContent = "Title is required."; valid = false; }
  if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
    document.getElementById("err-amount").textContent = "Enter a valid amount greater than 0.";
    valid = false;
  }
  if (!category) { document.getElementById("err-category").textContent = "Select a category."; valid = false; }
  if (!date) { document.getElementById("err-date").textContent = "Date is required."; valid = false; }
  if (!payment) { document.getElementById("err-payment").textContent = "Select a payment method."; valid = false; }

  return valid;
}

document.getElementById("expense-form").addEventListener("submit", async function (e) {
  e.preventDefault();
  if (!validateForm()) return;

  const id = document.getElementById("edit-id").value;
  const payload = {
    title:          document.getElementById("f-title").value.trim(),
    amount:         parseFloat(document.getElementById("f-amount").value),
    category:       document.getElementById("f-category").value,
    date:           document.getElementById("f-date").value,
    payment_method: document.getElementById("f-payment").value,
    notes:          document.getElementById("f-notes").value.trim(),
  };

  try {
    if (id) {
      await apiFetch(`/api/expenses/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Expense updated successfully!");
    } else {
      await apiFetch("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
      showToast("Expense added successfully!");
    }
    switchView("dashboard");
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("cancel-btn").addEventListener("click", () => {
  switchView("dashboard");
});

// ─────────────────────────────────────────────
//  Delete
// ─────────────────────────────────────────────

function confirmDelete(id) {
  deleteTargetId = id;
  document.getElementById("modal-overlay").classList.add("open");
}

document.getElementById("modal-cancel").addEventListener("click", () => {
  deleteTargetId = null;
  document.getElementById("modal-overlay").classList.remove("open");
});

document.getElementById("modal-confirm").addEventListener("click", async () => {
  if (!deleteTargetId) return;
  try {
    await apiFetch(`/api/expenses/${deleteTargetId}`, { method: "DELETE" });
    document.getElementById("modal-overlay").classList.remove("open");
    deleteTargetId = null;
    showToast("Expense deleted.");
    loadAllExpenses(document.getElementById("filter-category").value);
  } catch (err) {
    showToast(err.message, true);
  }
});

// Close modal on overlay click
document.getElementById("modal-overlay").addEventListener("click", function (e) {
  if (e.target === this) {
    deleteTargetId = null;
    this.classList.remove("open");
  }
});

// ─────────────────────────────────────────────
//  Bootstrap
// ─────────────────────────────────────────────

// Load the dashboard on first paint
loadDashboard();
