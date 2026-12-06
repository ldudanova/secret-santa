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
      className="group flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium sm:gap-2 sm:text-sm text-indigo-950 disabled:cursor-default"
    >
      <span
        className={`relative h-6 w-10 shrink-0 rounded-full sm:h-7 sm:w-12 transition-colors duration-200 ${
          checked ? 'bg-[#2c5698]' : 'bg-slate-200'
        } ${readOnly ? '' : 'group-hover:brightness-110'} group-focus-visible:ring-2 group-focus-visible:ring-sky-400 group-focus-visible:ring-offset-2`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full sm:h-5 sm:w-5 bg-white shadow-sm transition-all duration-200 ${
            checked ? 'left-5 sm:left-6' : 'left-1'
          }`}
        />
      </span>
      {label}
    </button>
  );
}
