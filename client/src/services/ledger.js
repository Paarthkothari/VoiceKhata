import { createSeedState } from '../data/seed.js';

export const STORAGE_KEY = 'voicekhata:ledger:v1';
export const LEDGER_VERSION = 1;

export class LedgerError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
    this.details = details;
  }
}

const TRANSACTION_TYPES = new Set(['CREDIT', 'PAYMENT']);
const TRANSACTION_STATUSES = new Set(['ACTIVE', 'REVERSED']);

function isSafePositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isSafeNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function findCustomer(state, customerId) {
  return state.customers.find((customer) => customer.id === customerId) || null;
}

export function getCustomerName(state, customerId) {
  return findCustomer(state, customerId)?.name || '';
}

export function getCustomerBalance(state, customerId) {
  const customer = findCustomer(state, customerId);
  if (!customer) {
    throw new LedgerError('UNKNOWN_CUSTOMER', 'Customer not found.');
  }

  let balance = customer.openingBalancePaise;
  for (const transaction of state.transactions) {
    if (transaction.customerId !== customerId) continue;
    if (transaction.status !== 'ACTIVE') continue;
    if (transaction.type === 'CREDIT') balance += transaction.amountPaise;
    if (transaction.type === 'PAYMENT') balance -= transaction.amountPaise;
  }
  return balance;
}

export function getTotalOutstanding(state) {
  return state.customers.reduce(
    (total, customer) => total + getCustomerBalance(state, customer.id),
    0
  );
}

export function getTransactionHistory(state, customerId) {
  return state.transactions
    .filter((transaction) => transaction.customerId === customerId)
    .map((transaction, index) => ({ transaction, index }))
    .sort((a, b) => {
      const timeDiff =
        new Date(b.transaction.timestamp).getTime() -
        new Date(a.transaction.timestamp).getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.index - a.index;
    })
    .map(({ transaction }) => transaction);
}

export function getKolkataDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

export function getDailySummary(state, now = new Date()) {
  const dateKey = getKolkataDateKey(now);
  let creditPaise = 0;
  let paymentPaise = 0;
  let count = 0;

  for (const transaction of state.transactions) {
    if (transaction.status !== 'ACTIVE') continue;
    if (getKolkataDateKey(new Date(transaction.timestamp)) !== dateKey) continue;
    count += 1;
    if (transaction.type === 'CREDIT') creditPaise += transaction.amountPaise;
    if (transaction.type === 'PAYMENT') paymentPaise += transaction.amountPaise;
  }

  return {
    dateKey,
    creditPaise,
    paymentPaise,
    count,
    totalOutstandingPaise: getTotalOutstanding(state),
  };
}

function assertTransactionId(state, transactionId) {
  if (typeof transactionId !== 'string' || transactionId.trim().length === 0) {
    throw new LedgerError('INVALID_TRANSACTION_ID', 'Transaction id is required.');
  }
  const duplicate = state.transactions.some(
    (transaction) => transaction.id === transactionId
  );
  if (duplicate) {
    throw new LedgerError('DUPLICATE_TRANSACTION', 'Transaction already exists.');
  }
}

function assertAmount(amountPaise) {
  if (!isSafePositiveInteger(amountPaise)) {
    throw new LedgerError(
      'INVALID_AMOUNT',
      'Amount must be a positive integer number of paise.'
    );
  }
}

function appendTransaction(state, customerId, type, amountPaise, transactionId, options) {
  assertAmount(amountPaise);
  assertTransactionId(state, transactionId);

  const customer = findCustomer(state, customerId);
  if (!customer) {
    throw new LedgerError('UNKNOWN_CUSTOMER', 'Customer not found.');
  }

  if (type === 'PAYMENT') {
    const balance = getCustomerBalance(state, customerId);
    if (amountPaise > balance) {
      throw new LedgerError(
        'PAYMENT_EXCEEDS_BALANCE',
        'Payment exceeds the outstanding balance.',
        { balancePaise: balance }
      );
    }
  }

  const timestamp =
    options?.timestamp instanceof Date
      ? options.timestamp.toISOString()
      : typeof options?.timestamp === 'string'
        ? options.timestamp
        : new Date().toISOString();

  if (Number.isNaN(new Date(timestamp).getTime())) {
    throw new LedgerError('INVALID_TIMESTAMP', 'Timestamp is invalid.');
  }

  const transaction = {
    id: transactionId,
    customerId,
    type,
    amountPaise,
    timestamp,
    source: options?.source || 'voice',
    status: 'ACTIVE',
  };

  return {
    ...state,
    transactions: [...state.transactions, transaction],
  };
}

export function addCredit(state, customerId, amountPaise, transactionId, options) {
  return appendTransaction(
    state,
    customerId,
    'CREDIT',
    amountPaise,
    transactionId,
    options
  );
}

export function recordPayment(state, customerId, amountPaise, transactionId, options) {
  return appendTransaction(
    state,
    customerId,
    'PAYMENT',
    amountPaise,
    transactionId,
    options
  );
}

export function getLastActiveTransaction(state) {
  let found = null;
  state.transactions.forEach((transaction, index) => {
    if (transaction.status !== 'ACTIVE') return;
    if (!found) {
      found = { transaction, index };
      return;
    }
    const currentTime = new Date(transaction.timestamp).getTime();
    const foundTime = new Date(found.transaction.timestamp).getTime();
    if (currentTime > foundTime || (currentTime === foundTime && index > found.index)) {
      found = { transaction, index };
    }
  });
  return found?.transaction || null;
}

export function undoLastTransaction(state, now = new Date()) {
  const transaction = getLastActiveTransaction(state);
  if (!transaction) {
    throw new LedgerError(
      'NO_ACTIVE_TRANSACTION',
      'There is no transaction to undo.'
    );
  }

  const nextState = {
    ...state,
    transactions: state.transactions.map((item) =>
      item.id === transaction.id
        ? {
            ...item,
            status: 'REVERSED',
            reversedAt: now.toISOString(),
          }
        : item
    ),
  };

  return {
    state: nextState,
    transaction,
    balancePaise: getCustomerBalance(nextState, transaction.customerId),
  };
}

export function addCustomer(state, customer) {
  const name = typeof customer?.name === 'string' ? customer.name.trim() : '';
  if (name.length < 2) {
    throw new LedgerError('INVALID_CUSTOMER', 'Customer name is required.');
  }

  const openingBalancePaise = customer.openingBalancePaise ?? 0;
  if (!isSafeNonNegativeInteger(openingBalancePaise)) {
    throw new LedgerError(
      'INVALID_OPENING_BALANCE',
      'Opening balance must be a non-negative integer number of paise.'
    );
  }

  const normalizedName = name.toLowerCase();
  const duplicate = state.customers.some(
    (existing) => existing.name.toLowerCase() === normalizedName
  );
  if (duplicate) {
    throw new LedgerError('DUPLICATE_CUSTOMER', 'Customer already exists.');
  }

  const id =
    customer.id ||
    `customer_${String(state.customers.length + 1).padStart(3, '0')}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;

  if (state.customers.some((existing) => existing.id === id)) {
    throw new LedgerError('DUPLICATE_CUSTOMER_ID', 'Customer id already exists.');
  }

  const aliases = Array.from(
    new Set(
      [name, ...(Array.isArray(customer.aliases) ? customer.aliases : [])]
        .map((alias) => (typeof alias === 'string' ? alias.trim() : ''))
        .filter(Boolean)
    )
  );

  const record = {
    id,
    name,
    aliases,
    phone: typeof customer.phone === 'string' ? customer.phone : '',
    openingBalancePaise,
    createdAt: new Date().toISOString(),
  };

  return {
    ...state,
    customers: [...state.customers, record],
  };
}

export function setCustomerPhone(state, customerId, phone) {
  const customer = findCustomer(state, customerId);
  if (!customer) {
    throw new LedgerError('UNKNOWN_CUSTOMER', 'Customer not found.');
  }
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new LedgerError('INVALID_PHONE', 'Enter a valid 10 digit mobile number.');
  }
  return {
    ...state,
    customers: state.customers.map((item) =>
      item.id === customerId ? { ...item, phone: normalized } : item
    ),
  };
}

/**
 * Returns a 10 digit Indian mobile number, or null.
 */
export function normalizePhone(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  let digits = String(input).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

export function toWhatsAppNumber(phone) {
  const normalized = normalizePhone(phone);
  return normalized ? `91${normalized}` : null;
}

function isValidLedgerShape(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.version !== LEDGER_VERSION) return false;
  if (!Array.isArray(value.customers) || !Array.isArray(value.transactions)) {
    return false;
  }

  const customerIds = new Set();
  for (const customer of value.customers) {
    if (!customer || typeof customer !== 'object') return false;
    if (typeof customer.id !== 'string' || !customer.id) return false;
    if (typeof customer.name !== 'string' || !customer.name) return false;
    if (!isSafeNonNegativeInteger(customer.openingBalancePaise)) return false;
    if (!Array.isArray(customer.aliases)) return false;
    if (customerIds.has(customer.id)) return false;
    customerIds.add(customer.id);
  }

  const transactionIds = new Set();
  for (const transaction of value.transactions) {
    if (!transaction || typeof transaction !== 'object') return false;
    if (typeof transaction.id !== 'string' || !transaction.id) return false;
    if (!customerIds.has(transaction.customerId)) return false;
    if (!TRANSACTION_TYPES.has(transaction.type)) return false;
    if (!isSafePositiveInteger(transaction.amountPaise)) return false;
    if (!TRANSACTION_STATUSES.has(transaction.status)) return false;
    if (typeof transaction.timestamp !== 'string') return false;
    if (Number.isNaN(new Date(transaction.timestamp).getTime())) return false;
    if (transactionIds.has(transaction.id)) return false;
    transactionIds.add(transaction.id);
  }

  return true;
}

function getStorage(storage) {
  if (storage) return storage;
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function loadLedger(storage, now = new Date()) {
  const target = getStorage(storage);
  if (!target) {
    return { state: createSeedState(now), warning: null, isNew: true };
  }

  let raw = null;
  try {
    raw = target.getItem(STORAGE_KEY);
  } catch {
    return {
      state: createSeedState(now),
      warning: 'Storage is not available. Changes may not be saved.',
      isNew: true,
    };
  }

  if (raw == null) {
    const state = createSeedState(now);
    const saved = saveLedger(state, target);
    return {
      state,
      warning: saved.ok
        ? null
        : 'Storage is not available. Changes may not be saved.',
      isNew: true,
    };
  }

  try {
    const parsed = JSON.parse(raw);
    if (!isValidLedgerShape(parsed)) {
      throw new Error('Invalid ledger shape');
    }
    return { state: parsed, warning: null, isNew: false };
  } catch {
    // Preserve the damaged value instead of silently discarding it.
    try {
      target.setItem(`${STORAGE_KEY}:corrupt:${Date.now()}`, raw);
      target.removeItem(STORAGE_KEY);
    } catch {
      // If the backup fails, keep the original value untouched.
    }
    return {
      state: createSeedState(now),
      warning:
        'Saved ledger data was unreadable. A backup was kept and demo data was loaded.',
      isNew: true,
    };
  }
}

export function saveLedger(state, storage) {
  const target = getStorage(storage);
  if (!target) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error?.name || 'STORAGE_WRITE_FAILED' };
  }
}
