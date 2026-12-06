import { useState } from 'react';
import { inviteUrl } from '../lib/types';
import { card, inputCls, secondaryBtn } from './ui';

export default function InviteLink({ code }: { code: string }) {
  const url = inviteUrl(code);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Буфер обмена недоступен (например, сайт открыт не по https) — пусть скопируют вручную
      window.prompt('Скопируйте ссылку:', url);
    }
  }

  return (
    <section className={card}>
      <h2 className="mb-1 text-lg font-semibold text-slate-800">Ссылка-приглашение</h2>
      <p className="mb-3 text-sm text-slate-500">
        Отправьте её участникам. По ссылке человек войдёт, выберет своё имя из списка или создаст карточку.
      </p>
      <div className="flex gap-2">
        <input readOnly value={url} className={`${inputCls} text-sm text-slate-600`} onFocus={(e) => e.target.select()} />
        <button onClick={copy} className={`${secondaryBtn} shrink-0`}>
          {copied ? 'Скопировано ✓' : 'Скопировать'}
        </button>
      </div>
    </section>
  );
}
