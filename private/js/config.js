// Client-safe portal configuration (NO secrets or Admin PINs are stored in browser files)
// Admin PIN, SESSION_SECRET, SHEETS_API_URL, and SHEETS_SECRET live in Netlify Environment Variables.

const AUTH_REMEMBER_DAYS = 60;
const AUTH_MAX_ATTEMPTS = 5;
const AUTH_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

// Supabase public client configuration for mobile app & faculty synchronization
const SUPABASE_URL = 'https://xrxwluezguxpqfzedlfq.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhyeHdsdWV6Z3V4cHFmemVkbGZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2NTQ5ODIsImV4cCI6MjEwNTIzMDk4Mn0.GyAX0VRjgPuZxxBCIO7Y4bH7PubaaRYuW1cJjfoaHPI';
