/** Переключатель-«тоггл» с подписью справа */
export default function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled || !onChange}
      onClick={() => onChange?.(!checked)}
      className="flex items-center gap-2 text-sm text-slate-700 disabled:cursor-default disabled:opacity-60"
    >
      <span className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-indigo-700' : 'bg-slate-300'}`}>
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
      {label}
    </button>
  );
}
