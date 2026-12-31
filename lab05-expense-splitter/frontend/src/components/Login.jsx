import { useState } from 'react';
import { api } from '../api';

function Login({ onLogin }) {
  const [isSignup, setIsSignup] = useState(false);
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { username, email, password } = form;
      // Setting the user makes App.jsx redirect to the dashboard.
      onLogin(isSignup
        ? await api('/signup', { username, email, password })
        : (await api('/login', { username, password })).user);
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleMode = () => {
    setIsSignup((prev) => !prev);
    setError('');
  };

  return (
    <section className="login">
      <h2>{isSignup ? 'Create Account' : 'Login'}</h2>
      <form onSubmit={handleSubmit}>
        <input type="text" name="username" placeholder="Username" aria-label="Username"
          autoComplete="username" value={form.username} onChange={handleChange} required />
        {isSignup && (
          <input type="email" name="email" placeholder="Email" aria-label="Email"
            autoComplete="email" value={form.email} onChange={handleChange} required />
        )}
        <input type="password" name="password" placeholder="Password" aria-label="Password"
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          value={form.password} onChange={handleChange} required />
        <button type="submit">{isSignup ? 'Sign Up' : 'Login'}</button>
        <button type="button" className="secondary" onClick={toggleMode}>
          {isSignup ? 'Already have an account? Login' : 'Need an account? Sign Up'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

export default Login;
