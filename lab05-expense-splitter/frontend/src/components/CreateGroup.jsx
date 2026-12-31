import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';

function CreateGroup() {
  const [name, setName] = useState('');
  const [friends, setFriends] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api('/friends').then(setFriends).catch((err) => setError(err.message));
  }, []);

  const toggleFriend = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/groups', { name, member_ids: selected });
      navigate('/groups');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section>
      <h2>Create New Group</h2>
      <form onSubmit={handleSubmit}>
        <input type="text" placeholder="Group name, e.g. Summer Trip" aria-label="Group name"
          value={name} onChange={(e) => setName(e.target.value)} required />
        <fieldset>
          <legend>Add friends</legend>
          {friends.length === 0 && (
            <p>You have no friends yet. <Link to="/friends">Add friends first.</Link></p>
          )}
          {friends.map((friend) => (
            <label key={friend.user_id}>
              <input type="checkbox" checked={selected.includes(friend.user_id)}
                onChange={() => toggleFriend(friend.user_id)} />
              {' '}{friend.username}
            </label>
          ))}
        </fieldset>
        <button type="submit">Create Group</button>
        <button type="button" className="secondary" onClick={() => navigate('/groups')}>Cancel</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

export default CreateGroup;
