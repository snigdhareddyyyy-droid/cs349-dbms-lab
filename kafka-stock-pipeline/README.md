# Kafka lab: stock price pipeline

## Problem statement

Build a streaming pipeline that simulates stock prices and shows live statistics.

```
producer.js → stock_data → consumer.js → <stock>_stats → dashboard-server.js → browser
```

1. **Producer.** Every 10 ms, pick one of four stocks and move its price by a random
   step between `-JUMP_SIZE` and `+JUMP_SIZE`. A price never becomes negative. Send
   it to the topic `stock_data` with the time as the key.
2. **Consumer.** Collect the prices and, every 5 seconds, publish statistics per
   stock to `google_stats`, `microsoft_stats`, `apple_stats` or `meta_stats`: low,
   high, mean, opening and closing price, and the mean absolute return
   `MAR = average of |p[i] - p[i-1]| / p[i]`.
3. **Dashboard.** Show the statistics of a chosen stock as a candlestick chart, and
   draw a moving average of the mean price over the last 25 seconds.

## Run

```bash
docker compose up -d
cd backend
npm install
```

Then start each part in its own terminal, from `backend`:

```bash
npm run dashboard
```

```bash
npm run consumer
```

```bash
npm run producer
```

The dashboard is at http://localhost:3000 and Kafka UI at http://localhost:8080.
`npm test` runs the unit tests, which do not need Kafka.

## Improvements

- The moving average chart now shows a moving average. It used to plot the plain means.
- The topics are created at the start, so the parts can be started in any order.
- An error while publishing no longer stops the consumer, and Ctrl+C closes the
  connections properly.
- Kafka UI can reach the broker. It was given an address that only works outside Docker.
- Unit tests for the statistics and the random walk.

The producer and consumer were tested with an in-memory replacement for Kafka. The
revised version has not been run against a real broker yet.
