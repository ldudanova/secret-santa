import type { ReactNode } from 'react';

/** Чекбокс в стиле макета: скруглённый квадрат, при выборе — синий с белой галочкой */
export default function Checkbox({
  checked,
  onChange,
  children,
  className = '',
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex cursor-pointer select-none items-center gap-3 ${className}`}>
      {/* Настоящий input остаётся (для клавиатуры и скринридеров), но невидим */}
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 peer-focus-visible:ring-offset-2 ${
          checked ? 'border-[#2c5698] bg-[#2c5698] text-white' : 'border-sky-300 bg-sky-50 hover:border-sky-400'
        }`}
      >
        {checked && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      {children}
    </label>
  );
}
