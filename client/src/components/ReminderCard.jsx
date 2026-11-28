import { useState } from 'react';
import { Copy, ExternalLink, MessageCircle, X } from 'lucide-react';

async function copyMessage(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      return true;
    } catch {
      return false;
    }
  }
}

export default function ReminderCard({
  reminder,
  onPhoneSubmit,
  onDismiss,
  disabled,
}) {
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(false);

  if (!reminder) return null;

  const handleCopy = async () => {
    const ok = await copyMessage(reminder.message);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handlePhone = (event) => {
    event.preventDefault();
    if (disabled || !phone.trim()) return;
    onPhoneSubmit(phone.trim());
    setPhone('');
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <MessageCircle size={14} />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-stone-500">
              WhatsApp reminder
            </p>
            <p className="text-[10px] text-stone-400">
              Prepared, not sent automatically
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Dismiss reminder"
          onClick={onDismiss}
          className="grid h-6 w-6 place-items-center rounded-full text-stone-400"
        >
          <X size={14} />
        </button>
      </div>

      <p className="mt-2.5 rounded-xl bg-stone-50 p-2.5 text-[11.5px] leading-relaxed text-stone-700">
        {reminder.message}
      </p>

      {!reminder.phone && (
        <form onSubmit={handlePhone} className="mt-2 flex gap-2">
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            disabled={disabled}
            inputMode="numeric"
            placeholder="10 digit mobile number"
            aria-label="Customer phone number"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] outline-none placeholder:text-stone-400 focus:border-brand disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={disabled || !phone.trim()}
            className="shrink-0 rounded-xl bg-stone-900 px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-40"
          >
            Set
          </button>
        </form>
      )}

      <div className="mt-2 flex gap-2">
        {reminder.url && (
          <a
            href={reminder.url}
            target="_blank"
            rel="noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-[11px] font-semibold text-white active:bg-emerald-700"
          >
            Open WhatsApp
            <ExternalLink size={12} />
          </a>
        )}
        <button
          type="button"
          onClick={handleCopy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white py-2 text-[11px] font-semibold text-stone-700 active:bg-stone-50"
        >
          <Copy size={12} />
          {copied ? 'Copied' : 'Copy message'}
        </button>
      </div>
    </div>
  );
}
