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
  const readOnly = disabled || !onChange;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={readOnly}
      onClick={() => onChange?.(!checked)}
      className="group flex items-center gap-2.5 text-sm font-medium text-indigo-950 disabled:cursor-default"
    >
      <span
        className={`relative h-7 w-12 rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#2c5698]' : 'bg-slate-200'
        } ${readOnly ? '' : 'group-hover:brightness-110'} group-focus-visible:ring-2 group-focus-visible:ring-sky-400 group-focus-visible:ring-offset-2`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-all duration-200 ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </span>
      {label}
    </button>
  );
}
