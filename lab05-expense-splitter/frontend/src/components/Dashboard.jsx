import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

function Dashboard() {
  const [balances, setBalances] = useState([]);
  const [friends, setFriends] = useState([]);
  const [settleTo, setSettleTo] = useState('');
  const [settleAmount, setSettleAmount] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fetchBalances = useCallback(
    () => api('/balances').then(setBalances).catch((err) => setError(err.message)),
    []
  );

  useEffect(() => {
    fetchBalances();
    api('/friends').then(setFriends).catch((err) => setError(err.message));
  }, [fetchBalances]);

  const settle = async (toUser, amount) => {
    setMessage('');
    setError('');
    try {
      const data = await api('/settle', { to_user: toUser, amount });
      setMessage(data.message);
      setSettleTo('');
      setSettleAmount('');
      await fetchBalances();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    settle(settleTo, settleAmount);
  };

  return (
    <>
      <section>
        <h2>Net Balances</h2>
        {balances.length === 0 && <p>All settled up.</p>}
        <ul>
          {balances.map(({ other_user_id: id, username, amount }) => {
            const absolute = Math.abs(amount).toFixed(2);
            return (
              <li key={id}>
                <strong>{username}</strong>
                {amount > 0 ? (
                  <span className="positive">owes you ₹{absolute}</span>
                ) : (
                  <>
                    <span className="negative">you owe ₹{absolute}</span>
                    <button type="button" onClick={() => settle(id, absolute)}>Settle Up</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {message && <p className="positive">{message}</p>}
        {error && <p className="error">{error}</p>}
      </section>

      <section>
        <h2>Record a Payment</h2>
        <form onSubmit={handleSubmit}>
          <select aria-label="Friend" value={settleTo}
            onChange={(e) => setSettleTo(e.target.value)} required>
            <option value="">I am paying to...</option>
            {friends.map((friend) => (
              <option key={friend.user_id} value={friend.user_id}>{friend.username}</option>
            ))}
          </select>
          <input type="number" placeholder="Amount" aria-label="Amount" min="0.01" step="0.01"
            value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} required />
          <button type="submit">Settle</button>
        </form>
      </section>

      <section>
        <h2>Quick Links</h2>
        <p>Use the <Link to="/groups">Groups</Link> tab to manage expense groups.</p>
        <p>Use the <Link to="/friends">Friends</Link> tab to find and add friends.</p>
      </section>
    </>
  );
}

export default Dashboard;
