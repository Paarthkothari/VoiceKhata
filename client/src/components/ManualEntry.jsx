import { useState } from 'react';
import { Keyboard, PenLine, Send, X } from 'lucide-react';

export default function ManualEntry({
  customers,
  onCommand,
  onManual,
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('command');
  const [text, setText] = useState('');
  const [customerId, setCustomerId] = useState(customers[0]?.id || 'new');
  const [newName, setNewName] = useState('');
  const [type, setType] = useState('CREDIT');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  const openMode = (nextMode) => {
    setMode(nextMode);
    setOpen(true);
    setError('');
  };

  const submitCommand = (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || disabled) return;
    onCommand(value);
    setText('');
  };

  const submitManual = (event) => {
    event.preventDefault();
    if (disabled) return;

    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Sahi amount daaliye.');
      return;
    }
    if (customerId === 'new' && newName.trim().length < 2) {
      setError('Customer ka naam daaliye.');
      return;
    }

    setError('');
    onManual({
      customerId: customerId === 'new' ? null : customerId,
      customerName: customerId === 'new' ? newName.trim() : '',
      type,
      amountRupees: amount,
    });
    setAmount('');
  };

  return (
    <div className="mt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openMode('command')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              open && mode === 'command'
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            <Keyboard size={11} />
            Type
          </button>
          <button
            type="button"
            onClick={() => openMode('form')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              open && mode === 'form'
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            <PenLine size={11} />
            Manual
          </button>
        </div>

        {open && (
          <button
            type="button"
            aria-label="Close entry"
            onClick={() => setOpen(false)}
            className="grid h-6 w-6 place-items-center rounded-full text-stone-400"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && mode === 'command' && (
        <form onSubmit={submitCommand} className="mt-2 flex gap-2">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            disabled={disabled}
            placeholder="Ramesh ne 450 ka udhaar liya"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] text-stone-800 outline-none placeholder:text-stone-400 focus:border-brand disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={disabled || !text.trim()}
            aria-label="Send command"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-stone-900 text-white disabled:opacity-40"
          >
            <Send size={15} />
          </button>
        </form>
      )}

      {open && mode === 'form' && (
        <form
          onSubmit={submitManual}
          className="mt-2 space-y-2 rounded-2xl border border-stone-200 bg-white p-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              disabled={disabled}
              aria-label="Customer"
              className="min-w-0 rounded-xl border border-stone-200 bg-white px-2 py-2 text-[12px] text-stone-800 outline-none focus:border-brand disabled:opacity-50"
            >
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
              <option value="new">+ New customer</option>
            </select>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => setType('CREDIT')}
                className={`rounded-lg py-1 text-[10px] font-bold ${
                  type === 'CREDIT'
                    ? 'bg-white text-amber-800 shadow-sm'
                    : 'text-stone-500'
                }`}
              >
                Udhaar
              </button>
              <button
                type="button"
                onClick={() => setType('PAYMENT')}
                className={`rounded-lg py-1 text-[10px] font-bold ${
                  type === 'PAYMENT'
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-stone-500'
                }`}
              >
                Jama
              </button>
            </div>
          </div>

          {customerId === 'new' && (
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              disabled={disabled}
              placeholder="Customer ka naam"
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] outline-none placeholder:text-stone-400 focus:border-brand disabled:opacity-50"
            />
          )}

          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-stone-400">
                ₹
              </span>
              <input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                disabled={disabled}
                inputMode="decimal"
                placeholder="Amount"
                aria-label="Amount in rupees"
                className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-7 pr-3 text-[12px] outline-none placeholder:text-stone-400 focus:border-brand disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={disabled}
              className="shrink-0 rounded-xl bg-brand px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-40"
            >
              Continue
            </button>
          </div>

          {error && <p className="text-[10px] text-red-600">{error}</p>}
          <p className="text-[9.5px] leading-snug text-stone-400">
            Confirmation ke baad hi save hoga.
          </p>
        </form>
      )}
    </div>
  );
}
