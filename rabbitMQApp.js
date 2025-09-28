// rabbitMQApp.js
const express = require("express");
const amqp = require("amqplib");
const { randomUUID } = require("crypto");

const QUEUE = "order_queue";
const FAILED_QUEUE = "order_failed_queue";
const RABBIT_URL = process.env.RABBIT_URL || "amqp://localhost";

let channel, connection;

async function initRabbit() {
  connection = await amqp.connect(RABBIT_URL);
  channel = await connection.createChannel();

  // durable queues
  await channel.assertQueue(QUEUE, { durable: true });
  await channel.assertQueue(FAILED_QUEUE, { durable: true });

  console.log("✅ RabbitMQ connected");
}

const app = express();
app.use(express.json());

// enqueue order with RPC reply queue
app.post("/order", async (req, res) => {
  try {
    const { productId, userId, quantity = 1 } = req.body;
    if (!productId || !userId) {
      return res.status(400).json({ error: "productId and userId required" });
    }

    const payload = { productId, userId, quantity };
    const correlationId = randomUUID();

    // create a temporary exclusive reply queue
    const replyQueue = await channel.assertQueue("", { exclusive: true });

    // wait for worker response
    const responsePromise = new Promise((resolve) => {
      channel.consume(
        replyQueue.queue,
        (msg) => {
          if (msg.properties.correlationId === correlationId) {
            const response = JSON.parse(msg.content.toString());
            resolve(response);
          }
        },
        { noAck: true }
      );
    });

    // send order message
    channel.sendToQueue(QUEUE, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
      correlationId,
      replyTo: replyQueue.queue,
      headers: { attempts: 0 },
    });

    // wait for worker to reply
    const result = await responsePromise;
    return res.json(result);

  } catch (err) {
    console.error("Publish error:", err);
    return res.status(500).json({ error: "Internal error" });
  }
});

const PORT = process.env.PORT || 3005;
app.listen(PORT, async () => {
  await initRabbit();
  console.log(`🚀 API publisher running on port ${PORT}`);
});