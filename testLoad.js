// testLoad.js
const axios = require("axios");

const USERS = 50;          // number of concurrent users
const PRODUCT_ID = 1;      // product to order
const QUANTITY = 1;        // each user orders 1

async function placeOrder(userId) {
  try {
    const res = await axios.post("http://localhost:3005/order", {
      productId: PRODUCT_ID,
      userId,
      quantity: QUANTITY,
    });
    console.log(`User ${userId} →`, res.data);
  } catch (err) {
    console.error(`User ${userId} →`, err.response?.data || err.message);
  }
}

async function runLoadTest() {
  const promises = [];
  for (let i = 1; i <= USERS; i++) {
    promises.push(placeOrder(i));
  }
  await Promise.all(promises);
  console.log("Load test completed ✅");
}

runLoadTest();