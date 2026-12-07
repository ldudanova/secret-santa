import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { friendlyError } from '../lib/errors';
import { displayName, useAuth } from '../auth/AuthProvider';
import { CURRENCIES } from '../lib/types';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2';

export default function CreateBoxPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [budgetEnabled, setBudgetEnabled] = useState(true);
  const [currency, setCurrency] = useState('RUB');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [takesPart, setTakesPart] = useState(true);
  const [adminName, setAdminName] = useState(displayName(user));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const pMin = budgetEnabled && min !== '' ? Number(min) : null;
    const pMax = budgetEnabled && max !== '' ? Number(max) : null;
    if (pMin != null && pMax != null && pMin > pMax) {
      setError('Минимальная сумма больше максимальной');
      return;
    }

    setBusy(true);
    const { data, error } = await supabase.rpc('create_box', {
      p_name: name,
      p_budget_enabled: budgetEnabled,
      p_currency: currency,
      p_min: pMin,
      p_max: pMax,
      p_admin_takes_part: takesPart,
      p_admin_name: takesPart ? adminName : null,
    });
    setBusy(false);

    if (error) setError(friendlyError(error));
    else navigate(`/boxes/${data}`);
  }

  return (
    <div className="mx-auto max-w-lg">
      <Link to="/" className="text-sm text-sky-700 hover:underline">← Мои коробки</Link>
      <h1 className="mb-6 mt-2 text-2xl font-bold text-slate-800">Новая коробка</h1>

      <form onSubmit={submit} className="space-y-6 rounded-2xl bg-white p-4 shadow-sm sm:p-6">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Название</span>
          <input
            required
            maxLength={80}
            className={input}
            placeholder="Новый год у Любы"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <fieldset className="space-y-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={budgetEnabled} onChange={(e) => setBudgetEnabled(e.target.checked)} />
            <span className="text-sm font-medium text-slate-700">Ограничить стоимость подарка</span>
          </label>
          {budgetEnabled && (
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-500">От</span>
                <input type="number" min={0} className={input} value={min} onChange={(e) => setMin(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-500">До</span>
                <input type="number" min={0} className={input} value={max} onChange={(e) => setMax(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-500">Валюта</span>
                <select className={input} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} {c.symbol}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={takesPart} onChange={(e) => setTakesPart(e.target.checked)} />
            <span className="text-sm font-medium text-slate-700">Я тоже участвую в игре</span>
          </label>
          {takesPart ? (
            <label className="block">
              <span className="mb-1 block text-xs text-slate-500">Как тебя будут видеть участники</span>
              <input required className={input} value={adminName} onChange={(e) => setAdminName(e.target.value)} />
            </label>
          ) : (
            <p className="text-xs text-slate-500">
              Ты будешь только организатором: добавишь участников и проведёшь жеребьёвку, но подарок не получишь.
            </p>
          )}
        </fieldset>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          disabled={busy}
          className="w-full rounded-lg bg-sky-600 px-4 py-2.5 font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {busy ? 'Создаём…' : 'Создать коробку'}
        </button>
      </form>
    </div>
  );
}
