document.addEventListener("DOMContentLoaded", () => {
  updateAuthLinks();

  const registerForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");
  const logoutLink = document.getElementById("logout-link");

  if (registerForm) {
    registerForm.addEventListener("submit", registerUser);
  }

  if (loginForm) {
    loginForm.addEventListener("submit", loginUser);
  }

  if (logoutLink) {
    logoutLink.addEventListener("click", logoutUser);
  }
});

async function registerUser(event) {
  event.preventDefault();

  const name = document.getElementById("registerName").value;
  const email = document.getElementById("registerEmail").value;
  const password = document.getElementById("registerPassword").value;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name, email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage("registerMessage", data.message || "Registration failed", "error");
      return;
    }

    showMessage("registerMessage", "Registration successful. Redirecting...", "success");

    setTimeout(() => {
      window.location.href = "login.html";
    }, 1000);

  } catch (error) {
    showMessage("registerMessage", "Server error. Try again later.", "error");
  }
}

async function loginUser(event) {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage("loginMessage", data.message || "Login failed", "error");
      return;
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    showMessage("loginMessage", "Login successful. Redirecting...", "success");

    setTimeout(() => {
      if (data.user.role === "admin") {
        window.location.href = "admin.html";
      } else {
        window.location.href = "products.html";
      }
    }, 1000);

  } catch (error) {
    showMessage("loginMessage", "Server error. Try again later.", "error");
  }
}

function logoutUser(event) {
  if (event) event.preventDefault();

  localStorage.removeItem("token");
  localStorage.removeItem("user");

  window.location.href = "login.html";
}

function updateAuthLinks() {
  const token = getToken();
  const user = getUser();
  const loginLink = document.getElementById("login-link");
  const logoutLink = document.getElementById("logout-link");

  updateAdminNavigation(user);

  if (token) {
    if (loginLink) loginLink.classList.add("hidden");
    if (logoutLink) logoutLink.classList.remove("hidden");
  } else {
    if (loginLink) loginLink.classList.remove("hidden");
    if (logoutLink) logoutLink.classList.add("hidden");
  }
}

function updateAdminNavigation(user) {
  if (!user || user.role !== "admin") return;

  const productLinks = document.querySelectorAll(".navbar nav a[href='products.html']");

  productLinks.forEach((link) => {
    link.href = "admin.html";
    link.textContent = "Manage Products";
  });
}
