// testRabbit.js
const axios = require("axios");

const API_URL = "http://localhost:3005/order"; // change if running elsewhere
const PRODUCT_ID = 1;  // assumes your DB has product with id=1
const TOTAL_USERS = 200; // number of simultaneous requests (e.g., 25 users)
const QUANTITY = 1;

async function sendOrder(userId) {
  try {
    const res = await axios.post(API_URL, {
      productId: PRODUCT_ID,
      userId: `${userId}`,
      quantity: QUANTITY,
    });
    console.log(`✅ user-${userId}:`, res.data);
  } catch (err) {
    console.error(`❌ user-${userId}:`, err.response?.data || err.message);
  }
}

async function runTest() {
  console.log(`🚀 Sending ${TOTAL_USERS} concurrent requests for product=${PRODUCT_ID}`);

  const promises = [];
  for (let i = 1; i <= TOTAL_USERS; i++) {
    promises.push(sendOrder(i));
  }

  await Promise.all(promises);

  console.log("🎯 All requests sent. Now check worker logs and DB results.");
}

runTest();