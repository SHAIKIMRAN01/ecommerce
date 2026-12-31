const menuIcon = document.querySelector(".menu-icon");
const sidebar = document.querySelector(".sidebar");
const cartBtn = document.getElementById("cartBtn");
const wishlistBtn = document.getElementById("wishlistBtn");
const cancelBtn = document.getElementById("cancelOrderBtn");
const cancelMsg = document.getElementById("cancelMsg");

let currentOrder = null;

if (menuIcon && sidebar) {
  menuIcon.onclick = () => sidebar.classList.toggle("open");
}
if (cartBtn) cartBtn.onclick = () => (location.href = "/cart.html");
if (wishlistBtn) wishlistBtn.onclick = () => (location.href = "/wishlist.html");

const params = new URLSearchParams(window.location.search);
const orderId = params.get("order_id");

if (!orderId) {
  alert("Invalid order");
  location.href = "/orders.html";
}

async function loadOrderDetails() {
  if (!orderId) return;

  try {
    const res = await fetch(`/orders/${encodeURIComponent(orderId)}`, {
      credentials: "include",
    });

    if (res.status === 401) {
      location.href = "/login.html";
      return;
    }

    if (!res.ok) {
      alert("Order not found");
      location.href = "/orders.html";
      return;
    }

    const data = await res.json();
    currentOrder = data;

    document.getElementById("productImage").src = `/images/${data.image}`;
    document.getElementById("productImage").alt = data.name;
    document.getElementById("productName").textContent = data.name;
    document.getElementById("productDesc").textContent =
      data.description || "No description available";

    const priceEl = document.getElementById("price");
    if (priceEl) priceEl.textContent = `₹${data.total_amount}`;

    document.getElementById("billingAmount").textContent = `₹${data.total_amount}`;

    const addrEl = document.getElementById("address");
    if (addrEl) {
      const parts = [
        data.recipient_name,
        data.flat_line,
        data.landmark,
        `${data.city} - ${data.pincode}`,
      ].filter(Boolean);
      addrEl.textContent = parts.join(", ");
    }

    const phoneEl = document.getElementById("phone");
    if (phoneEl) phoneEl.textContent = data.phone || "";

    const statusEl = document.getElementById("status");
    if (statusEl) statusEl.textContent = String(data.status || "pending").toUpperCase();

    const dateEl = document.getElementById("date");
    if (dateEl && data.created_at) {
      dateEl.textContent = new Date(data.created_at).toLocaleString();
    }

    setTracking(data.status);

    const videoEl = document.getElementById("video");
    if (videoEl) {
      videoEl.innerHTML = "";
      const videoName = data.packing_video ? String(data.packing_video).trim() : "";
      if (!videoName) {
        videoEl.textContent = "Video will be uploaded soon";
      } else if (/\.(mp4|webm|ogg|mov|m4v|avi|mkv)$/i.test(videoName)) {
        const player = document.createElement("video");
        player.controls = true;
        player.preload = "metadata";
        player.className = "packing-video-player";
        player.src = `/videos/${encodeURIComponent(videoName)}`;
        videoEl.appendChild(player);
      } else {
        videoEl.textContent = videoName;
      }
    }

    setupCancelButton();
  } catch (err) {
    console.error(err);
    alert("Failed to load order");
  }
}

function setTracking(status) {
  const statusMap = {
    pending: 0,
    placed: 0,
    packed: 1,
    shipped: 2,
    delivered: 3,
  };
  const steps = ["step-placed", "step-packed", "step-shipped", "step-delivered"];
  const normalized = String(status || "pending").toLowerCase();

  steps.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("active");
  });

  if (normalized === "cancelled") {
    return;
  }

  const activeIndex = statusMap[normalized] ?? 0;
  for (let i = 0; i <= activeIndex; i++) {
    const el = document.getElementById(steps[i]);
    if (el) el.classList.add("active");
  }
}

function setupCancelButton() {
  if (!cancelBtn || !currentOrder) return;

  if (currentOrder.status !== "pending") {
    cancelBtn.style.display = "none";
    return;
  }

  cancelBtn.onclick = async () => {
    if (!confirm("Are you sure you want to cancel this order?")) return;

    const res = await fetch("/orders/cancel", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: currentOrder.order_id }),
    });

    const result = await res.json();

    if (!result.success) {
      if (cancelMsg) cancelMsg.textContent = result.message || "Unable to cancel order";
      return;
    }

    alert("Order cancelled successfully");
    location.href = "/orders.html";
  };
}

loadOrderDetails();
