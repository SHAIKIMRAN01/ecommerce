import { apiFetch } from "./api.js";

export function getUserOrders() {
  return apiFetch("/orders/user");
}

export function getOrderDetails(orderId) {
  return apiFetch(`/orders/${encodeURIComponent(orderId)}`);
}

export function buyNow(product_id, address_id = null) {
  return apiFetch("/orders/buy", {
    method: "POST",
    body: JSON.stringify({ product_id, address_id }),
  });
}

export function cancelOrder(order_id) {
  return apiFetch("/orders/cancel", {
    method: "POST",
    body: JSON.stringify({ order_id }),
  });
}
