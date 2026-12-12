require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
app.use(cors());
app.use(express.json());
const SECRET = process.env.JWT_SECRET || "shop-secret";

const User = mongoose.model("User", {
  name: String,
  email: { type: String, unique: true },
  password: String,
  role: { type: String, default: "user" },
});
const Product = mongoose.model("Product", {
  name: String,
  price: Number,
  category: String,
  icon: { type: String, default: "🛍️" },
});
const Order = mongoose.model("Order", {
  user: String,
  userName: String,
  items: [{ name: String, price: Number, qty: Number }],
  total: Number,
  address: String,
  status: { type: String, default: "Placed" },
  createdAt: { type: Date, default: Date.now },
});

const h = (fn) => (req, res, next) =>
  fn(req, res, next).catch((e) => res.status(500).json({ error: e.message }));
const sign = (u) =>
  jwt.sign({ id: String(u._id), role: u.role, name: u.name }, SECRET, { expiresIn: "7d" });
const auth = (req, res, next) => {
  try {
    req.user = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: "Pehle login karo" });
  }
};
const admin = (req, res, next) =>
  req.user.role === "admin" ? next() : res.status(403).json({ error: "Sirf admin" });

// Auth
app.post("/api/register", h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: "Sab fields bharo" });
  if (await User.findOne({ email })) return res.status(400).json({ error: "Email pehle se registered hai" });
  const u = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  res.json({ token: sign(u), user: { name: u.name, role: u.role } });
}));

app.post("/api/login", h(async (req, res) => {
  const u = await User.findOne({ email: req.body.email });
  if (!u || !(await bcrypt.compare(req.body.password || "", u.password)))
    return res.status(400).json({ error: "Galat email ya password" });
  res.json({ token: sign(u), user: { name: u.name, role: u.role } });
}));

// Products
app.get("/api/products", h(async (req, res) => {
  const { q = "", category = "" } = req.query;
  const f = { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") };
  if (category) f.category = category;
  res.json(await Product.find(f));
}));
app.post("/api/products", auth, admin, h(async (req, res) => res.json(await Product.create(req.body))));
app.delete("/api/products/:id", auth, admin, h(async (req, res) => {
  await Product.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

// Orders
app.post("/api/orders", auth, h(async (req, res) => {
  const { items = [], address } = req.body;
  if (!items.length || !address) return res.status(400).json({ error: "Cart ya address khali hai" });
  const lines = [];
  for (const it of items) {
    const p = await Product.findById(it.id);
    if (p) lines.push({ name: p.name, price: p.price, qty: it.qty });
  }
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  res.json(await Order.create({ user: req.user.id, userName: req.user.name, items: lines, total, address }));
}));
app.get("/api/orders", auth, h(async (req, res) => {
  const f = req.user.role === "admin" ? {} : { user: req.user.id };
  res.json(await Order.find(f).sort({ createdAt: -1 }));
}));
app.put("/api/orders/:id", auth, admin, h(async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (o.status === "Placed") o.status = "Shipped";
  else if (o.status === "Shipped") o.status = "Delivered";
  await o.save();
  res.json(o);
}));

// Admin stats
app.get("/api/stats", auth, admin, h(async (req, res) => {
  const orders = await Order.find();
  res.json({
    products: await Product.countDocuments(),
    users: await User.countDocuments(),
    orders: orders.length,
    revenue: orders.reduce((s, o) => s + o.total, 0),
  });
}));

mongoose.connect(process.env.MONGO_URI).then(async () => {
  if (!(await User.findOne({ role: "admin" })))
    await User.create({ name: "Admin", email: "admin@shop.com", password: await bcrypt.hash("admin123", 10), role: "admin" });
  if (!(await Product.countDocuments()))
    await Product.insertMany([
      { name: "Headphones", price: 1499, category: "Electronics", icon: "🎧" },
      { name: "Smart Watch", price: 2999, category: "Electronics", icon: "⌚" },
      { name: "Phone Case", price: 299, category: "Electronics", icon: "📱" },
      { name: "T-Shirt", price: 499, category: "Fashion", icon: "👕" },
      { name: "Sneakers", price: 1999, category: "Fashion", icon: "👟" },
      { name: "Backpack", price: 899, category: "Fashion", icon: "🎒" },
      { name: "Coffee Mug", price: 199, category: "Home", icon: "☕" },
      { name: "Desk Lamp", price: 649, category: "Home", icon: "💡" },
    ]);
  app.listen(process.env.PORT || 5000, () => console.log("Server on 5000"));
});
