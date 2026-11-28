import { ArrowRight, ShieldCheck } from 'lucide-react';
import { formatRupees } from '../data/translations.js';

function titleFor(pending) {
  if (pending.kind === 'UNDO') return 'Undo entry';
  if (pending.kind === 'REMINDER') return 'WhatsApp reminder';
  if (pending.kind === 'ADD_CUSTOMER') return 'New customer';
  if (pending.confirmationCount > 0) return 'Confirm again';
  return 'Confirm entry';
}

export default function ConfirmationCard({
  pending,
  customerName,
  currentBalancePaise,
  expectedBalancePaise,
  onConfirm,
  onCancel,
  disabled,
}) {
  if (!pending) return null;

  const isTransaction = pending.kind === 'TRANSACTION';
  const isUndo = pending.kind === 'UNDO';
  const isReminder = pending.kind === 'REMINDER';
  const isAddCustomer = pending.kind === 'ADD_CUSTOMER';
  const isCredit = pending.intent === 'ADD_CREDIT';
  const amount = formatRupees(pending.amountPaise);
  const name = customerName || pending.customerName || 'Customer';
  const secondStep =
    pending.confirmationCount > 0 && pending.requiredConfirmations > 1;

  return (
    <div className="rounded-2xl border border-brand/20 bg-white p-3.5 shadow-sm">
      <div className="flex items-start gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
          <ShieldCheck size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-stone-500">
            {titleFor(pending)}
          </p>
          {pending.requiredConfirmations > 1 && (
            <p className="mt-0.5 text-[10px] font-medium text-amber-700">
              Step {pending.confirmationCount + 1} of{' '}
              {pending.requiredConfirmations} · Bada amount
            </p>
          )}
        </div>
        {isTransaction && (
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
              isCredit
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {isCredit ? 'Udhaar' : 'Jama'}
          </span>
        )}
      </div>

      {isTransaction && (
        <>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold text-stone-900">
                {name}
              </p>
              <p className="text-[10px] text-stone-400">
                {isCredit ? 'Naya udhaar' : 'Payment mila'}
              </p>
            </div>
            <p className="text-[24px] font-bold leading-none text-stone-900">
              ₹{amount}
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-[11px]">
            <span className="text-stone-500">
              Abhi: ₹{formatRupees(currentBalancePaise)}
            </span>
            <ArrowRight size={13} className="text-stone-400" />
            <span className="font-semibold text-stone-800">
              Baad: ₹{formatRupees(Math.max(0, expectedBalancePaise))}
            </span>
          </div>
        </>
      )}

      {isUndo && (
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[16px] font-semibold text-stone-900">{name}</p>
            <p className="text-[10px] text-stone-400">
              Entry reverse hogi, delete nahi.
            </p>
          </div>
          <p className="text-[22px] font-bold leading-none text-stone-900">
            ₹{amount}
          </p>
        </div>
      )}

      {isAddCustomer && (
        <div className="mt-3">
          <p className="text-[16px] font-semibold text-stone-900">
            {pending.customerName}
          </p>
          <p className="text-[10px] text-stone-400">
            Naya customer · Opening balance ₹0
          </p>
        </div>
      )}

      {isReminder && (
        <div className="mt-3">
          <p className="text-[16px] font-semibold text-stone-900">{name}</p>
          <p className="text-[10px] text-stone-400">
            Confirm ke baad WhatsApp khulega. Message khud nahi jayega.
          </p>
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={disabled}
          className="rounded-xl border border-stone-300 bg-white py-2.5 text-[13px] font-semibold text-stone-700 active:bg-stone-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={disabled}
          className="rounded-xl bg-brand py-2.5 text-[13px] font-semibold text-white shadow-sm active:bg-brand-dark disabled:opacity-50"
        >
          {secondStep ? 'Confirm again' : 'Confirm'}
        </button>
      </div>
    </div>
  );
}
