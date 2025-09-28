// redisLockApp.js with redis lock 
const express = require("express");
const Knex = require("knex");
const Redis = require("ioredis");

const knex = Knex({
  client: "pg",
  connection: {
    host: "127.0.0.1",
    user: "postgres",
    password: "postgrespass",
    database: "auth_db"
  }
});

const redis = new Redis();
const app = express();
app.use(express.json());

// Helper: acquire Redis lock with retries
async function acquireLock(key, value, ttl = 5, retries = 5, delay = 200) {
  for (let i = 0; i < retries; i++) {
    const lockAcquired = await redis.set(key, value, "NX", "EX", ttl);
    if (lockAcquired) return true;

    // wait before retry
    await new Promise((r) => setTimeout(r, delay));
  }
  return false;
}

app.post("/order", async (req, res) => {
  const { productId, userId, quantity } = req.body;

  const lockKey = `lock:product:${productId}`;
  const lockValue = Date.now() + Math.random();

  let lockAcquired = false;

  try {
    lockAcquired = await acquireLock(lockKey, lockValue, 5, 10, 100); // retry 10 times, 100ms gap
    if (!lockAcquired) {
      return res.status(429).json({ error: "Could not acquire lock, try again later" });
    }

    let orderPlaced = false;

    await knex.transaction(async (trx) => {
      const product = await trx("sale_products")
        .where("id", productId)
        .forUpdate()
        .first();

      if (!product || product.stock < quantity) {
        throw new Error("Out of stock");
      }

      // update stock
      await trx("sale_products")
        .where("id", productId)
        .update({ stock: product.stock - quantity });

      // insert order
      await trx("sale_orders").insert({
        product_id: productId,
        user_id: userId,
        quantity
      });

      orderPlaced = true;
    });

    if (orderPlaced) {
      res.json({ success: true, message: "Order placed!" });
    }
  } catch (err) {
    console.error(err.message);
    res.status(400).json({ error: err.message });
  } finally {
    // release lock
    if (lockAcquired) {
      const val = await redis.get(lockKey);
      if (val === lockValue.toString()) {
        await redis.del(lockKey);
      }
    }
  }
});

app.listen(3005, () => {
  console.log("Order service running on port 3005");
});