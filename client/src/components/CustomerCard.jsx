import { useState } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { formatRupees } from '../data/translations.js';
import TransactionHistory from './TransactionHistory.jsx';

export default function CustomerCard({ customer, history, highlighted }) {
  const [open, setOpen] = useState(false);
  const cleared = customer.balancePaise <= 0;

  return (
    <div
      className={`rounded-2xl border bg-white transition ${
        highlighted
          ? 'border-brand ring-2 ring-brand/15'
          : 'border-stone-200/80'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3.5 text-left"
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
          {customer.name.charAt(0).toUpperCase()}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[15px] font-semibold text-stone-900">
              {customer.name}
            </p>
            {cleared ? (
              <CheckCircle2 size={13} className="shrink-0 text-emerald-600" />
            ) : (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
            )}
          </div>
          <p className="mt-0.5 truncate text-[10px] text-stone-500">
            {cleared ? 'Hisab clear' : 'Baaki hai'}
            {customer.phone ? ` · ${customer.phone}` : ''}
          </p>
        </div>

        <div className="text-right">
          <p
            className={`text-[15px] font-bold ${
              cleared ? 'text-emerald-700' : 'text-stone-900'
            }`}
          >
            ₹{formatRupees(customer.balancePaise)}
          </p>
          <p className="text-[9px] uppercase tracking-wide text-stone-400">
            baaki
          </p>
        </div>

        <ChevronDown
          size={16}
          className={`shrink-0 text-stone-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-stone-100 px-3.5 pb-2">
          <TransactionHistory transactions={history} />
        </div>
      )}
    </div>
  );
}
