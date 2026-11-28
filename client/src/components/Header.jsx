import { BookOpenCheck } from 'lucide-react';
import { LANGUAGES } from '../data/translations.js';

export default function Header({
  lang,
  onLangChange,
  voiceConfigured,
  loading,
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-5">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-white shadow-sm">
          <BookOpenCheck size={22} strokeWidth={2.2} />
        </div>
        <div>
          <h1 className="text-[22px] font-bold leading-none tracking-tight">
            Voice Khata
          </h1>
          <p className="mt-1.5 text-[11px] text-stone-500">
            आपकी दुकान, आपका हिसाब
          </p>
        </div>
      </div>

      <div className="flex flex-col items-end gap-2">
        <div
          className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold ${
            voiceConfigured
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              voiceConfigured ? 'bg-emerald-600' : 'bg-amber-600'
            }`}
          />
          {loading
            ? 'Checking…'
            : voiceConfigured
              ? 'Voice ready'
              : 'Voice off'}
        </div>
        <select
          aria-label="Language"
          value={lang}
          onChange={(event) => onLangChange(event.target.value)}
          className="rounded-xl border border-stone-200 bg-white px-2 py-1 text-xs font-semibold text-stone-700 outline-none focus:border-brand"
        >
          {LANGUAGES.map((language) => (
            <option key={language.code} value={language.code}>
              {language.label}
            </option>
          ))}
        </select>
      </div>
    </header>
  );
}
