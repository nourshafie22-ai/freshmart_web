const API_BASE_URL = "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("token");
}

function getUser() {
  const user = localStorage.getItem("user");
  return user ? JSON.parse(user) : null;
}

function showMessage(elementId, message, type = "success") {
  const element = document.getElementById(elementId);

  if (!element) return;

  element.textContent = message;
  element.style.color = type === "success" ? "green" : "red";
}