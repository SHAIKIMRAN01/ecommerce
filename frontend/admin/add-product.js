const form = document.getElementById("productForm");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(form);
  const isActiveChecked = form.querySelector("input[name='is_active']").checked;
  formData.set("is_active", isActiveChecked ? "1" : "0");

  try {
    const res = await fetch("/admin/products/add", {
      method: "POST",
      credentials: "include",
      body: formData,
    });

    const data = await res.json();

    if (res.ok && data.success) {
      alert("Product added successfully");
      location.href = "/admin/products.html";
    } else {
      alert(data.message || "Failed to add product");
    }
  } catch (err) {
    console.error("Add product failed:", err);
    alert("Server error while adding product");
  }
});
