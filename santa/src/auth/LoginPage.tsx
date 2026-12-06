import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';

const redirectTo = window.location.origin + import.meta.env.BASE_URL;

export default function LoginPage() {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function signInWithGoogle() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) setError(error.message);
  }

  async function sendLink(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setMsg('Ссылка отправлена. Откройте письмо в этом же браузере (проверьте папку «Спам»).');
  }

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-center text-2xl font-bold text-slate-800">🎅 Тайный Санта</h1>
      <p className="mb-6 text-center text-sm text-slate-500">Войдите, чтобы создать коробку или присоединиться к игре</p>

      <button
        onClick={signInWithGoogle}
        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
      >
        Войти через Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <div className="h-px flex-1 bg-slate-200" />
        или по ссылке на почту
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={sendLink} className="space-y-3">
        <input
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2"
        />
        <button
          disabled={busy}
          className="w-full rounded-lg bg-sky-600 px-4 py-2.5 font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {busy ? 'Отправляем…' : 'Получить ссылку'}
        </button>
      </form>

      {msg && <p className="mt-4 text-sm text-emerald-700">{msg}</p>}
      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
    </div>
  );
}
