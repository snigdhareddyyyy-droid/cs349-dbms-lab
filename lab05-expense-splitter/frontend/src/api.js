const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

// Call the REST API with the session cookie. Returns the parsed JSON, or
// throws an Error carrying the message sent by the server.
export async function api(path, body) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Network error. Please try again.');
  }

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
