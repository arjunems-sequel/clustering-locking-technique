// worker.js
const amqp = require("amqplib");
const knex = require("./db");

const QUEUE = "order_queue";
const FAILED_QUEUE = "order_failed_queue";
const RABBIT_URL = process.env.RABBIT_URL || "amqp://localhost";

const MAX_ATTEMPTS = 5;
const PREFETCH = 1;

async function processOrder(order) {
  return await knex.transaction(async (trx) => {
    const product = await trx("sale_products")
      .where("id", order.productId)
      .forUpdate()
      .first();

    if (!product) {
      throw new Error("Product not found");
    }

    if (product.stock < order.quantity) {
      return { success: false, reason: "Out of stock" };
    }

    await trx("sale_products")
      .where("id", order.productId)
      .update({
        stock: product.stock - order.quantity,
        updated_at: trx.fn.now(),
      });

    const [created] = await trx("sale_orders")
      .insert({
        product_id: order.productId,
        user_id: order.userId,
        quantity: order.quantity,
        status: "confirmed",
        created_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning("*");

    return { success: true, order: created };
  });
}

async function startWorker() {
  const conn = await amqp.connect(RABBIT_URL);
  const ch = await conn.createChannel();
  await ch.assertQueue(QUEUE, { durable: true });
  await ch.assertQueue(FAILED_QUEUE, { durable: true });
  await ch.prefetch(PREFETCH);

  console.log("👷 Worker started, waiting for messages...");

  ch.consume(
    QUEUE,
    async (msg) => {
      if (!msg) return;

      let order;
      try {
        order = JSON.parse(msg.content.toString());
      } catch (e) {
        console.error("Invalid message JSON:", e);
        ch.ack(msg);
        return;
      }

      const attempts = (msg.properties.headers && msg.properties.headers.attempts) || 0;
      const correlationId = msg.properties.correlationId;
      const replyTo = msg.properties.replyTo;

      try {
        const result = await processOrder(order);

        if (result.success) {
          console.log(`✅ Order processed for user=${order.userId}`);
          if (replyTo) {
            ch.sendToQueue(
              replyTo,
              Buffer.from(JSON.stringify(result)),
              { correlationId }
            );
          }
          ch.ack(msg);
        } else {
          console.log(`❌ Out of stock for product ${order.productId}`);
          await ch.sendToQueue(
            FAILED_QUEUE,
            Buffer.from(JSON.stringify({ order, reason: result.reason })),
            { persistent: true }
          );
          if (replyTo) {
            ch.sendToQueue(
              replyTo,
              Buffer.from(JSON.stringify({ success: false, reason: result.reason })),
              { correlationId }
            );
          }
          ch.ack(msg);
        }
      } catch (err) {
        console.error("Worker error:", err.message);
        if (attempts < MAX_ATTEMPTS) {
          const headers = { ...msg.properties.headers, attempts: attempts + 1 };
          await ch.sendToQueue(QUEUE, msg.content, {
            persistent: true,
            headers,
            correlationId,
            replyTo,
          });
          ch.ack(msg);
        } else {
          await ch.sendToQueue(
            FAILED_QUEUE,
            Buffer.from(JSON.stringify({ order, reason: err.message })),
            { persistent: true }
          );
          if (replyTo) {
            ch.sendToQueue(
              replyTo,
              Buffer.from(JSON.stringify({ success: false, reason: err.message })),
              { correlationId }
            );
          }
          ch.ack(msg);
        }
      }
    },
    { noAck: false }
  );
}

startWorker().catch((e) => {
  console.error("Worker failed to start:", e);
  process.exit(1);
});