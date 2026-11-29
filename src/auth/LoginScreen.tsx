import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from './AuthProvider';

const FAIL_KEY = 'ylya-login-fails';
const MAX_TRIES = 5;
const LOCK_MS = 60_000;

interface FailState {
  count: number;
  until: number;
}

function readFails(): FailState {
  try {
    const raw = localStorage.getItem(FAIL_KEY);
    if (raw) return JSON.parse(raw) as FailState;
  } catch {
    // corrupted state — reset below
  }
  return { count: 0, until: 0 };
}

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);

  useEffect(() => {
    const tick = () => {
      const { until } = readFails();
      setLockLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const locked = lockLeft > 0;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || locked) return;
    setBusy(true);
    setError(null);
    const { error: err } = await signIn(passphrase.trim());
    setBusy(false);
    if (err === null) {
      localStorage.removeItem(FAIL_KEY);
      return;
    }
    const fails = readFails();
    fails.count += 1;
    if (fails.count >= MAX_TRIES) {
      fails.until = Date.now() + LOCK_MS;
      fails.count = 0;
      setLockLeft(LOCK_MS / 1000);
    }
    localStorage.setItem(FAIL_KEY, JSON.stringify(fails));
    setError(err);
  }

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={onSubmit}>
        <h1 className="retro">Welcome, Ylya</h1>
        <label htmlFor="passphrase">Passphrase</label>
        <input
          id="passphrase"
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          autoComplete="current-password"
          disabled={locked}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy || locked || !passphrase}
        >
          {busy ? 'Unlocking…' : 'Unlock'}
        </button>
        {locked && (
          <p role="status">Too many tries — wait {lockLeft}s</p>
        )}
        {!locked && error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
