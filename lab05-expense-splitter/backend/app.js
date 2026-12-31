const express = require('express');
const session = require('express-session');
const cors = require('cors');
const bcrypt = require('bcrypt');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

app.use(express.json());
app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev_only_secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 }, // 1 day
}));

// ---------------- Helpers ----------------

// An error whose message is safe to send to the client.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function checkAuth(req, res, next) {
  if (req.session.user) return next();
  res.status(401).json({ error: 'Unauthorized. Please log in.' });
}

// Money is compared in integer paise, because 0.1 + 0.2 !== 0.3 in floats.
function toPaise(value) {
  const paise = Math.round(Number(value) * 100);
  return Number.isSafeInteger(paise) ? paise : NaN;
}

function toId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'Invalid ID');
  return id;
}

// Record that debtorId owes payerId `paise` more. Both symmetric Balance rows
// are written, always lower user_id first, so that concurrent transactions lock
// rows in the same order. The caller owns the transaction.
async function updateBalance(client, payerId, debtorId, paise) {
  const rows = [
    [payerId, debtorId, paise],
    [debtorId, payerId, -paise],
  ].sort((a, b) => a[0] - b[0]);

  for (const [userId, otherId, delta] of rows) {
    await client.query(
      `INSERT INTO Balance (user_id, other_user_id, amount)
       VALUES ($1, $2, $3::numeric / 100)
       ON CONFLICT (user_id, other_user_id)
       DO UPDATE SET amount = Balance.amount + EXCLUDED.amount`,
      [userId, otherId, delta]
    );
  }
}

// Return the member IDs of a group, or fail if the user may not see it.
async function getMemberIds(groupId, userId) {
  const { rows } = await db.query(
    'SELECT user_id FROM GroupMember WHERE group_id = $1',
    [groupId]
  );
  const ids = new Set(rows.map((r) => r.user_id));
  // Same answer for "missing" and "not yours", so group IDs cannot be probed.
  if (!ids.has(userId)) throw new ApiError(404, 'Group not found');
  return ids;
}

// ---------------- Authentication ----------------

app.post('/signup', async (req, res) => {
  const { username, password, email } = req.body ?? {};
  if (!username?.trim() || !password) {
    throw new ApiError(400, 'Username and password are required');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // The UNIQUE constraint decides, so two simultaneous signups cannot both win.
  const { rows } = await db.query(
    `INSERT INTO Users (username, password_hash, email) VALUES ($1, $2, $3)
     ON CONFLICT (username) DO NOTHING
     RETURNING user_id, username`,
    [username.trim(), passwordHash, email]
  );
  if (rows.length === 0) throw new ApiError(400, 'Username already exists');

  req.session.user = rows[0];
  res.status(201).json(rows[0]);
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    throw new ApiError(400, 'Username and password are required');
  }

  const { rows } = await db.query(
    'SELECT user_id, username, password_hash FROM Users WHERE username = $1',
    [username.trim()]
  );
  if (rows.length === 0) throw new ApiError(404, 'User not found');
  if (!await bcrypt.compare(password, rows[0].password_hash)) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const user = { user_id: rows[0].user_id, username: rows[0].username };
  req.session.user = user;
  res.json({ message: 'Login successful', user });
});

app.get('/isLoggedIn', (req, res) => {
  const user = req.session.user;
  res.json(user ? { loggedIn: true, user } : { loggedIn: false });
});

app.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out' });
  });
});

// Everything below needs a logged-in user.
app.use(checkAuth);

// ---------------- Friends ----------------

app.get('/users/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) throw new ApiError(400, 'Search term is required');

  // Escape LIKE wildcards, so that "_" and "%" match literally.
  const { rows } = await db.query(
    `SELECT user_id, username
     FROM Users u
     WHERE username ILIKE $1 AND user_id <> $2
       AND NOT EXISTS (
         SELECT 1 FROM Friend f WHERE f.user_id = $2 AND f.friend_id = u.user_id
       )
     ORDER BY username`,
    [`%${q.replace(/[\\%_]/g, '\\$&')}%`, req.session.user.user_id]
  );
  res.json(rows);
});

app.post('/friends/add', async (req, res) => {
  const userId = req.session.user.user_id;
  const friendId = toId(req.body?.friend_id);
  if (friendId === userId) throw new ApiError(400, 'You cannot add yourself');

  // One statement inserts both directions, so it is atomic by itself.
  await db.query(
    `INSERT INTO Friend (user_id, friend_id) VALUES ($1, $2), ($2, $1)
     ON CONFLICT DO NOTHING`,
    [userId, friendId]
  );
  res.json({ message: 'Friend added' });
});

app.get('/friends', async (req, res) => {
  const { rows } = await db.query(
    `SELECT u.user_id, u.username
     FROM Friend f JOIN Users u ON u.user_id = f.friend_id
     WHERE f.user_id = $1
     ORDER BY u.username`,
    [req.session.user.user_id]
  );
  res.json(rows);
});

// ---------------- Groups ----------------

app.post('/groups', async (req, res) => {
  const { name, member_ids } = req.body ?? {};
  if (!name?.trim() || !Array.isArray(member_ids)) {
    throw new ApiError(400, 'Group name and members are required');
  }
  const userId = req.session.user.user_id;
  const members = [...new Set([userId, ...member_ids.map(toId)])];

  const groupId = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO Groups (name, created_by) VALUES ($1, $2) RETURNING group_id',
      [name.trim(), userId]
    );
    await client.query(
      'INSERT INTO GroupMember (group_id, user_id) SELECT $1, unnest($2::int[])',
      [rows[0].group_id, members]
    );
    return rows[0].group_id;
  });
  res.json({ message: 'Group created', group_id: groupId });
});

app.get('/groups', async (req, res) => {
  const { rows } = await db.query(
    `SELECT g.group_id, g.name
     FROM Groups g JOIN GroupMember m USING (group_id)
     WHERE m.user_id = $1
     ORDER BY g.group_id DESC`,
    [req.session.user.user_id]
  );
  res.json(rows);
});

app.get('/groups/:id', async (req, res) => {
  const groupId = toId(req.params.id);
  await getMemberIds(groupId, req.session.user.user_id);

  const group = await db.query(
    'SELECT group_id, name, created_by FROM Groups WHERE group_id = $1',
    [groupId]
  );
  const members = await db.query(
    `SELECT u.user_id, u.username
     FROM GroupMember m JOIN Users u USING (user_id)
     WHERE m.group_id = $1
     ORDER BY u.username`,
    [groupId]
  );
  res.json({ group: group.rows[0], members: members.rows });
});

// ---------------- Expenses ----------------

app.post('/expenses', async (req, res) => {
  const { group_id, description, amount, paid_by, splits } = req.body ?? {};
  if (!group_id || !description?.trim() || !amount || !paid_by
      || !Array.isArray(splits) || splits.length === 0) {
    throw new ApiError(400, 'Missing fields');
  }

  const groupId = toId(group_id);
  const payerId = toId(paid_by);
  const total = toPaise(amount);
  const shares = splits
    .map((s) => ({ userId: toId(s.user_id), paise: toPaise(s.share_amount) }))
    .sort((a, b) => a.userId - b.userId);

  if (!(total > 0) || shares.some((s) => !(s.paise >= 0))) {
    throw new ApiError(400, 'Amounts must be positive numbers');
  }
  if (shares.reduce((sum, s) => sum + s.paise, 0) !== total) {
    throw new ApiError(400, 'Splits must add up to the total amount');
  }
  if (new Set(shares.map((s) => s.userId)).size !== shares.length) {
    throw new ApiError(400, 'A member can appear only once in the splits');
  }
  const members = await getMemberIds(groupId, req.session.user.user_id);
  if (![payerId, ...shares.map((s) => s.userId)].every((id) => members.has(id))) {
    throw new ApiError(400, 'Everyone in the expense must be a group member');
  }

  await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO Expense (group_id, paid_by, amount, description)
       VALUES ($1, $2, $3::numeric / 100, $4)
       RETURNING expense_id`,
      [groupId, payerId, total, description.trim()]
    );
    for (const { userId, paise } of shares) {
      await client.query(
        `INSERT INTO ExpenseSplit (expense_id, user_id, share_amount)
         VALUES ($1, $2, $3::numeric / 100)`,
        [rows[0].expense_id, userId, paise]
      );
      if (userId !== payerId) await updateBalance(client, payerId, userId, paise);
    }
  });
  res.json({ message: 'Expense added' });
});

app.get('/groups/:id/expenses', async (req, res) => {
  const groupId = toId(req.params.id);
  await getMemberIds(groupId, req.session.user.user_id);

  const { rows } = await db.query(
    `SELECT e.expense_id, e.amount, e.description, u.username AS paid_by_name, e.created_at
     FROM Expense e JOIN Users u ON u.user_id = e.paid_by
     WHERE e.group_id = $1
     ORDER BY e.created_at DESC, e.expense_id DESC`,
    [groupId]
  );
  res.json(rows);
});

// ---------------- Settlements and balances ----------------

app.post('/settle', async (req, res) => {
  const fromUser = req.session.user.user_id;
  const toUser = toId(req.body?.to_user);
  const paise = toPaise(req.body?.amount);
  if (toUser === fromUser) throw new ApiError(400, 'You cannot pay yourself');
  if (!(paise > 0)) throw new ApiError(400, 'Amount must be a positive number');

  await db.withTransaction(async (client) => {
    await client.query(
      `INSERT INTO Settlement (from_user, to_user, amount)
       VALUES ($1, $2, $3::numeric / 100)`,
      [fromUser, toUser, paise]
    );
    // Paying someone raises what they owe you, i.e. lowers what you owe them.
    await updateBalance(client, fromUser, toUser, paise);
  });
  res.json({ message: 'Settled up successfully' });
});

// Positive amount: they owe you. Negative amount: you owe them.
app.get('/balances', async (req, res) => {
  const { rows } = await db.query(
    `SELECT b.other_user_id, u.username, b.amount
     FROM Balance b JOIN Users u ON u.user_id = b.other_user_id
     WHERE b.user_id = $1 AND b.amount <> 0
     ORDER BY u.username`,
    [req.session.user.user_id]
  );
  res.json(rows);
});

// Express 5 forwards rejected async handlers here.
app.use((err, req, res, next) => {
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message });
  if (err.code === '23503') return res.status(400).json({ error: 'User does not exist' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
