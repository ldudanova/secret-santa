import { useState, type FormEvent } from 'react';
import type { Provider } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { loginRedirectUrl } from './returnTo';

export default function LoginPage() {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  // Если вход через Google/Telegram не удался, Supabase возвращает ошибку в адресе страницы
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get('error_description') ?? '');
  const [busy, setBusy] = useState(false);

  // Уже вошли — App сам отправит туда, куда шёл пользователь (или на главную)
  if (user) return null;

  async function signInWith(provider: 'google' | 'custom:telegram') {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      // custom:telegram — свой OIDC-провайдер в Supabase (Authentication → Sign In / Providers)
      provider: provider as Provider,
      options: { redirectTo: loginRedirectUrl() },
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
      options: { emailRedirectTo: loginRedirectUrl() },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setMsg('Ссылка отправлена. Откройте письмо в этом же браузере (проверьте папку «Спам»).');
  }

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-center text-2xl font-bold text-slate-800">🎅 Тайный Санта</h1>
      <p className="mb-6 text-center text-sm text-slate-500">Войдите, чтобы создать коробку или присоединиться к игре</p>

      <div className="space-y-3">
        <button
          onClick={() => signInWith('google')}
          className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          Войти через Google
        </button>
        <button
          onClick={() => signInWith('custom:telegram')}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2AABEE] px-4 py-2.5 font-medium text-white hover:bg-[#229ED9]"
        >
          <TelegramIcon />
          Войти через Telegram
        </button>
      </div>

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

function TelegramIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.94 4.3 18.7 19.6c-.24 1.08-.88 1.35-1.78.84l-4.93-3.63-2.38 2.29c-.26.26-.48.48-.99.48l.35-5.02 9.14-8.26c.4-.35-.09-.55-.62-.2L6.2 13.2 1.33 11.68c-1.06-.33-1.08-1.06.22-1.57L20.6 2.77c.88-.32 1.65.2 1.34 1.53z" />
    </svg>
  );
}
