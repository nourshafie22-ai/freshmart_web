document.addEventListener("DOMContentLoaded", () => {
  protectAdminPage();

  const productForm = document.getElementById("productForm");

  if (productForm) {
    productForm.addEventListener("submit", addProduct);
  }

  loadAdminProducts();
  loadAdminOrders();
});

function protectAdminPage() {
  const user = getUser();

  if (!user || user.role !== "admin") {
    alert("Access denied. Admins only.");
    window.location.href = "login.html";
  }
}

async function addProduct(event) {
  event.preventDefault();

  const token = getToken();

  const product = {
    name: document.getElementById("productName").value,
    category: document.getElementById("productCategory").value,
    price: Number(document.getElementById("productPrice").value),
    stock: Number(document.getElementById("productStock").value),
    image: document.getElementById("productImage").value,
    description: document.getElementById("productDescription").value
  };

  try {
    const response = await fetch(`${API_BASE_URL}/products`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(product)
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage("adminMessage", data.message || "Failed to add product", "error");
      return;
    }

    showMessage("adminMessage", "Product added successfully.", "success");

    document.getElementById("productForm").reset();
    loadAdminProducts();

  } catch (error) {
    showMessage("adminMessage", "Server error. Try again later.", "error");
  }
}

async function loadAdminProducts() {
  const container = document.getElementById("admin-products");

  if (!container) return;

  container.innerHTML = "<p>Loading products...</p>";

  try {
    const response = await fetch(`${API_BASE_URL}/products`);
    const products = await response.json();

    if (products.length === 0) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = products.map(product => `
      <div class="admin-product">
        <img src="${product.image}" alt="${product.name}" />

        <div>
          <h4>${product.name}</h4>
          <p>Category: ${product.category}</p>
          <p>Price: EGP ${product.price}</p>
          <p>Stock: ${product.stock}</p>
        </div>

        <button class="btn danger" onclick="deleteProduct('${product._id}')">
          Delete
        </button>
      </div>
    `).join("");

  } catch (error) {
    container.innerHTML = "<p>Failed to load products.</p>";
  }
}

async function deleteProduct(productId) {
  const token = getToken();

  const confirmDelete = confirm("Are you sure you want to delete this product?");

  if (!confirmDelete) return;

  try {
    const response = await fetch(`${API_BASE_URL}/products/${productId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      alert("Failed to delete product.");
      return;
    }

    loadAdminProducts();

  } catch (error) {
    alert("Server error.");
  }
}

async function loadAdminOrders() {
  const container = document.getElementById("admin-orders");

  if (!container) return;

  const token = getToken();

  container.innerHTML = "<p>Loading orders...</p>";

  try {
    const response = await fetch(`${API_BASE_URL}/orders`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const orders = await response.json();

    if (!response.ok) {
      container.innerHTML = "<p>Failed to load orders.</p>";
      return;
    }

    if (orders.length === 0) {
      container.innerHTML = "<p>No orders found.</p>";
      return;
    }

    container.innerHTML = orders.map(order => `
      <div class="order-card">
        <h3>Order ID: ${order._id}</h3>
        <p>Customer: ${order.user?.name || "Unknown"}</p>
        <p>Email: ${order.user?.email || "Unknown"}</p>
        <p>Total: EGP ${order.totalPrice}</p>
        <p>Address: ${order.address}</p>
        <p>Status: <strong>${order.status}</strong></p>

        <select onchange="updateOrderStatus('${order._id}', this.value)">
          <option value="Pending" ${order.status === "Pending" ? "selected" : ""}>Pending</option>
          <option value="Processing" ${order.status === "Processing" ? "selected" : ""}>Processing</option>
          <option value="Delivered" ${order.status === "Delivered" ? "selected" : ""}>Delivered</option>
          <option value="Cancelled" ${order.status === "Cancelled" ? "selected" : ""}>Cancelled</option>
        </select>

        <h4>Items:</h4>
        <ul>
          ${order.items.map(item => `
            <li>
              ${item.product?.name || "Product"} -
              Quantity: ${item.quantity} -
              Price: EGP ${item.price}
            </li>
          `).join("")}
        </ul>
      </div>
    `).join("");

  } catch (error) {
    container.innerHTML = "<p>Server error. Try again later.</p>";
  }
}

async function updateOrderStatus(orderId, status) {
  const token = getToken();

  try {
    const response = await fetch(`${API_BASE_URL}/orders/${orderId}/status`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ status })
    });

    if (!response.ok) {
      alert("Failed to update order status.");
      return;
    }

    alert("Order status updated.");

  } catch (error) {
    alert("Server error.");
  }
}