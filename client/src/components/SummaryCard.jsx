import { ArrowDownLeft, ArrowUpRight, ReceiptText, X } from 'lucide-react';
import { formatRupees } from '../data/translations.js';

export default function SummaryCard({ summary, onDismiss }) {
  if (!summary) return null;

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-soft text-brand">
            <ReceiptText size={14} />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-stone-500">
              Aaj ka hisaab
            </p>
            <p className="text-[10px] text-stone-400">
              {summary.count} entries · {summary.dateKey}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Dismiss summary"
          onClick={onDismiss}
          className="grid h-6 w-6 place-items-center rounded-full text-stone-400"
        >
          <X size={14} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-amber-50 p-2 text-center">
          <ArrowUpRight size={13} className="mx-auto text-amber-700" />
          <p className="mt-0.5 text-[9px] font-medium text-amber-800/70">
            Udhaar
          </p>
          <p className="text-[11px] font-bold text-amber-900">
            ₹{formatRupees(summary.creditPaise)}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50 p-2 text-center">
          <ArrowDownLeft size={13} className="mx-auto text-emerald-700" />
          <p className="mt-0.5 text-[9px] font-medium text-emerald-800/70">
            Jama
          </p>
          <p className="text-[11px] font-bold text-emerald-900">
            ₹{formatRupees(summary.paymentPaise)}
          </p>
        </div>
        <div className="rounded-xl bg-stone-50 p-2 text-center">
          <span className="text-[13px] font-bold text-stone-500">₹</span>
          <p className="mt-0.5 text-[9px] font-medium text-stone-500">
            Kul baaki
          </p>
          <p className="text-[11px] font-bold text-stone-800">
            {formatRupees(summary.totalOutstandingPaise)}
          </p>
        </div>
      </div>
    </div>
  );
}
