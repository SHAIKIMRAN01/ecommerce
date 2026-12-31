const tbody = document.querySelector("#ordersTable tbody");
const loading = document.getElementById("loading");
const logoutBtn = document.getElementById("logoutBtn");
const toastContainer = document.getElementById("toastContainer");
const STATUS_OPTIONS = ["pending", "packed", "shipped", "delivered", "cancelled"];
const ALLOWED_VIDEO_EXTS = [".mp4", ".webm", ".ogg", ".mov", ".m4v", ".avi", ".mkv"];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatStatus(status) {
  const s = String(status || "");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function showToast(title, message = "", type = "success", duration = 3500) {
  if (!toastContainer) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", "status");

  const icons = {
    success: "✓",
    error: "✕",
    info: "ℹ",
  };

  toast.innerHTML = `
    <span class="toast-icon" aria-hidden="true">${icons[type] || icons.info}</span>
    <div class="toast-body">
      <div class="toast-title">${escapeHtml(title)}</div>
      ${message ? `<div class="toast-message">${escapeHtml(message)}</div>` : ""}
    </div>
    <button type="button" class="toast-close" aria-label="Close notification">&times;</button>
  `;

  const removeToast = () => {
    if (toast.classList.contains("toast-hide")) return;
    toast.classList.add("toast-hide");
    setTimeout(() => toast.remove(), 260);
  };

  toast.querySelector(".toast-close").addEventListener("click", removeToast);
  toastContainer.appendChild(toast);

  if (duration > 0) {
    setTimeout(removeToast, duration);
  }
}

function buildVideoCellHtml(orderId, packingVideo) {
  const safeId = escapeHtml(orderId);
  const videoName = packingVideo ? String(packingVideo).trim() : "";
  const hasVideo = Boolean(videoName);
  const buttonLabel = hasVideo ? videoName : "Upload Video";
  const buttonTitle = hasVideo
    ? `Click to replace video (${videoName})`
    : "Click to choose a video from your system";
  const previewHref = hasVideo ? `/videos/${encodeURIComponent(videoName)}` : "";

  return `
    <div class="video-cell" data-id="${safeId}">
      <input
        type="file"
        accept="video/*"
        class="video-file-input"
        data-id="${safeId}"
        hidden
      >
      <button
        type="button"
        class="video-upload-btn ${hasVideo ? "has-video" : ""}"
        data-id="${safeId}"
        title="${escapeHtml(buttonTitle)}"
      >
        <span class="video-btn-icon" aria-hidden="true">🎬</span>
        <span class="video-btn-text">${escapeHtml(buttonLabel)}</span>
      </button>
      ${
        hasVideo
          ? `<a class="video-preview-link" href="${previewHref}" target="_blank" rel="noopener">Preview</a>`
          : ""
      }
    </div>
  `;
}

function isAllowedVideoFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith("video/")) return true;
  const lower = String(file.name || "").toLowerCase();
  return ALLOWED_VIDEO_EXTS.some((ext) => lower.endsWith(ext));
}

async function loadOrders() {
  try {
    const res = await fetch("/orders/admin/orders", {
      credentials: "include",
    });

    if (!res.ok) {
      showToast("Authentication required", "Please log in as admin.", "error");
      setTimeout(() => {
        window.location.href = "/login.html";
      }, 900);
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
        (s) =>
          `<option value="${s}" ${o.status === s ? "selected" : ""}>${formatStatus(s)}</option>`
      ).join("");

      tr.innerHTML = `
        <td>#${escapeHtml(o.order_id)}</td>
        <td>${escapeHtml(o.email || o.user_id)}</td>
        <td>${escapeHtml(o.product_name)}</td>
        <td>₹${escapeHtml(o.total_amount)}</td>
        <td>
          <select
            class="status-select"
            data-id="${escapeHtml(o.order_id)}"
            data-prev-status="${escapeHtml(o.status)}"
          >
            ${optionsHtml}
          </select>
        </td>
        <td>${escapeHtml(new Date(o.created_at).toLocaleString())}</td>
        <td>${buildVideoCellHtml(o.order_id, o.packing_video)}</td>
      `;

      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Order load failed:", err);
    loading.textContent = "Failed to load orders";
    showToast("Failed to load orders", "Please try refreshing the page.", "error");
  }
}

document.addEventListener("click", (e) => {
  const uploadBtn = e.target.closest(".video-upload-btn");
  if (!uploadBtn) return;

  const cell = uploadBtn.closest(".video-cell");
  const fileInput = cell ? cell.querySelector(".video-file-input") : null;
  if (fileInput && !uploadBtn.disabled) {
    fileInput.click();
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.classList.contains("status-select")) {
    const select = e.target;
    const orderId = select.dataset.id;
    const previousStatus = select.dataset.prevStatus || "";
    const status = select.value;

    select.disabled = true;
    try {
      const res = await fetch("/orders/admin/orders/update", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderId, status }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        select.value = previousStatus;
        showToast(
          "Status update failed",
          data.message || `Could not update Order #${orderId}.`,
          "error"
        );
        return;
      }

      select.dataset.prevStatus = status;
      showToast(
        "Status Updated",
        `Order #${orderId} status changed to ${formatStatus(status)}.`,
        "success"
      );
    } catch (err) {
      console.error("Status update error:", err);
      select.value = previousStatus;
      showToast(
        "Status update failed",
        "Network error while updating order status.",
        "error"
      );
    } finally {
      select.disabled = false;
    }
    return;
  }

  if (e.target.classList.contains("video-file-input")) {
    const fileInput = e.target;
    const orderId = fileInput.dataset.id;
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;

    if (!isAllowedVideoFile(file)) {
      fileInput.value = "";
      showToast(
        "Invalid file type",
        "Please select a video file (.mp4, .webm, .ogg, .mov, .m4v, .avi, .mkv).",
        "error"
      );
      return;
    }

    const cell = fileInput.closest(".video-cell");
    const uploadBtn = cell ? cell.querySelector(".video-upload-btn") : null;
    const textEl = uploadBtn ? uploadBtn.querySelector(".video-btn-text") : null;
    const prevText = textEl ? textEl.textContent : "";

    if (uploadBtn) uploadBtn.disabled = true;
    if (textEl) textEl.textContent = "Uploading...";

    const formData = new FormData();
    formData.append("order_id", orderId);
    formData.append("video", file);

    try {
      const res = await fetch("/orders/admin/orders/video", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (textEl) textEl.textContent = prevText;
        showToast(
          "Video upload failed",
          data.message || `Could not upload video for Order #${orderId}.`,
          "error"
        );
        return;
      }

      if (cell) {
        cell.outerHTML = buildVideoCellHtml(orderId, data.packing_video);
      }

      showToast(
        "Video Uploaded",
        `Packing video saved for Order #${orderId}.`,
        "success"
      );
    } catch (err) {
      console.error("Video upload error:", err);
      if (textEl) textEl.textContent = prevText;
      showToast(
        "Video upload failed",
        "Server error while uploading packing video.",
        "error"
      );
    } finally {
      if (uploadBtn) uploadBtn.disabled = false;
      fileInput.value = "";
    }
  }
});

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    await fetch("/logout", { method: "POST", credentials: "include" });
    location.href = "/login.html";
  });
}

loadOrders();
