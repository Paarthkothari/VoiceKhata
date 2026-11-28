import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { formatRupees } from '../data/translations.js';

export default function LedgerSummary({
  totalOutstandingPaise,
  todayCreditPaise,
  todayPaymentPaise,
}) {
  return (
    <section className="mx-4 rounded-3xl bg-brand p-5 text-white shadow-lg shadow-emerald-950/10">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-100/80">
          Total outstanding
        </p>
        <Wallet size={18} className="text-emerald-200" />
      </div>

      <p className="mt-2 text-[38px] font-bold leading-none tracking-tight">
        ₹{formatRupees(totalOutstandingPaise)}
      </p>
      <p className="mt-1.5 text-[11px] text-emerald-100/70">Kul baaki</p>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-white/10 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-emerald-100/80">
            <ArrowUpRight size={13} />
            Aaj udhaar
          </div>
          <p className="mt-1 text-[17px] font-semibold">
            ₹{formatRupees(todayCreditPaise)}
          </p>
        </div>
        <div className="rounded-2xl bg-white/10 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-emerald-100/80">
            <ArrowDownLeft size={13} />
            Aaj jama
          </div>
          <p className="mt-1 text-[17px] font-semibold">
            ₹{formatRupees(todayPaymentPaise)}
          </p>
        </div>
      </div>
    </section>
  );
}
