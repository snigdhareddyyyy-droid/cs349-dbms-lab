const { STOCK_DATA_TOPIC, INITIAL_STOCK_PRICES } = require("../config");

const statsTopic = (stock) => `${stock.toLowerCase()}_stats`;

// Create all topics up front (existing ones are left alone), so that the
// producer, the consumer and the dashboard can be started in any order.
async function ensureTopics(kafka) {
  const names = [STOCK_DATA_TOPIC, ...Object.keys(INITIAL_STOCK_PRICES).map(statsTopic)];
  const admin = kafka.admin();
  await admin.connect();
  try {
    // One partition per topic keeps the messages in order.
    await admin.createTopics({
      waitForLeaders: true,
      topics: names.map((topic) => ({ topic, numPartitions: 1, replicationFactor: 1 })),
    });
  } finally {
    await admin.disconnect();
  }
}

// Run cleanup once on Ctrl+C or kill, then exit.
function onShutdown(cleanup) {
  let stopping = false;
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      if (stopping) return;
      stopping = true;
      try {
        await cleanup();
      } finally {
        process.exit(0);
      }
    });
  }
}

module.exports = { statsTopic, ensureTopics, onShutdown };
