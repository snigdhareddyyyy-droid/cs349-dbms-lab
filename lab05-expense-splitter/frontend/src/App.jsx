import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { api } from './api';
import CreateGroup from './components/CreateGroup';
import Dashboard from './components/Dashboard';
import Friends from './components/Friends';
import GroupDetails from './components/GroupDetails';
import Groups from './components/Groups';
import Login from './components/Login';

// Shared frame of all protected pages.
function Layout({ user, onLogout }) {
  if (!user) return <Navigate to="/login" replace />;

  return (
    <>
      <header>
        <span><strong>ExpenseSplitter</strong> | Hello, {user.username}</span>
        <nav>
          <Link to="/">Dashboard</Link>
          <Link to="/groups">Groups</Link>
          <Link to="/friends">Friends</Link>
          <button type="button" onClick={onLogout}>Logout</button>
        </nav>
      </header>
      <main><Outlet /></main>
    </>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  // Restore an existing session on page load.
  useEffect(() => {
    api('/isLoggedIn')
      .then((data) => setUser(data.loggedIn ? data.user : null))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  const logout = async () => {
    try {
      await api('/logout', {});
      setUser(null);
    } catch (err) {
      alert(err.message);
    }
  };

  if (checking) return <p>Loading...</p>;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login onLogin={setUser} />} />
        <Route element={<Layout user={user} onLogout={logout} />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/create" element={<CreateGroup />} />
          <Route path="/group/:id" element={<GroupDetails user={user} />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
