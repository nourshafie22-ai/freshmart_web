const express = require("express");
const cors = require("cors");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const JWT_SECRET = "simple_supermarket_secret";
const DB_FILE = "./database.json";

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

function createToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, {
    expiresIn: "7d"
  });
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

    const newUser = {
      id: generateId(),
      _id: generateId(),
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
  const db = readDB();

  const products = db.products.map((product) => ({
    ...product,
    _id: product.id
  }));

  res.json(products);
});

// Add product - admin only
app.post("/api/products", protect, adminOnly, (req, res) => {
  try {
    const db = readDB();

    const newProduct = {
      id: generateId(),
      _id: generateId(),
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

// Place order
app.post("/api/orders", protect, (req, res) => {
  try {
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
      status: "Pending",
      createdAt: new Date().toISOString()
    };

    checkedItems.forEach((item) => {
      item.product.stock = Number(item.product.stock) - item.orderItem.quantity;
    });

    db.orders.push(newOrder);
    writeDB(db);

    res.status(201).json(newOrder);
  } catch (error) {
    res.status(500).json({ message: "Failed to place order" });
  }
});

// Customer orders
app.get("/api/orders/my-orders", protect, (req, res) => {
  try {
    const db = readDB();

    const myOrders = db.orders
      .filter((order) => order.user === req.user.id)
      .map((order) => ({
        ...order,
        _id: order.id,
        items: order.items.map((item) => {
          const productId = item.product || item.productId;
          const product = db.products.find(
            (p) => p.id === productId || p._id === productId
          );

          return {
            ...item,
            product: product
              ? {
                  ...product,
                  _id: product.id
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
    const db = readDB();

    const orders = db.orders.map((order) => {
      const user = db.users.find((u) => u.id === order.user || u._id === order.user);

      return {
        ...order,
        _id: order.id,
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
                  ...product,
                  _id: product.id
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

    const order = db.orders.find(
      (order) => order.id === req.params.id || order._id === req.params.id
    );

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    order.status = req.body.status;

    writeDB(db);

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status" });
  }
});
app.use(express.static(path.join(__dirname, "../frontend")));

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
