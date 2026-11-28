import { describe, expect, it } from 'vitest';
import {
  addCredit,
  addCustomer,
  getCustomerBalance,
  getDailySummary,
  getKolkataDateKey,
  getLastActiveTransaction,
  getTotalOutstanding,
  getTransactionHistory,
  loadLedger,
  normalizePhone,
  recordPayment,
  saveLedger,
  setCustomerPhone,
  STORAGE_KEY,
  undoLastTransaction,
  LedgerError,
} from '../client/src/services/ledger.js';
import { createSeedState } from '../client/src/data/seed.js';

const NOW = new Date('2026-11-29T10:00:00+05:30');

function seeded() {
  return createSeedState(NOW);
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()],
  };
}

describe('ledger balances', () => {
  it('starts with the documented seed balances', () => {
    const state = seeded();
    expect(getCustomerBalance(state, 'customer_001')).toBe(120000);
    expect(getCustomerBalance(state, 'customer_002')).toBe(30000);
    expect(getCustomerBalance(state, 'customer_003')).toBe(0);
    expect(getTotalOutstanding(state)).toBe(150000);
  });

  it('adds credit and recalculates the balance', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 45000, 'txn_1', {
      timestamp: NOW,
    });
    expect(getCustomerBalance(state, 'customer_001')).toBe(165000);
    expect(getTotalOutstanding(state)).toBe(195000);
    expect(state.transactions).toHaveLength(1);
    expect(state.transactions[0].status).toBe('ACTIVE');
  });

  it('records a repayment and reduces the balance', () => {
    let state = seeded();
    state = recordPayment(state, 'customer_002', 20000, 'txn_2', {
      timestamp: NOW,
    });
    expect(getCustomerBalance(state, 'customer_002')).toBe(10000);
    expect(getTotalOutstanding(state)).toBe(130000);
  });

  it('does not mutate the previous state object', () => {
    const state = seeded();
    const next = addCredit(state, 'customer_001', 45000, 'txn_1', {
      timestamp: NOW,
    });
    expect(state.transactions).toHaveLength(0);
    expect(next.transactions).toHaveLength(1);
    expect(getCustomerBalance(state, 'customer_001')).toBe(120000);
  });

  it('returns transaction history newest first', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 10000, 'txn_a', {
      timestamp: '2026-11-28T10:00:00+05:30',
    });
    state = addCredit(state, 'customer_001', 20000, 'txn_b', {
      timestamp: '2026-11-29T10:00:00+05:30',
    });
    const history = getTransactionHistory(state, 'customer_001');
    expect(history.map((item) => item.id)).toEqual(['txn_b', 'txn_a']);
  });
});

describe('ledger validation', () => {
  it('rejects zero, negative, fractional and unsafe amounts', () => {
    const state = seeded();
    for (const amount of [0, -100, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2]) {
      expect(() =>
        addCredit(state, 'customer_001', amount, `bad_${String(amount)}`)
      ).toThrow(LedgerError);
    }
  });

  it('rejects unknown customers', () => {
    const state = seeded();
    expect(() =>
      addCredit(state, 'missing', 10000, 'txn_x', { timestamp: NOW })
    ).toThrow(/Customer not found/);
  });

  it('rejects duplicate transaction ids', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 10000, 'txn_dup', {
      timestamp: NOW,
    });
    expect(() =>
      addCredit(state, 'customer_001', 10000, 'txn_dup', { timestamp: NOW })
    ).toThrow(/already exists/);
  });

  it('rejects repayments above the outstanding balance', () => {
    const state = seeded();
    expect(() =>
      recordPayment(state, 'customer_002', 30001, 'txn_over', {
        timestamp: NOW,
      })
    ).toThrow(/exceeds/);

    const exact = recordPayment(state, 'customer_002', 30000, 'txn_exact', {
      timestamp: NOW,
    });
    expect(getCustomerBalance(exact, 'customer_002')).toBe(0);
  });
});

describe('undo', () => {
  it('reverses the latest active transaction without deleting it', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 45000, 'txn_undo', {
      timestamp: NOW,
    });
    expect(getLastActiveTransaction(state).id).toBe('txn_undo');

    const result = undoLastTransaction(state, NOW);
    expect(result.balancePaise).toBe(120000);
    expect(getCustomerBalance(result.state, 'customer_001')).toBe(120000);
    expect(result.state.transactions).toHaveLength(1);
    expect(result.state.transactions[0].status).toBe('REVERSED');
    expect(result.state.transactions[0].reversedAt).toBeTruthy();
  });

  it('fails when there is nothing to undo', () => {
    expect(() => undoLastTransaction(seeded(), NOW)).toThrow(/no transaction/i);
  });
});

describe('daily summary', () => {
  it('uses the Asia/Kolkata date and active transactions only', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 10000, 'txn_today_1', {
      timestamp: '2026-11-29T00:30:00+05:30',
    });
    state = addCredit(state, 'customer_001', 20000, 'txn_yesterday', {
      timestamp: '2026-11-28T23:30:00+05:30',
    });
    state = recordPayment(state, 'customer_002', 5000, 'txn_today_2', {
      timestamp: '2026-11-29T09:00:00+05:30',
    });

    const summary = getDailySummary(state, NOW);
    expect(summary.dateKey).toBe('2026-11-29');
    expect(summary.creditPaise).toBe(10000);
    expect(summary.paymentPaise).toBe(5000);
    expect(summary.count).toBe(2);
    expect(summary.totalOutstandingPaise).toBe(175000);
  });

  it('excludes reversed transactions from summaries', () => {
    let state = seeded();
    state = addCredit(state, 'customer_001', 10000, 'txn_rev', {
      timestamp: NOW,
    });
    state = undoLastTransaction(state, NOW).state;
    const summary = getDailySummary(state, NOW);
    expect(summary.creditPaise).toBe(0);
    expect(summary.count).toBe(0);
  });

  it('formats IST date keys regardless of UTC offset', () => {
    expect(getKolkataDateKey(new Date('2026-11-28T19:00:00Z'))).toBe(
      '2026-11-29'
    );
  });
});

describe('customers and phone numbers', () => {
  it('adds customers and rejects duplicates', () => {
    let state = seeded();
    state = addCustomer(state, {
      name: 'Mohan',
      aliases: ['mohan'],
      openingBalancePaise: 0,
    });
    expect(state.customers).toHaveLength(4);
    expect(state.customers[3].name).toBe('Mohan');
    expect(() => addCustomer(state, { name: 'mohan' })).toThrow(/already exists/);
  });

  it('normalizes Indian mobile numbers', () => {
    expect(normalizePhone('9876543210')).toBe('9876543210');
    expect(normalizePhone('+91 98765 43210')).toBe('9876543210');
    expect(normalizePhone('09876543210')).toBe('9876543210');
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('5876543210')).toBeNull();
  });

  it('stores a validated phone number', () => {
    const state = setCustomerPhone(seeded(), 'customer_001', '+91 98765 43210');
    expect(state.customers[0].phone).toBe('9876543210');
  });
});

describe('localStorage persistence', () => {
  it('seeds once and reloads the same data', () => {
    const storage = createMemoryStorage();
    const first = loadLedger(storage, NOW);
    expect(first.isNew).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();

    const second = loadLedger(storage, NOW);
    expect(second.isNew).toBe(false);
    expect(second.state.customers).toHaveLength(3);
    expect(getTotalOutstanding(second.state)).toBe(150000);
  });

  it('round-trips saved transactions', () => {
    const storage = createMemoryStorage();
    const { state } = loadLedger(storage, NOW);
    const next = addCredit(state, 'customer_001', 45000, 'txn_saved', {
      timestamp: NOW,
    });
    expect(saveLedger(next, storage)).toEqual({ ok: true });
    const reloaded = loadLedger(storage, NOW);
    expect(getCustomerBalance(reloaded.state, 'customer_001')).toBe(165000);
  });

  it('keeps a backup of corrupted data and warns', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, '{not valid json');
    const result = loadLedger(storage, NOW);
    expect(result.warning).toBeTruthy();
    expect(result.state.customers).toHaveLength(3);
    const backupKey = storage
      .keys()
      .find((key) => key.startsWith(`${STORAGE_KEY}:corrupt:`));
    expect(backupKey).toBeTruthy();
    expect(storage.getItem(backupKey)).toBe('{not valid json');
  });

  it('reports storage write failures instead of throwing', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {},
    };
    expect(saveLedger(seeded(), storage)).toMatchObject({ ok: false });
  });
});
