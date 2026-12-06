import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { MAX_BOXES, formatBudget, type Box } from '../lib/types';

export default function BoxesPage() {
  const { user } = useAuth();
  const [boxes, setBoxes] = useState<Box[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // RLS сама отдаёт только коробки, где я админ или участник
    supabase
      .from('boxes')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setBoxes(data as Box[]);
      });
  }, []);

  if (error) return <p className="text-red-600">Ошибка загрузки: {error}</p>;
  if (!boxes) return <p className="text-slate-500">Загрузка…</p>;

  const myAdminCount = boxes.filter((b) => b.admin_id === user?.id).length;
  const canCreate = myAdminCount < MAX_BOXES;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Мои коробки</h1>
        {canCreate ? (
          <Link to="/boxes/new" className="rounded-lg bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-700">
            + Создать коробку
          </Link>
        ) : (
          <span className="text-sm text-slate-500">Можно создать не больше {MAX_BOXES} коробок</span>
        )}
      </div>

      {boxes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          <p className="mb-1 text-4xl">🎁</p>
          <p>У вас пока нет коробок.</p>
          <p className="text-sm">Создайте свою или попросите у организатора ссылку-приглашение.</p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {boxes.map((box) => {
            const budget = formatBudget(box);
            return (
              <li key={box.id}>
                <Link
                  to={`/boxes/${box.id}`}
                  className="block rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h2 className="text-lg font-semibold text-slate-800">{box.name}</h2>
                    {box.admin_id === user?.id && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        организатор
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">
                    {box.status === 'drawn' ? '✅ Жеребьёвка проведена' : '⏳ Ждёт жеребьёвки'}
                  </p>
                  {budget && <p className="mt-1 text-sm text-slate-500">Бюджет: {budget}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
