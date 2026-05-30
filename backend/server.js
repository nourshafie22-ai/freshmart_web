const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const JWT_SECRET = "simple_supermarket_secret";
const DB_FILE = path.join(__dirname, "database.json");
const EMAIL_OUTBOX_FILE = path.join(__dirname, "email-outbox.json");
const ENV_FILE = path.join(__dirname, ".env");

function loadEnvFile() {
  if (!fs.existsSync(ENV_FILE)) return;

  const lines = fs.readFileSync(ENV_FILE, "utf-8").split(/\r?\n/);

  lines.forEach((line) => {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith("#")) return;

    const separatorIndex = trimmedLine.indexOf("=");

    if (separatorIndex === -1) return;

    const key = trimmedLine.slice(0, separatorIndex).trim();
    let value = trimmedLine.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  });
}

loadEnvFile();

function readDB() {
  const data = fs.readFileSync(DB_FILE, "utf-8");
  return JSON.parse(data);
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function generateId() {
  return Date.now().toString();
}

function normalizeRecordId(record) {
  const id = record.id || record._id || generateId();

  return {
    ...record,
    id,
    _id: id
  };
}

function getRecordId(record) {
  return record && (record.id || record._id) ? String(record.id || record._id) : "";
}

function idsMatch(left, right) {
  if (left === undefined || left === null || right === undefined || right === null) {
    return false;
  }

  return String(left) === String(right);
}

function preventResponseCaching(res) {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");
}

function createToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, {
    expiresIn: "7d"
  });
}

function createMailTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    tls: {
      rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false"
    },
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function getMissingEmailSettings() {
  return ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter((key) => !process.env[key]);
}

function formatOrderItemsForEmail(checkedItems) {
  return checkedItems.map((item) => {
    const product = item.product;
    const orderItem = item.orderItem;

    return {
      name: product.name,
      quantity: orderItem.quantity,
      price: orderItem.price,
      subtotal: orderItem.quantity * orderItem.price
    };
  });
}

function buildOrderEmail(user, order, checkedItems) {
  const orderItems = formatOrderItemsForEmail(checkedItems);
  const itemLines = orderItems.map((item) => {
    return `- ${item.name} x ${item.quantity} = EGP ${item.subtotal}`;
  }).join("\n");

  const itemRows = orderItems.map((item) => `
    <tr>
      <td style="padding: 10px; border-bottom: 1px solid #dfe8e2;">${item.name}</td>
      <td style="padding: 10px; border-bottom: 1px solid #dfe8e2; text-align: center;">${item.quantity}</td>
      <td style="padding: 10px; border-bottom: 1px solid #dfe8e2; text-align: right;">EGP ${item.price}</td>
      <td style="padding: 10px; border-bottom: 1px solid #dfe8e2; text-align: right;">EGP ${item.subtotal}</td>
    </tr>
  `).join("");

  return {
    subject: `FreshMart order placed - #${order.id}`,
    text: [
      `Hi ${user.name},`,
      "",
      "Your FreshMart order has been placed successfully.",
      "",
      `Order ID: ${order.id}`,
      `Status: ${order.status}`,
      `Payment: ${order.paymentMethod}`,
      `Address: ${order.address}`,
      "",
      "Items:",
      itemLines,
      "",
      `Total: EGP ${order.totalPrice}`,
      "",
      "Thank you for shopping with FreshMart."
    ].join("\n"),
    html: `
      <div style="font-family: Segoe UI, Arial, sans-serif; color: #17211b; line-height: 1.5;">
        <h2 style="color: #086232;">Your FreshMart order has been placed</h2>
        <p>Hi ${user.name}, your order is confirmed.</p>
        <p><strong>Order ID:</strong> ${order.id}</p>
        <p><strong>Status:</strong> ${order.status}</p>
        <p><strong>Payment:</strong> ${order.paymentMethod}</p>
        <p><strong>Address:</strong> ${order.address}</p>
        <table style="width: 100%; max-width: 680px; border-collapse: collapse; margin-top: 18px;">
          <thead>
            <tr style="background: #e8f7ef;">
              <th style="padding: 10px; text-align: left;">Product</th>
              <th style="padding: 10px; text-align: center;">Qty</th>
              <th style="padding: 10px; text-align: right;">Price</th>
              <th style="padding: 10px; text-align: right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
        <h3 style="color: #086232;">Total: EGP ${order.totalPrice}</h3>
        <p>Thank you for shopping with FreshMart.</p>
      </div>
    `
  };
}

function saveEmailToOutbox(email) {
  let outbox = [];

  if (fs.existsSync(EMAIL_OUTBOX_FILE)) {
    const savedOutbox = JSON.parse(fs.readFileSync(EMAIL_OUTBOX_FILE, "utf-8"));

    if (Array.isArray(savedOutbox)) {
      outbox = savedOutbox;
    } else if (Array.isArray(savedOutbox.value)) {
      outbox = savedOutbox.value;
    }
  }

  outbox.push({
    ...email,
    savedAt: new Date().toISOString()
  });

  fs.writeFileSync(EMAIL_OUTBOX_FILE, JSON.stringify(outbox, null, 2));
}

async function sendOrderConfirmationEmail(user, order, checkedItems) {
  const emailContent = buildOrderEmail(user, order, checkedItems);
  const email = {
    from: process.env.EMAIL_FROM || process.env.SMTP_USER || "FreshMart <no-reply@freshmart.local>",
    to: user.email,
    ...emailContent
  };

  const transporter = createMailTransporter();

  if (!transporter) {
    saveEmailToOutbox(email);
    return {
      sent: false,
      savedToOutbox: true,
      to: user.email,
      reason: `Missing email settings: ${getMissingEmailSettings().join(", ")}`
    };
  }

  await transporter.sendMail(email);
  return { sent: true, savedToOutbox: false, to: user.email, reason: "" };
}

function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer")) {
      return res.status(401).json({ message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const db = readDB();
    const user = db.users.find((u) => u.id === decoded.id);

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    req.user = {
      id: user.id,
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    next();
  } catch (error) {
    res.status(401).json({ message: "Invalid token" });
  }
}

function adminOnly(req, res, next) {
  if (req.user && req.user.role === "admin") {
    next();
  } else {
    res.status(403).json({ message: "Admin only" });
  }
}

app.get("/", (req, res) => {
  res.send("Simple supermarket backend is running");
});

// Register
app.post("/api/auth/register", async (req, res) => {
  try {
    const db = readDB();

    const { name, email, password } = req.body;

    const existingUser = db.users.find((user) => user.email === email);

    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const userId = generateId();
    const newUser = {
      id: userId,
      _id: userId,
      name,
      email,
      password: hashedPassword,
      role: "customer"
    };

    db.users.push(newUser);
    writeDB(db);

    res.status(201).json({
      message: "Registered successfully",
      user: {
        id: newUser.id,
        _id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Registration failed" });
  }
});

// Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const db = readDB();

    const { email, password } = req.body;

    const user = db.users.find((user) => user.email === email);

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.json({
      token: createToken(user.id),
      user: {
        id: user.id,
        _id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Login failed" });
  }
});

// Get all products
app.get("/api/products", (req, res) => {
  try {
    const db = readDB();

    const products = db.products.map(normalizeRecordId);

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: "Failed to load products" });
  }
});

// Add product - admin only
app.post("/api/products", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();

    const productId = generateId();
    const newProduct = {
      id: productId,
      _id: productId,
      name: req.body.name,
      category: req.body.category,
      price: Number(req.body.price),
      stock: Number(req.body.stock),
      image: req.body.image,
      description: req.body.description || ""
    };

    db.products.push(newProduct);
    writeDB(db);

    res.status(201).json({
      ...newProduct,
      _id: newProduct.id
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to add product" });
  }
});

// Delete product - admin only
app.delete("/api/products/:id", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();

    db.products = db.products.filter(
      (product) => product.id !== req.params.id && product._id !== req.params.id
    );

    writeDB(db);

    res.json({ message: "Product deleted" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete product" });
  }
});

// Update product stock - admin only
app.patch("/api/products/:id/stock", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();
    const product = db.products.find(
      (product) => product.id === req.params.id || product._id === req.params.id
    );

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const change = Number(req.body.change || 0);
    const nextStock = Number(product.stock) + change;

    if (!Number.isInteger(change) || change === 0) {
      return res.status(400).json({ message: "Stock change must be a non-zero whole number" });
    }

    if (nextStock < 0) {
      return res.status(400).json({ message: "Stock cannot be less than zero" });
    }

    product.stock = nextStock;

    writeDB(db);

    res.json(normalizeRecordId(product));
  } catch (error) {
    res.status(500).json({ message: "Failed to update stock" });
  }
});

// Place order
app.post("/api/orders", protect, async (req, res) => {
  try {
    if (req.user.role === "admin") {
      return res.status(403).json({ message: "Admin accounts cannot place customer orders" });
    }

    const db = readDB();

    const { items, address, paymentMethod } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: "No order items" });
    }

    const checkedItems = [];

    for (const item of items) {
      const productId = item.product || item.productId;
      const quantity = Number(item.quantity);
      const product = db.products.find(
        (p) => p.id === productId || p._id === productId
      );

      if (!product) {
        return res.status(404).json({ message: "One of the products was not found" });
      }

      if (!Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ message: "Invalid product quantity" });
      }

      if (Number(product.stock) < quantity) {
        return res.status(400).json({
          message: `Only ${product.stock} item(s) left for ${product.name}`
        });
      }

      checkedItems.push({
        product,
        orderItem: {
          product: product.id,
          quantity,
          price: Number(product.price)
        }
      });
    }

    const orderId = generateId();

    const newOrder = {
      id: orderId,
      _id: orderId,
      user: req.user.id,
      items: checkedItems.map((item) => item.orderItem),
      totalPrice: checkedItems.reduce((total, item) => {
        return total + item.orderItem.price * item.orderItem.quantity;
      }, 0),
      address,
      paymentMethod,
      status: "Confirmed",
      createdAt: new Date().toISOString()
    };

    checkedItems.forEach((item) => {
      item.product.stock = Number(item.product.stock) - item.orderItem.quantity;
    });

    db.orders.push(newOrder);
    writeDB(db);

    let emailStatus = { sent: false, savedToOutbox: false, to: req.user.email, reason: "" };

    try {
      emailStatus = await sendOrderConfirmationEmail(req.user, newOrder, checkedItems);
    } catch (emailError) {
      emailStatus = {
        sent: false,
        savedToOutbox: false,
        to: req.user.email,
        reason: emailError.message
      };
      console.error("Order confirmation email failed:", emailError.message);
    }

    res.status(201).json({
      ...newOrder,
      emailSent: emailStatus.sent,
      emailSavedToOutbox: emailStatus.savedToOutbox,
      emailTo: emailStatus.to,
      emailError: emailStatus.reason
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to place order" });
  }
});

// Customer orders
app.get("/api/orders/my-orders", protect, (req, res) => {
  try {
    preventResponseCaching(res);

    const db = readDB();

    const myOrders = db.orders
      .filter((order) => idsMatch(order.user, req.user.id))
      .map((order) => ({
        ...order,
        id: getRecordId(order),
        _id: getRecordId(order),
        items: order.items.map((item) => {
          const productId = item.product || item.productId;
          const product = db.products.find(
            (p) => p.id === productId || p._id === productId
          );

          return {
            ...item,
            product: product
              ? {
                  ...normalizeRecordId(product)
                }
              : null
          };
        })
      }));

    res.json(myOrders);
  } catch (error) {
    res.status(500).json({ message: "Failed to load orders" });
  }
});

// Admin: all orders
app.get("/api/orders", protect, adminOnly, (req, res) => {
  try {
    preventResponseCaching(res);

    const db = readDB();

    const orders = db.orders.map((order) => {
      const user = db.users.find((u) => idsMatch(u.id, order.user) || idsMatch(u._id, order.user));

      return {
        ...order,
        id: getRecordId(order),
        _id: getRecordId(order),
        user: user
          ? {
              id: user.id,
              _id: user.id,
              name: user.name,
              email: user.email
            }
          : null,
        items: order.items.map((item) => {
          const productId = item.product || item.productId;
          const product = db.products.find(
            (p) => p.id === productId || p._id === productId
          );

          return {
            ...item,
            product: product
              ? {
                  ...normalizeRecordId(product)
                }
              : null
          };
        })
      };
    });

    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: "Failed to load admin orders" });
  }
});

// Admin: update order status
app.put("/api/orders/:id/status", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();

    const order = db.orders.find((order) => idsMatch(getRecordId(order), req.params.id));

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const nextStatus = req.body.status;
    const previousStatus = order.status;

    if (!["Confirmed", "Pending", "Processing", "Delivered", "Cancelled"].includes(nextStatus)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    if (nextStatus === "Cancelled" && previousStatus !== "Cancelled") {
      order.items.forEach((item) => {
        const productId = item.product || item.productId;
        const product = db.products.find(
          (product) => product.id === productId || product._id === productId
        );

        if (product) {
          product.stock = Number(product.stock) + Number(item.quantity);
        }
      });
    }

    order.status = nextStatus;

    writeDB(db);

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status" });
  }
});

// Admin: delete order
app.delete("/api/orders/:id", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();
    const originalOrderCount = db.orders.length;

    db.orders = db.orders.filter((order) => !idsMatch(getRecordId(order), req.params.id));

    if (db.orders.length === originalOrderCount) {
      return res.status(404).json({ message: "Order not found" });
    }

    writeDB(db);

    res.json({ message: "Order deleted", deletedOrderId: String(req.params.id) });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete order" });
  }
});


app.use(express.static(path.join(__dirname, "../frontend")));

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});
app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
