import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { createConnectUrl, errorText, getMyTelegramLink, unlinkTelegram, type TelegramLink } from '../lib/telegram';
import Checkbox from './Checkbox';

/**
 * Чекбокс «Получать уведомления в Telegram» в моей карточке.
 * Включение: открываем бота по одноразовой ссылке, человек жмёт Start — бот записывает привязку.
 * Галочка встаёт, когда привязка появилась (проверяем при возвращении на вкладку).
 * Выключение: удаляем привязку сразу.
 */
export default function TelegramCheckbox() {
  const { user } = useAuth();
  const [link, setLink] = useState<TelegramLink | null | undefined>(undefined);
  const [url, setUrl] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');

  const check = useCallback(() => {
    if (!user) return;
    getMyTelegramLink(user.id)
      .then((l) => {
        setLink(l);
        if (l) setWaiting(false);
      })
      .catch((e) => setError(errorText(e)));
  }, [user]);

  // Ссылку на бота готовим заранее: открыть новую вкладку браузер разрешает только сразу по клику
  const prepareUrl = useCallback(() => {
    createConnectUrl()
      .then((u) => {
        setUrl(u);
        setError('');
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  useEffect(() => {
    if (link === null) prepareUrl();
  }, [link, prepareUrl]);

  // Вернулись из Telegram — проверяем, подключилось ли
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

  async function onChange(value: boolean) {
    if (!user) return;
    if (value) {
      if (!url) return;
      window.open(url, '_blank', 'noopener');
      setWaiting(true);
      // Новый код НЕ создаём: он стёр бы этот, пока человек ещё не нажал Start в боте.
      // Код тратится только при успешной привязке, поэтому повторное нажатие откроет ту же ссылку.
      return;
    }
    try {
      await unlinkTelegram(user.id);
      setLink(null);
      setWaiting(false);
    } catch (e) {
      setError(errorText(e));
    }
  }

  if (link === undefined && !error) return null;

  let hint = 'Бот напишет вам, когда пройдёт жеребьёвка.';
  if (link) hint = `Включено${link.username ? ` (@${link.username})` : ''}. Бот напишет вам, когда пройдёт жеребьёвка.`;
  else if (waiting) hint = 'В Telegram нажмите «Start» (или «Запустить») и вернитесь сюда — галочка встанет сама.';

  return (
    <div>
      <Checkbox checked={!!link} onChange={onChange} className={`text-sm font-medium text-slate-700 ${!link && !url ? 'pointer-events-none opacity-50' : ''}`}>
        Получить уведомление в Telegram, когда будет проведена жеребьёвка
      </Checkbox>
      <p className="mt-1 pl-9 text-xs text-slate-500">{hint}</p>
      {error && <p className="mt-1 pl-9 text-xs text-red-600">{error}</p>}
    </div>
  );
}
