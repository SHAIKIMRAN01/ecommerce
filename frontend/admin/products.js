const tbody = document.querySelector("#productsTable tbody");
const loading = document.getElementById("loading");
const addBtn = document.getElementById("addProductBtn");
const logoutBtn = document.getElementById("logoutBtn");
const discountBtn = document.getElementById("discountBtn");

discountBtn.addEventListener("click", () => {
  location.href = "/admin/discount.html";
});

addBtn.addEventListener("click", () => {
  location.href = "/admin/add-product.html";
});

async function loadProducts() {
  try {
    const res = await fetch("/admin/products", {
      credentials: "include",
    });

    if (!res.ok) {
      alert("Admin login required");
      location.href = "/login.html";
      return;
    }

    const products = await res.json();
    loading.style.display = "none";
    tbody.innerHTML = "";

    if (!products.length) {
      tbody.innerHTML = "<tr><td colspan='6'>No products found</td></tr>";
      return;
    }

    products.forEach((p) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${p.product_id}</td>
        <td>${p.name}</td>
        <td>₹${p.price}</td>
        <td>${p.stock}</td>
        <td>${p.is_active ? "Active" : "Inactive"}</td>
        <td>
          <button class="toggle-btn" data-id="${p.product_id}" data-active="${p.is_active ? 1 : 0}">
            ${p.is_active ? "Deactivate" : "Activate"}
          </button>
          <button class="delete-btn" data-id="${p.product_id}">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Failed to load products", err);
    loading.textContent = "Failed to load products";
  }
}

tbody.addEventListener("click", async (e) => {
  const id = e.target.dataset.id;
  if (!id) return;

  if (e.target.classList.contains("toggle-btn")) {
    const currentlyActive = e.target.dataset.active === "1";
    await fetch(`/admin/products/${id}`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !currentlyActive }),
    });
    loadProducts();
  } else if (e.target.classList.contains("delete-btn")) {
    if (!confirm("Delete this product?")) return;
    const res = await fetch(`/admin/products/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (!data.success) {
      alert(data.message || "Could not delete product");
    }
    loadProducts();
  }
});

logoutBtn.addEventListener("click", async () => {
  await fetch("/logout", { method: "POST", credentials: "include" });
  location.href = "/login.html";
});

loadProducts();
