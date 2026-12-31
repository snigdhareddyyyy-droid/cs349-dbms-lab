import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';

// Split an amount equally without losing a paisa: 100 / 3 = 33.34 + 33.33 + 33.33.
function splitEqually(amount, userIds) {
  const total = Math.round(Number(amount) * 100);
  const base = Math.floor(total / userIds.length);
  const extra = total % userIds.length;
  return userIds.map((id, i) => ({
    user_id: id,
    share_amount: (base + (i < extra ? 1 : 0)) / 100,
  }));
}

function GroupDetails({ user }) {
  const { id } = useParams();
  const [details, setDetails] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(user.user_id);
  const [splitWith, setSplitWith] = useState([]);
  const [error, setError] = useState('');

  const fetchExpenses = useCallback(
    () => api(`/groups/${id}/expenses`).then(setExpenses),
    [id]
  );

  useEffect(() => {
    Promise.all([
      api(`/groups/${id}`).then((data) => {
        setDetails(data);
        setSplitWith(data.members.map((m) => m.user_id)); // everyone by default
      }),
      fetchExpenses(),
    ]).catch((err) => setError(err.message));
  }, [id, fetchExpenses]);

  const toggleMember = (uid) => {
    setSplitWith((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (splitWith.length === 0) {
      setError('Select at least one member to split with');
      return;
    }
    try {
      await api('/expenses', {
        group_id: Number(id),
        description,
        amount: Number(amount),
        paid_by: paidBy,
        splits: splitEqually(amount, splitWith),
      });
      setDescription('');
      setAmount('');
      await fetchExpenses();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!details) return error ? <p className="error">{error}</p> : <p>Loading group...</p>;

  return (
    <>
      <section>
        <h2>Add Expense</h2>
        <form onSubmit={handleSubmit}>
          <input type="text" placeholder="Description" aria-label="Description"
            value={description} onChange={(e) => setDescription(e.target.value)} required />
          <input type="number" placeholder="Amount" aria-label="Amount" min="0.01" step="0.01"
            value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <label>
            Paid by{' '}
            <select value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))}>
              {details.members.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.username}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Split equally amongst</legend>
            {details.members.map((m) => (
              <label key={m.user_id}>
                <input type="checkbox" checked={splitWith.includes(m.user_id)}
                  onChange={() => toggleMember(m.user_id)} />
                {' '}{m.username}
              </label>
            ))}
          </fieldset>
          <button type="submit">Add Expense</button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>

      <section>
        <h2>{details.group.name}: Expense History</h2>
        {expenses.length === 0 && <p>No expenses yet.</p>}
        <ul>
          {expenses.map((expense) => (
            <li key={expense.expense_id}>
              <span>
                <strong>{expense.description}</strong><br />
                <span className="muted">{expense.paid_by_name} paid ₹{expense.amount}</span>
              </span>
              <span className="muted">{new Date(expense.created_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default GroupDetails;
