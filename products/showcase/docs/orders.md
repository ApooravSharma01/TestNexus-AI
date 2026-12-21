# Orders

An order has an id, a status, line items and a total. The total is the sum of quantity multiplied by price for each line.

## Statuses
An order is shipped when it is handed to the carrier, and delivered when the customer receives it. An order is partly refunded when at least one item was refunded and the order is still active. An order is cancelled when it was cancelled before shipping, so no refund is needed.

## Listing orders
The orders list returns the id, status, total, refunded amount and item count for each order. Use the detail call for line items.
