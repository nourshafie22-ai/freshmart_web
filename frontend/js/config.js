const API_BASE_URL = "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("token");
}

function getUser() {
  const user = localStorage.getItem("user");

  if (!user) return null;

  try {
    return JSON.parse(user);
  } catch (error) {
    localStorage.removeItem("user");
    return null;
  }
}

function readStoredArray(key) {
  const value = localStorage.getItem(key);

  if (!value) return [];

  try {
    const parsedValue = JSON.parse(value);
    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch (error) {
    localStorage.removeItem(key);
    return [];
  }
}

function showMessage(elementId, message, type = "success") {
  const element = document.getElementById(elementId);

  if (!element) return;

  element.textContent = message;
  element.style.color = type === "success" ? "green" : "red";
}
