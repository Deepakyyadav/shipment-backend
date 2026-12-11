require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const fs = require("fs");

const app = express();
app.use(cors());
app.use(express.json());

const Shipment = mongoose.model("Shipment", {
  shipmentId: String,
  pickup: String,
  drop: String,
  status: { type: String, default: "Pending" },
});

// GET: saari shipments
app.get("/shipments", async (req, res) => res.json(await Shipment.find()));

// POST: nayi shipment
app.post("/shipments", async (req, res) =>
  res.json(await Shipment.create(req.body))
);

// PUT: status aage badhao
app.put("/shipments/:id", async (req, res) => {
  const s = await Shipment.findById(req.params.id);
  if (s.status === "Pending") s.status = "In Transit";
  else if (s.status === "In Transit") s.status = "Delivered";
  await s.save();
  res.json(s);
});

// DELETE: shipment hatao
app.delete("/shipments/:id", async (req, res) => {
  await Shipment.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

(async () => {
  let uri = process.env.MONGO_URI;
  if (!uri) {
    // .env nahi hai to local database apne aap chalega (account ki zarurat nahi)
    const { MongoMemoryServer } = require("mongodb-memory-server");
    fs.mkdirSync("./data", { recursive: true });
    const mongod = await MongoMemoryServer.create({
      instance: { dbPath: "./data", storageEngine: "wiredTiger" },
    });
    uri = mongod.getUri();
  }
  await mongoose.connect(uri);
  app.listen(process.env.PORT || 5000, () => console.log("Server on 5000"));
})();
