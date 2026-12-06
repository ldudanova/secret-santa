import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { formatBudget, type Box } from '../lib/types';

// Заготовка: участники, приглашение и жеребьёвка появятся на следующем шаге
export default function BoxPage() {
  const { id } = useParams();
  const [box, setBox] = useState<Box | null | undefined>(undefined);

  useEffect(() => {
    supabase
      .from('boxes')
      .select('*')
      .eq('id', id!)
      .maybeSingle()
      .then(({ data }) => setBox(data as Box | null));
  }, [id]);

  if (box === undefined) return <p className="text-slate-500">Загрузка…</p>;
  if (box === null) return <p className="text-slate-500">Коробка не найдена или у вас нет к ней доступа.</p>;

  const budget = formatBudget(box);
  return (
    <div>
      <Link to="/" className="text-sm text-sky-700 hover:underline">← Мои коробки</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-800">{box.name}</h1>
      {budget && <p className="mt-1 text-slate-500">Бюджет: {budget}</p>}
      <p className="mt-6 rounded-2xl bg-white p-6 text-slate-500 shadow-sm">
        Здесь скоро будут участники, ссылка-приглашение и жеребьёвка.
      </p>
    </div>
  );
}
