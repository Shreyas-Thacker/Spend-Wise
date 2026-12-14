"""
SpendWise - Personal Expense Tracker
Flask Backend (app.py)
"""

from flask import Flask, request, jsonify, render_template
import json
import os
import uuid
from datetime import datetime

app = Flask(__name__)

# Path to our JSON data file
DATA_FILE = os.path.join(os.path.dirname(__file__), "data", "expenses.json")


# ─────────────────────────────────────────────
#  Helper: Read / Write JSON
# ─────────────────────────────────────────────

def read_expenses():
    """Load all expenses from the JSON file."""
    if not os.path.exists(DATA_FILE):
        return []
    with open(DATA_FILE, "r") as f:
        return json.load(f)


def write_expenses(expenses):
    """Save all expenses back to the JSON file."""
    with open(DATA_FILE, "w") as f:
        json.dump(expenses, f, indent=2)


# ─────────────────────────────────────────────
#  Frontend Route
# ─────────────────────────────────────────────

@app.route("/")
def index():
    """Serve the main HTML page."""
    return render_template("index.html")


# ─────────────────────────────────────────────
#  API: Get All Expenses  (GET /api/expenses)
# ─────────────────────────────────────────────

@app.route("/api/expenses", methods=["GET"])
def get_expenses():
    """Return all expenses, optionally filtered by category."""
    expenses = read_expenses()

    category = request.args.get("category")
    if category and category != "All":
        expenses = [e for e in expenses if e["category"] == category]

    # Sort by date descending (newest first)
    expenses.sort(key=lambda e: e["date"], reverse=True)
    return jsonify(expenses), 200


# ─────────────────────────────────────────────
#  API: Add New Expense  (POST /api/expenses)
# ─────────────────────────────────────────────

@app.route("/api/expenses", methods=["POST"])
def add_expense():
    """Create a new expense and save it."""
    data = request.get_json()

    # Validate required fields
    required = ["title", "amount", "category", "date", "payment_method"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"'{field}' is required."}), 400

    try:
        amount = float(data["amount"])
        if amount <= 0:
            return jsonify({"error": "Amount must be greater than zero."}), 400
    except ValueError:
        return jsonify({"error": "Amount must be a valid number."}), 400

    new_expense = {
        "id": str(uuid.uuid4()),
        "title": data["title"].strip(),
        "amount": round(amount, 2),
        "category": data["category"],
        "date": data["date"],
        "payment_method": data["payment_method"],
        "notes": data.get("notes", "").strip(),
        "created_at": datetime.now().isoformat()
    }

    expenses = read_expenses()
    expenses.append(new_expense)
    write_expenses(expenses)

    return jsonify(new_expense), 201


# ─────────────────────────────────────────────
#  API: Get Single Expense  (GET /api/expenses/<id>)
# ─────────────────────────────────────────────

@app.route("/api/expenses/<expense_id>", methods=["GET"])
def get_expense(expense_id):
    """Return one expense by ID."""
    expenses = read_expenses()
    expense = next((e for e in expenses if e["id"] == expense_id), None)
    if not expense:
        return jsonify({"error": "Expense not found."}), 404
    return jsonify(expense), 200


# ─────────────────────────────────────────────
#  API: Update Expense  (PUT /api/expenses/<id>)
# ─────────────────────────────────────────────

@app.route("/api/expenses/<expense_id>", methods=["PUT"])
def update_expense(expense_id):
    """Update an existing expense."""
    expenses = read_expenses()
    index = next((i for i, e in enumerate(expenses) if e["id"] == expense_id), None)

    if index is None:
        return jsonify({"error": "Expense not found."}), 404

    data = request.get_json()

    # Validate required fields
    required = ["title", "amount", "category", "date", "payment_method"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"'{field}' is required."}), 400

    try:
        amount = float(data["amount"])
        if amount <= 0:
            return jsonify({"error": "Amount must be greater than zero."}), 400
    except ValueError:
        return jsonify({"error": "Amount must be a valid number."}), 400

    # Preserve original id and created_at
    expenses[index].update({
        "title": data["title"].strip(),
        "amount": round(amount, 2),
        "category": data["category"],
        "date": data["date"],
        "payment_method": data["payment_method"],
        "notes": data.get("notes", "").strip(),
        "updated_at": datetime.now().isoformat()
    })

    write_expenses(expenses)
    return jsonify(expenses[index]), 200


# ─────────────────────────────────────────────
#  API: Delete Expense  (DELETE /api/expenses/<id>)
# ─────────────────────────────────────────────

@app.route("/api/expenses/<expense_id>", methods=["DELETE"])
def delete_expense(expense_id):
    """Delete an expense by ID."""
    expenses = read_expenses()
    new_expenses = [e for e in expenses if e["id"] != expense_id]

    if len(new_expenses) == len(expenses):
        return jsonify({"error": "Expense not found."}), 404

    write_expenses(new_expenses)
    return jsonify({"message": "Expense deleted successfully."}), 200


# ─────────────────────────────────────────────
#  API: Summary  (GET /api/summary)
# ─────────────────────────────────────────────

@app.route("/api/summary", methods=["GET"])
def get_summary():
    """Return total spending and breakdown by category."""
    expenses = read_expenses()

    total = sum(e["amount"] for e in expenses)

    by_category = {}
    for e in expenses:
        cat = e["category"]
        by_category[cat] = round(by_category.get(cat, 0) + e["amount"], 2)

    # Sort categories by spending (highest first)
    by_category_sorted = dict(
        sorted(by_category.items(), key=lambda x: x[1], reverse=True)
    )

    return jsonify({
        "total": round(total, 2),
        "count": len(expenses),
        "by_category": by_category_sorted
    }), 200


# ─────────────────────────────────────────────
#  Run
# ─────────────────────────────────────────────

if __name__ == "__main__":
    # Make sure the data directory exists
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    if not os.path.exists(DATA_FILE):
        write_expenses([])
    app.run(debug=True, port=5000)
