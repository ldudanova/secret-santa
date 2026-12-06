import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { createConnectUrl, getMyTelegramLink, unlinkTelegram, type TelegramLink } from '../lib/telegram';
import { card } from './ui';

/**
 * Подключение уведомлений в Telegram.
 * compact — плашка на странице коробки: показывается, только пока уведомления не подключены.
 */
export default function TelegramConnect({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const [link, setLink] = useState<TelegramLink | null | undefined>(undefined);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState(false);

  const check = useCallback(() => {
    if (!user) return;
    getMyTelegramLink(user.id)
      .then((l) => {
        setLink(l);
        if (l) setWaiting(false);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [user]);

  // Заранее готовим ссылку на бота, чтобы кнопка была обычной ссылкой (её не блокирует браузер)
  const prepareUrl = useCallback(() => {
    createConnectUrl()
      .then(setUrl)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  useEffect(() => {
    if (link === null) prepareUrl();
  }, [link, prepareUrl]);

  // Вернулись на вкладку из Telegram — проверяем, подключилось ли
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible') check();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [check]);

  async function disconnect() {
    if (!user || !window.confirm('Отключить уведомления в Telegram?')) return;
    try {
      await unlinkTelegram(user.id);
      setLink(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (link === undefined && !error) return null;
  // На странице коробки плашка не нужна, если уже подключено или бот ещё не настроен
  if (compact && (link || error)) return null;

  const connectBtn = (
    <a
      href={url || undefined}
      target="_blank"
      rel="noreferrer"
      onClick={() => {
        setWaiting(true);
        // Код одноразовый — для следующего нажатия готовим новый
        setTimeout(prepareUrl, 1000);
      }}
      aria-disabled={!url}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#2AABEE] px-4 py-2 font-medium text-white hover:bg-[#229ED9] ${url ? '' : 'pointer-events-none opacity-50'}`}
    >
      🔔 Получать уведомления в Telegram
    </a>
  );

  return (
    <section className={compact ? 'flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm sm:px-6' : card}>
      {link ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-slate-700">
            🔔 Уведомления в Telegram включены{link.username && <span className="text-slate-500"> (@{link.username})</span>}
          </p>
          <button onClick={disconnect} className="text-sm text-slate-500 underline hover:text-red-600">Отключить</button>
        </div>
      ) : (
        <>
          <div className={compact ? 'min-w-0 flex-1' : 'mb-3'}>
            <p className="font-medium text-slate-800">Узнайте о жеребьёвке первым</p>
            <p className="text-sm text-slate-500">
              {waiting
                ? 'В Telegram нажмите «Start» (или «Запустить»), затем вернитесь сюда.'
                : 'Бот напишет вам в Telegram, когда станет известно, кому вы дарите подарок.'}
            </p>
          </div>
          {connectBtn}
        </>
      )}
      {error && <p className="mt-2 w-full text-sm text-red-600">Telegram: {error}</p>}
    </section>
  );
}
