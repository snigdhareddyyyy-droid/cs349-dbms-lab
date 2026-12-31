// Address of the backend. "localhost" only works on the iOS simulator and the
// web: use 10.0.2.2 on the Android emulator and the computer's LAN address on a
// physical phone. Set EXPO_PUBLIC_API_URL in frontend/.env to change it.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export default API_URL;
