import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function sendLink() {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
    });
    setMsg(error ? error.message : 'Ссылка отправлена, проверьте почту');
  }

  async function checkDb() {
    const { data, error } = await supabase.from('boxes').select('*');
    setMsg(error ? `Ошибка: ${error.message}` : `БД работает, коробок: ${data.length}`);
  }

  return (
    <div className="mx-auto max-w-sm space-y-3 p-6">
      <h1 className="text-xl font-bold">Тайный Санта</h1>
      {session ? (
        <>
          <p>Вы вошли как {session.user.email}</p>
          <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={checkDb}>
            Проверить БД
          </button>
          <button className="ml-2 rounded border px-3 py-1" onClick={() => supabase.auth.signOut()}>
            Выйти
          </button>
        </>
      ) : (
        <>
          <input
            className="w-full rounded border p-2"
            placeholder="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={sendLink}>
            Получить ссылку для входа
          </button>
        </>
      )}
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}