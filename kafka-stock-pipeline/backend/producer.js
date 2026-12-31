const { Kafka } = require("kafkajs");
const {
  KAFKA_BROKER,
  STOCK_DATA_TOPIC,
  INITIAL_STOCK_PRICES,
  JUMP_SIZE,
  TIME_INTERVAL_MS,
} = require("../config");
const { ensureTopics, onShutdown } = require("./topics");

async function createProducer() {
  const kafka = new Kafka({ clientId: "stock-producer", brokers: [KAFKA_BROKER] });
  await ensureTopics(kafka);
  const producer = kafka.producer();
  await producer.connect();
  return producer;
}

// One step of a uniform random walk in [-jumpSize, +jumpSize]. A step that
// would make the price negative is skipped.
function generateNewPrice(currentPrice, jumpSize) {
  const delta = (Math.random() * 2 - 1) * jumpSize;
  const next = Number((currentPrice + delta).toFixed(2));
  return next < 0 ? currentPrice : next;
}

async function runProducer() {
  const producer = await createProducer();
  const prices = { ...INITIAL_STOCK_PRICES };
  const stocks = Object.keys(prices);

  const timer = setInterval(async () => {
    const stock = stocks[Math.floor(Math.random() * stocks.length)];
    const price = generateNewPrice(prices[stock], JUMP_SIZE[stock]);
    prices[stock] = price;

    try {
      await producer.send({
        topic: STOCK_DATA_TOPIC,
        messages: [{ key: new Date().toISOString(), value: JSON.stringify({ stock, price }) }],
      });
      console.log(`Produced: ${stock} @ $${price}`);
    } catch (err) {
      console.error("Producer error:", err.message);
    }
  }, TIME_INTERVAL_MS);

  onShutdown(async () => {
    clearInterval(timer);
    await producer.disconnect();
  });
}

if (require.main === module) {
  runProducer().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { generateNewPrice };
