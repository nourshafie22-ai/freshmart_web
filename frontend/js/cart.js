document.addEventListener("DOMContentLoaded", () => {
  updateCartCount();
  displayCart();
  updateCheckoutTotal();
});

function getCart() {
  const cart = localStorage.getItem("cart");
  return cart ? JSON.parse(cart) : [];
}

function saveCart(cart) {
  localStorage.setItem("cart", JSON.stringify(cart));
  updateCartCount();
}

function addToCart(product) {
  const cart = getCart();

  const existingProduct = cart.find(item => item.productId === product._id);

  if (existingProduct) {
    if (Number(existingProduct.quantity) >= Number(product.stock)) {
      alert(`Only ${product.stock} item(s) left in stock.`);
      return;
    }

    existingProduct.quantity += 1;
  } else {
    cart.push({
      productId: product._id,
      name: product.name,
      price: product.price,
      image: product.image,
      stock: product.stock,
      quantity: 1
    });
  }

  saveCart(cart);
  alert("Product added to cart");
}

function removeFromCart(productId) {
  let cart = getCart();

  cart = cart.filter(item => item.productId !== productId);

  saveCart(cart);
  displayCart();
}

function increaseQuantity(productId) {
  const cart = getCart();

  const item = cart.find(product => product.productId === productId);

  if (item) {
    if (Number(item.quantity) >= Number(item.stock)) {
      alert(`Only ${item.stock} item(s) left in stock.`);
      return;
    }

    item.quantity += 1;
  }

  saveCart(cart);
  displayCart();
}

function decreaseQuantity(productId) {
  const cart = getCart();

  const item = cart.find(product => product.productId === productId);

  if (item && item.quantity > 1) {
    item.quantity -= 1;
  }

  saveCart(cart);
  displayCart();
}

function clearCart() {
  localStorage.removeItem("cart");
  updateCartCount();
  displayCart();
}

function calculateCartTotal() {
  const cart = getCart();

  return cart.reduce((total, item) => {
    return total + item.price * item.quantity;
  }, 0);
}

function updateCartCount() {
  const cartCount = document.getElementById("cart-count");

  if (!cartCount) return;

  const cart = getCart();

  const totalItems = cart.reduce((total, item) => {
    return total + item.quantity;
  }, 0);

  cartCount.textContent = totalItems;
}

function displayCart() {
  const container = document.getElementById("cart-container");
  const totalElement = document.getElementById("cart-total");

  if (!container) return;

  const cart = getCart();

  if (cart.length === 0) {
    container.innerHTML = "<p>Your cart is empty.</p>";
    if (totalElement) totalElement.textContent = "0";
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${item.image}" alt="${item.name}" />

      <div>
        <h3>${item.name}</h3>
        <p>Price: EGP ${item.price}</p>
        <p>Subtotal: EGP ${item.price * item.quantity}</p>
      </div>

      <div class="cart-controls">
        <button onclick="decreaseQuantity('${item.productId}')">-</button>
        <span>${item.quantity}</span>
        <button onclick="increaseQuantity('${item.productId}')">+</button>
        <button onclick="removeFromCart('${item.productId}')">Remove</button>
      </div>
    </div>
  `).join("");

  if (totalElement) {
    totalElement.textContent = calculateCartTotal();
  }
}

function updateCheckoutTotal() {
  const checkoutTotal = document.getElementById("checkout-total");

  if (checkoutTotal) {
    checkoutTotal.textContent = calculateCartTotal();
  }
}
