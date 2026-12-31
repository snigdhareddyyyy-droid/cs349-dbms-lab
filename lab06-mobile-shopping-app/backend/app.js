const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 4000;

// PostgreSQL connection, configured by the PG* environment variables
const pool = new Pool();

app.use(express.json());

// CORS is only enforced by browsers, so this matters for the Expo web build
app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || "http://localhost:8081",
    credentials: true,
  })
);

// Session information
app.use(
  session({
    secret: process.env.SESSION_SECRET || "default_secret_key",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 }, // 1 day
  })
);

/////////////////////////////////////////////////////////////
// Authentication APIs
// Signup, Login, IsLoggedIn and Logout

const isPositiveInt = (value) => Number.isInteger(value) && value > 0;

// Middleware to check if user is authenticated
function isAuthenticated(req, res, next) {
  if (req.session.userId) {
    return next();
  } else {
    return res.status(401).json({ message: "Unauthorized" });
  }
}

app.post("/signup", async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ message: "Please fill in all fields" });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    // The UNIQUE constraint on email decides, so two simultaneous signups
    // cannot both succeed.
    const result = await pool.query(
      `INSERT INTO Users (username, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING user_id, username`,
      [username, email, hashedPassword]
    );

    if (result.rows.length === 0) {
      return res
        .status(400)
        .json({ message: "Error: Email is already registered." });
    }

    req.session.userId = result.rows[0].user_id;
    req.session.username = result.rows[0].username;
    res.status(201).json({ message: "User Registered Successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error signing up" });
  }
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Please fill in all fields" });
  }

  try {
    const result = await pool.query("SELECT * FROM Users WHERE email = $1;", [
      email,
    ]);
    const user = result.rows[0];

    if (user && (await bcrypt.compare(password, user.password_hash))) {
      req.session.userId = user.user_id;
      req.session.username = user.username;
      res
        .status(200)
        .json({ message: "Login successful", username: user.username });
    } else {
      res.status(400).json({ message: "Invalid credentials" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error logging in" });
  }
});

app.get("/isLoggedIn", async (req, res) => {
  if (req.session.userId) {
    res
      .status(200)
      .json({ message: "Logged in", username: req.session.username });
  } else {
    return res.status(401).json({ message: "Not logged in" });
  }
});

app.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ message: "Failed to log out" });
    res.clearCookie("connect.sid");
    res.status(200).json({ message: "Logged out successfully" });
  });
});

////////////////////////////////////////////////////
// APIs for the products
app.get("/list-products", isAuthenticated, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM Products ORDER BY product_id"
    );
    res.status(200).json({
      message: "Products fetched successfully!",
      products: result.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error listing products" });
  }
});


// Set the quantity of a product in the cart (not "add this many more").
app.post(["/add-to-cart", "/update-cart"], isAuthenticated, async (req, res) => {
  const { product_id, quantity } = req.body;
  if (!isPositiveInt(product_id) || !isPositiveInt(quantity)) {
    return res.status(400).json({ message: "Invalid product or quantity." });
  }

  try {
    const { rows } = await pool.query(
      "SELECT name, stock_quantity FROM Products WHERE product_id = $1",
      [product_id]
    );
    if (rows.length === 0) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    // Only an early hint for the user: /place-order makes the binding check.
    if (rows[0].stock_quantity < quantity) {
      return res
        .status(400)
        .json({ message: `Insufficient stock for ${rows[0].name}.` });
    }

    await pool.query(
      `INSERT INTO Cart (user_id, item_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
      [req.session.userId, product_id, quantity]
    );
    res
      .status(200)
      .json({ message: `Successfully updated cart for ${rows[0].name}.` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error updating cart" });
  }
});

app.get("/display-cart", isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  try {
    const cartResult = await pool.query(
      `
        SELECT 
          Cart.item_id, 
          Products.product_id, 
          Products.name, 
          Cart.quantity, 
          Products.price, 
          Products.stock_quantity,
          (Cart.quantity * Products.price) AS total_price
        FROM Cart
        JOIN Products ON Cart.item_id = Products.product_id
        WHERE Cart.user_id = $1
        ORDER BY Products.product_id`,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      return res
        .status(200)
        .json({ message: "No items in cart.", cart: [], totalPrice: 0 });
    }

    const totalResult = await pool.query(
      `
        SELECT SUM(Cart.quantity * Products.price) AS total_price
        FROM Cart JOIN Products
        ON Cart.item_id = Products.product_id
        WHERE Cart.user_id = $1`,
      [userId]
    );

    res.status(200).json({
      message: "cart fetched successfully",
      cart: cartResult.rows,
      totalPrice: totalResult.rows[0].total_price,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching cart" });
  }
});

app.post("/remove-from-cart", isAuthenticated, async (req, res) => {
  const { product_id } = req.body;
  if (!isPositiveInt(product_id)) {
    return res.status(400).json({ message: "Invalid product ID." });
  }

  try {
    const { rowCount } = await pool.query(
      "DELETE FROM Cart WHERE user_id = $1 AND item_id = $2",
      [req.session.userId, product_id]
    );
    if (rowCount === 0) {
      return res.status(400).json({ message: "Item not present in your cart." });
    }
    res.status(200).json({ message: "Item removed from your cart successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error removing item from cart" });
  }
});

// APIs for placing order and getting confirmation
app.post("/place-order", isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const orderDate = new Date();
  const address = req.body.address;
  if (!address?.street || !address.city || !address.state) {
    return res.status(400).json({ message: "Please fill in the full address" });
  }
  if (!/^[0-9]{6}$/.test(address.pincode)) {
    return res.status(400).json({ message: "Pincode must have 6 digits" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Fetch the cart items and lock both the cart and the product rows. Without
    // the lock two orders could both see the last unit in stock, and a double tap
    // could order the same cart twice. ORDER BY gives every transaction the same
    // locking order, which avoids deadlocks.
    const cartItems = await client.query(
      `
      SELECT 
        Cart.item_id, 
        Products.product_id, 
        Products.name, 
        Cart.quantity, 
        Products.price, 
        Products.stock_quantity
      FROM Cart
      JOIN Products ON Cart.item_id = Products.product_id
      WHERE Cart.user_id = $1
      ORDER BY Products.product_id
      FOR UPDATE`,
      [userId]
    );

    if (cartItems.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Cart is empty" });
    }

    // Check if all items have sufficient stock
    for (const item of cartItems.rows) {
      if (item.stock_quantity < item.quantity) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message: `Insufficient stock for ${item.name}`,
        });
      }
    }

    // Prices arrive as strings; add them up in whole cents to stay exact
    const totalCents = cartItems.rows.reduce(
      (total, item) => total + item.quantity * Math.round(item.price * 100),
      0
    );
    const totalAmount = (totalCents / 100).toFixed(2);

    // Insert order
    const orderResult = await client.query(
      "INSERT INTO Orders (user_id, order_date, total_amount) VALUES ($1, $2, $3) RETURNING order_id",
      [userId, orderDate, totalAmount]
    );

    const orderId = orderResult.rows[0].order_id;

    // Insert order items and update stock
    for (const item of cartItems.rows) {
      // Insert order item
      await client.query(
        "INSERT INTO OrderItems (order_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)",
        [orderId, item.product_id, item.quantity, item.price]
      );

      // Update product stock
      await client.query(
        "UPDATE Products SET stock_quantity = stock_quantity - $1 WHERE product_id = $2",
        [item.quantity, item.product_id]
      );
    }

    // Remove exactly the items that were ordered (not one added meanwhile)
    await client.query(
      "DELETE FROM Cart WHERE user_id = $1 AND item_id = ANY($2::int[])",
      [userId, cartItems.rows.map((item) => item.item_id)]
    );

    // add the address to the order-address table
    await client.query(
      "INSERT INTO OrderAddress (order_id, street, city, state, pincode) VALUES ($1, $2, $3, $4, $5)",
      [orderId, address.street, address.city, address.state, address.pincode]
    );

    await client.query("COMMIT");

    res.status(200).json({
      message: "Order placed successfully",
      orderId: orderId,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ message: "Error placing order" });
  } finally {
    client.release();
  }
});

// API for order confirmation
app.get("/order-confirmation", isAuthenticated, async (req, res) => {
  const userId = req.session.userId;

  try {
    const orderResult = await pool.query(
      "SELECT * FROM Orders WHERE user_id = $1 ORDER BY order_id DESC LIMIT 1",
      [userId]
    );

    const order = orderResult.rows[0];

    if (!order) {
      return res.status(400).json({ message: "Order not found" });
    }

    const orderItemsResult = await pool.query(
      `SELECT OrderItems.*, Products.name
       FROM OrderItems
       JOIN Products ON OrderItems.product_id = Products.product_id
       WHERE OrderItems.order_id = $1
       ORDER BY Products.product_id`,
      [order.order_id]
    );

    res.status(200).json({
      message: "order fetched successfully",
      order,
      orderItems: orderItemsResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching order details" });
  }
});

////////////////////////////////////////////////////
// Start the server
app.listen(port, '0.0.0.0', () => {
  const os = require('os');
  const networkInterfaces = os.networkInterfaces();

  console.log('Server running!');
  console.log(`- Local:            http://localhost:${port}`);

  Object.keys(networkInterfaces).forEach((ifname) => {
    networkInterfaces[ifname].forEach((iface) => {
      // Skip over internal (i.e. 127.0.0.1) and non-ipv4 addresses
      if (iface.family !== 'IPv4' || iface.internal) {
        return;
      }
      console.log(`- On Your Network:  http://${iface.address}:${port}`);
    });
  });
  console.log('\nUse the "On Your Network" address as EXPO_PUBLIC_API_URL in frontend/.env\n');
});
