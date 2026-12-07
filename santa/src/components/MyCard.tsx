import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { friendlyError } from '../lib/errors';
import type { Participant, ParticipantDetails } from '../lib/types';
import { card, inputCls, primaryBtn } from './ui';
import Avatar from './Avatar';
import TelegramCheckbox from './TelegramCheckbox';

interface Props {
  me: Participant;
  onNameChange: () => void;
  title?: string;
  note?: string;
  /** Показать чекбокс уведомлений в Telegram (только в своей карточке) */
  telegram?: boolean;
}

/** Карточка текущего участника: имя, пожелания, адрес, телефон */
export default function MyCard({ me, onNameChange, title = 'Моя карточка', note, telegram = false }: Props) {
  const [name, setName] = useState(me.name);
  const [wishes, setWishes] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    supabase
      .from('participant_details')
      .select('*')
      .eq('participant_id', me.id)
      .maybeSingle()
      .then(({ data }) => {
        const d = data as ParticipantDetails | null;
        setWishes(d?.wishes ?? '');
        setAddress(d?.address ?? '');
        setPhone(d?.phone ?? '');
        setLoaded(true);
      });
  }, [me.id]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);

    const trimmedName = name.trim();
    if (trimmedName && trimmedName !== me.name) {
      const { error } = await supabase.from('participants').update({ name: trimmedName }).eq('id', me.id);
      if (error) {
        setBusy(false);
        setStatus({ ok: false, text: friendlyError(error) });
        return;
      }
      onNameChange();
    }

    const empty = (s: string) => (s.trim() === '' ? null : s.trim());
    const { error } = await supabase.from('participant_details').upsert({
      participant_id: me.id,
      wishes: empty(wishes),
      address: empty(address),
      phone: empty(phone),
    });
    setBusy(false);
    setStatus(error ? { ok: false, text: error.message } : { ok: true, text: 'Сохранено' });
  }

  if (!loaded) return <section className={card}><p className="text-slate-500">Загрузка карточки…</p></section>;

  return (
    <section className={card}>
      <div className="mb-4 flex items-center gap-4">
        <Avatar id={me.id} />
        <div>
          <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
          <p className="text-sm text-slate-500">
            {note ?? 'Пожелания, адрес и телефон увидит только твой Тайный Санта после жеребьёвки.'}
          </p>
        </div>
      </div>
      <form onSubmit={save} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Имя</span>
          <input required maxLength={60} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Пожелания</span>
          <textarea
            rows={4}
            maxLength={2000}
            className={inputCls}
            placeholder="Что ты хотел(а) бы получить? Что точно не дарить?"
            value={wishes}
            onChange={(e) => setWishes(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Адрес для доставки <span className="font-normal text-slate-400">(необязательно)</span>
          </span>
          <textarea rows={2} maxLength={500} className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Телефон <span className="font-normal text-slate-400">(необязательно)</span>
          </span>
          <input type="tel" maxLength={40} className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        {/* Сохраняется сразу, без кнопки «Сохранить» */}
        {telegram && <TelegramCheckbox />}
        <div className="flex items-center gap-3">
          <button disabled={busy} className={primaryBtn}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
          {status && (
            <span className={`text-sm ${status.ok ? 'text-emerald-700' : 'text-red-600'}`}>{status.text}</span>
          )}
        </div>
      </form>
    </section>
  );
}
