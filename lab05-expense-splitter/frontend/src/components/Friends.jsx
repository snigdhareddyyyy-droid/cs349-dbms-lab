import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

function Friends() {
  const [friends, setFriends] = useState([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null until a search has run
  const [error, setError] = useState('');

  const fetchFriends = useCallback(
    () => api('/friends').then(setFriends).catch((err) => setError(err.message)),
    []
  );

  useEffect(() => {
    fetchFriends();
  }, [fetchFriends]);

  const handleSearch = async (e) => {
    e.preventDefault();
    setError('');
    try {
      setResults(await api(`/users/search?q=${encodeURIComponent(query)}`));
    } catch (err) {
      setError(err.message);
    }
  };

  const addFriend = async (friendId) => {
    setError('');
    try {
      await api('/friends/add', { friend_id: friendId });
      setQuery('');
      setResults(null);
      await fetchFriends();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <section>
        <h2>My Friends</h2>
        {friends.length === 0 && <p>You have no friends yet.</p>}
        <ul>
          {friends.map((friend) => <li key={friend.user_id}>{friend.username}</li>)}
        </ul>
      </section>

      <section>
        <h2>Add Friend</h2>
        <form onSubmit={handleSearch}>
          <input type="text" placeholder="Search username..." aria-label="Username"
            value={query} onChange={(e) => setQuery(e.target.value)} required />
          <button type="submit">Search</button>
        </form>
        {results?.length === 0 && <p>No users found.</p>}
        <ul>
          {results?.map((user) => (
            <li key={user.user_id}>
              {user.username}
              <button type="button" onClick={() => addFriend(user.user_id)}>Add Friend</button>
            </li>
          ))}
        </ul>
        {error && <p className="error">{error}</p>}
      </section>
    </>
  );
}

export default Friends;
