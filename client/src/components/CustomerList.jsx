import { getTransactionHistory } from '../services/ledger.js';
import CustomerCard from './CustomerCard.jsx';

export default function CustomerList({
  customers,
  ledger,
  highlightCustomerId,
}) {
  return (
    <section className="mt-5 px-4">
      <div className="mb-2 flex items-end justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
          Customers
        </h2>
        <span className="text-[10px] text-stone-400">
          {customers.length} log
        </span>
      </div>

      <div className="space-y-2">
        {customers.map((customer) => (
          <CustomerCard
            key={customer.id}
            customer={customer}
            history={getTransactionHistory(ledger, customer.id)}
            highlighted={highlightCustomerId === customer.id}
          />
        ))}
      </div>
    </section>
  );
}
