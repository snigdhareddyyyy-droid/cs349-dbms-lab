# Lab 6: Mobile shopping app

## Problem statement

*Reconstructed from the starter code.*

Build a shopping app for phones with React Native (Expo) and TypeScript, using an
Express and PostgreSQL backend. A user can

1. sign up, log in and stay logged in,
2. browse the products and their stock,
3. add products to a cart, change quantities and remove items,
4. check out with a delivery address, and
5. see a confirmation of the order.

The cart may never hold more of a product than is in stock. Placing an order
must, in one transaction, check the stock again, create the order with its items
and address, reduce the stock and empty the cart.

## Run

Backend, on port 4000:

```bash
cd backend
createdb shopping
psql -d shopping -f DDL.sql -f data.sql
cp .env.example .env
npm install
npm start
```

Fill in `.env` before the last step. App, in a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm start
```

Set `EXPO_PUBLIC_API_URL` in `frontend/.env` to the address of your computer in
the local network, so that a phone can reach the backend. Then scan the QR code
with Expo Go, or press `w` for the browser version. For the browser, use
`http://localhost:4000`.

## Improvements

- Two customers can no longer buy the same last item, and tapping "Place order"
  twice creates only one order. The order locks the cart and product rows.
- Quantities must be positive whole numbers, and the address is validated.
- Errors are shown in the app. Before, they were only written to the log.
- The server address is a setting and no longer a fixed IP address in the code.
- `npm run typecheck` checks the TypeScript code.

The backend was tested and the browser version builds, but this revised version has
not been run on a phone yet.
