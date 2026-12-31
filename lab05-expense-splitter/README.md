# Lab 5: Expense splitter

## Problem statement

Build a web application in the style of Splitwise, with an Express and PostgreSQL
backend and a React frontend. A user can

1. sign up, log in and log out, with sessions kept on the server,
2. search for other users and add them as friends,
3. create groups with friends,
4. add an expense to a group, which is split equally between its members,
5. see how much they owe or are owed by each person, and
6. settle up with someone.

Adding an expense changes several tables: the expense, its splits and the balance
of every pair involved. All of this must happen in one transaction, so that a
failure never leaves the balances half updated.

## Run

Backend, on port 4000:

```bash
cd backend
createdb expense_splitter
psql -d expense_splitter -f DDL.sql
cp .env.example .env
npm install
npm start
```

Fill in `.env` before the last step. Frontend, in a second terminal, at
http://localhost:5173:

```bash
cd frontend
npm install
npm run dev
```

## Improvements

- The pages are connected. `App.jsx` was still the default Vite page, so none of
  the finished screens could be reached.
- An expense is really one transaction. The balance update used to start and commit
  its own transaction inside the outer one, and settling did not wait for it.
- Balances are updated in a fixed order, so simultaneous expenses cannot deadlock.
- Splits add up to the exact amount. Before, ₹100 between three people lost a paisa.
- Only members can see or change a group.
- The database checks the rules too, for example that amounts are positive.
