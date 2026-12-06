import { useLocation, useNavigate } from 'react-router-dom';

/**
 * «← Назад»: возвращает на предыдущую страницу сайта.
 * Если страницу открыли сразу по ссылке (истории нет), ведёт на fallback.
 */
export default function BackLink({ fallback }: { fallback: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  // У первой страницы в истории React Router ключ всегда 'default'
  const hasHistory = location.key !== 'default';

  return (
    <button
      type="button"
      onClick={() => (hasHistory ? navigate(-1) : navigate(fallback))}
      className="text-sm text-sky-700 hover:underline"
    >
      ← Назад
    </button>
  );
}
