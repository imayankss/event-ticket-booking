import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';

/** Login and registration share one form; `mode` decides which fields and call to use. */
export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await (isLogin ? login(form.email, form.password) : register(form.name, form.email, form.password));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof typeof form, label: string, type = 'text') => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} required value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent/5 to-bg p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">ticket<span className="text-accent">ly</span></h1>
          <p className="text-sm text-muted">{isLogin ? 'Welcome back! Log in to book events.' : 'Create an account to start booking.'}</p>
        </div>
        {!isLogin && field('name', 'Name')}
        {field('email', 'Email', 'email')}
        {field('password', 'Password', 'password')}
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{isLogin ? 'Log in' : 'Sign up'}</button>
        <p className="text-center text-sm text-muted">
          {isLogin ? 'New here? ' : 'Already have an account? '}
          <Link className="font-semibold text-accent" to={isLogin ? '/register' : '/login'}>
            {isLogin ? 'Create an account' : 'Log in'}
          </Link>
        </p>
      </form>
    </div>
  );
}
