import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import {
  formatRupees,
  formatTransactionDate,
} from '../data/translations.js';

export default function TransactionHistory({ transactions }) {
  if (!transactions.length) {
    return (
      <p className="py-3 text-[11px] text-stone-400">
        Abhi koi entry nahi hai.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-stone-100">
      {transactions.map((transaction) => {
        const isCredit = transaction.type === 'CREDIT';
        const reversed = transaction.status === 'REVERSED';
        return (
          <li
            key={transaction.id}
            className={`flex items-center gap-3 py-2.5 ${
              reversed ? 'opacity-50' : ''
            }`}
          >
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                isCredit
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isCredit ? (
                <ArrowUpRight size={15} />
              ) : (
                <ArrowDownLeft size={15} />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-stone-800">
                {isCredit ? 'Udhaar' : 'Jama'}
                {reversed && (
                  <span className="ml-1.5 text-[9px] font-semibold uppercase tracking-wide text-stone-400">
                    reversed
                  </span>
                )}
              </p>
              <p className="text-[10px] text-stone-400">
                {formatTransactionDate(transaction.timestamp)} ·{' '}
                {transaction.source}
              </p>
            </div>

            <p
              className={`text-[13px] font-semibold ${
                isCredit ? 'text-stone-800' : 'text-emerald-700'
              } ${reversed ? 'line-through' : ''}`}
            >
              {isCredit ? '+' : '−'}₹{formatRupees(transaction.amountPaise)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
