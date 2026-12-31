import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';

function Groups() {
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api('/groups').then(setGroups).catch((err) => setError(err.message));
  }, []);

  return (
    <section>
      <h2>Your Groups</h2>
      <button type="button" onClick={() => navigate('/groups/create')}>+ Create New Group</button>
      {error && <p className="error">{error}</p>}
      {groups.length === 0 && <p>You have no groups yet.</p>}
      <ul>
        {groups.map((group) => (
          <li key={group.group_id}>
            <Link to={`/group/${group.group_id}`}>{group.name}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default Groups;
