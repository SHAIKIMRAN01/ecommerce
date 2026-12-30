const tbody = document.querySelector("#ordersTable tbody");
const loading = document.getElementById("loading");
const logoutBtn = document.getElementById("logoutBtn");
const STATUS_OPTIONS = ["pending", "packed", "shipped", "delivered", "cancelled"];

async function loadOrders() {
  try {
    const res = await fetch("/orders/admin/orders", {
      credentials: "include",
    });

    if (!res.ok) {
      alert("Admin login required");
      window.location.href = "/login.html";
      return;
    }

    const orders = await res.json();
    loading.style.display = "none";
    tbody.innerHTML = "";

    if (!orders.length) {
      tbody.innerHTML = "<tr><td colspan='7'>No orders found</td></tr>";
      return;
    }

    orders.forEach((o) => {
      const tr = document.createElement("tr");
      const optionsHtml = STATUS_OPTIONS.map(
        (s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`
      ).join("");

      tr.innerHTML = `
        <td>${o.order_id}</td>
        <td>${o.email || o.user_id}</td>
        <td>${o.product_name}</td>
        <td>₹${o.total_amount}</td>
        <td>
          <select class="status-select" data-id="${o.order_id}">
            ${optionsHtml}
          </select>
        </td>
        <td>${new Date(o.created_at).toLocaleString()}</td>
        <td>
          <input
            type="text"
            placeholder="video.mp4"
            value="${o.packing_video || ""}"
            data-id="${o.order_id}"
            class="video-input"
            style="width:140px"
          >
        </td>
      `;

      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Order load failed:", err);
    loading.textContent = "Failed to load orders";
  }
}

document.addEventListener("change", async (e) => {
  if (e.target.classList.contains("status-select")) {
    const orderId = e.target.dataset.id;
    const status = e.target.value;

    const res = await fetch("/orders/admin/orders/update", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, status }),
    });
    const data = await res.json();
    if (!data.success) alert(data.message || "Failed to update status");
    return;
  }

  if (e.target.classList.contains("video-input")) {
    const orderId = e.target.dataset.id;
    const videoName = e.target.value;

    const res = await fetch("/orders/admin/orders/video", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: orderId,
        packing_video: videoName,
      }),
    });
    const data = await res.json();
    if (!data.success) alert("Failed to save video name");
  }
});

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    await fetch("/logout", { method: "POST", credentials: "include" });
    location.href = "/login.html";
  });
}

loadOrders();
