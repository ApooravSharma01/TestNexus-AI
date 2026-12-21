#!/usr/bin/env bash
# Builds a small sample store repository with four feature branches. The showcase pack's Changes tab reads it.
# Usage: bash scripts/make-showcase-repo.sh /absolute/path/to/new/folder
# Then start the dashboard with SHOWCASE_REPO_PATH set to that folder.
set -euo pipefail
REPO="${1:?Usage: bash scripts/make-showcase-repo.sh <new-folder>}"
if [ -e "$REPO" ]; then echo "Refusing to overwrite $REPO. Pass a folder that does not exist yet." >&2; exit 1; fi
mkdir -p "$REPO"/{api,web,docs}
cd "$REPO"
git init -q -b main
git config user.name "Sample Author"
git config user.email "sample@example.invalid"

cat > api/items.js <<'EOF'
export const ITEMS = [{ id: "1", name: "Notebook", price: 120 }, { id: "2", name: "Pen", price: 15 }];
EOF
cat > api/orders.js <<'EOF'
export function orderTotal(lines) {
  return lines.reduce((sum, line) => sum + line.qty * line.price, 0);
}
EOF
cat > web/checkout.html <<'EOF'
<!doctype html><title>Checkout</title><h1>Checkout</h1><button>Place order</button>
EOF
cat > docs/refunds.md <<'EOF'
# Refunds
A refund returns money to the customer within five working days.
EOF
cat > docs/returns.md <<'EOF'
# Returns
Customers can return an item within 30 days of delivery.
EOF
git add -A && git commit -qm "Baseline store code"

git checkout -q -b feature/partial-refunds
cat > api/refunds.js <<'EOF'
export function refundAmount(order, lines) {
  const amount = lines.reduce((sum, line) => sum + line.qty * line.price, 0);
  if (amount > order.total) throw new Error("Refund is more than the order total");
  return amount;
}
EOF
cat >> docs/refunds.md <<'EOF'

## Partial refunds
A partial refund applies to one or more items in an order.
EOF
git add -A && git commit -qm "Add partial refunds with a total check"
git checkout -q main

git checkout -q -b feature/order-export
cat > api/export.js <<'EOF'
export function ordersToCsv(orders) {
  const rows = orders.map((order) => `${order.id},${order.status},${order.total}`);
  return ["id,status,total", ...rows].join("\n");
}
EOF
git add -A && git commit -qm "Add CSV export of orders"
git checkout -q main

git checkout -q -b feature/return-window
cat > web/checkout.html <<'EOF'
<!doctype html><title>Checkout</title><h1>Checkout</h1><p>Returns within 30 days of delivery.</p><button>Place order</button>
EOF
cat >> docs/returns.md <<'EOF'

The 30 days start on the delivery date.
EOF
git add -A && git commit -qm "Show the return window at checkout"
git checkout -q main

git checkout -q -b feature/order-status
cat > api/orders.js <<'EOF'
export function orderTotal(lines) {
  return lines.reduce((sum, line) => sum + line.qty * line.price, 0);
}
export function isCancellable(order) {
  return order.status === "placed";
}
EOF
git add -A && git commit -qm "Add cancellable check for orders"
git checkout -q main
echo "Built $REPO with branches: $(git branch --format='%(refname:short)' | tr '\n' ' ')"
