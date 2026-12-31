const { Kafka } = require("kafkajs");
const {
  KAFKA_BROKER,
  STOCK_DATA_TOPIC,
  CONSUMER_INTERVAL_MS,
} = require("../config");
const { statsTopic, ensureTopics, onShutdown } = require("./topics");

// Prices received since the last publish: { stock: [price, ...] }
let stockBuffer = {};

async function createConsumer(kafka) {
  const consumer = kafka.consumer({ groupId: "stock-stats-group" });
  await consumer.connect();
  await consumer.subscribe({ topic: STOCK_DATA_TOPIC, fromBeginning: false });
  return consumer;
}

async function createStatsProducer(kafka) {
  const producer = kafka.producer();
  await producer.connect();
  return producer;
}

// Statistics of a non-empty list of prices in arrival order.
// MAR = average of |p[i] - p[i-1]| / p[i] for i = 1..n-1 (as defined in the lab).
function computeStats(prices) {
  let changes = 0;
  for (let i = 1; i < prices.length; i++) {
    if (prices[i] !== 0) changes += Math.abs(prices[i] - prices[i - 1]) / prices[i];
  }

  return {
    low: Math.min(...prices),
    high: Math.max(...prices),
    mean: prices.reduce((a, b) => a + b, 0) / prices.length,
    opening: prices[0],
    closing: prices[prices.length - 1],
    mar: prices.length > 1 ? changes / (prices.length - 1) : 0,
  };
}

async function processAndPublishStats(producer) {
  // Swap the buffer first, so prices arriving while we publish go to the next window.
  const snapshot = stockBuffer;
  stockBuffer = {};
  const key = new Date().toISOString();

  for (const [stock, prices] of Object.entries(snapshot)) {
    const topic = statsTopic(stock);
    try {
      await producer.send({
        topic,
        messages: [{ key, value: JSON.stringify(computeStats(prices)) }],
      });
      console.log(`Published stats to ${topic} (${prices.length} prices)`);
    } catch (err) {
      console.error(`Could not publish to ${topic}:`, err.message);
    }
  }
}

async function runConsumer() {
  const kafka = new Kafka({ clientId: "stock-consumer", brokers: [KAFKA_BROKER] });
  await ensureTopics(kafka);
  const consumer = await createConsumer(kafka);
  const statsProducer = await createStatsProducer(kafka);

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const { stock, price } = JSON.parse(message.value.toString());
        (stockBuffer[stock] ??= []).push(price);
      } catch (err) {
        console.error("Error processing message:", err.message);
      }
    },
  });

  const timer = setInterval(() => processAndPublishStats(statsProducer), CONSUMER_INTERVAL_MS);

  onShutdown(async () => {
    clearInterval(timer);
    await consumer.disconnect();
    await statsProducer.disconnect();
  });
}

if (require.main === module) {
  runConsumer().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { computeStats };
