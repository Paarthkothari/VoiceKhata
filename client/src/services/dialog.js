import {
  classifyConfirmation,
  extractAmount,
  extractCustomerName,
  matchCustomer,
  normalizeText,
  parseCommand,
} from './parser.js';
import {
  addCredit,
  addCustomer,
  findCustomer,
  getCustomerBalance,
  getDailySummary,
  getLastActiveTransaction,
  LedgerError,
  recordPayment,
  setCustomerPhone,
  toWhatsAppNumber,
  undoLastTransaction,
} from './ledger.js';
import { formatRupees, t } from '../data/translations.js';

export const LARGE_AMOUNT_PAISE = 500000; // ₹5,000
export const PENDING_TIMEOUT_MS = 120000;
export const MAX_CLARIFICATION_ATTEMPTS = 2;

function createId(prefix) {
  const random =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

export function createSession() {
  return {
    status: 'IDLE',
    pending: null,
    clarification: null,
    lastResponse: null,
    lastTranscript: '',
    highlightCustomerId: null,
    summary: null,
    reminder: null,
    requestManual: false,
    failures: 0,
    lastExecutedId: null,
    updatedAt: null,
  };
}

function respondText(session, lang, text, patch = {}) {
  return {
    ...session,
    summary: null,
    reminder: null,
    ...patch,
    status: patch.status || 'RESPONDING',
    lastResponse: { id: createId('resp'), text, lang },
    updatedAt: new Date().toISOString(),
  };
}

function respond(session, lang, key, params = {}, patch = {}) {
  return respondText(session, lang, t(lang, key, params), patch);
}

function createPending({
  kind,
  intent,
  customerId = null,
  customerName = '',
  amountPaise = null,
  now = new Date(),
  source = 'voice',
  extra = {},
}) {
  const requiredConfirmations =
    amountPaise && amountPaise > LARGE_AMOUNT_PAISE ? 2 : 1;
  return {
    id: createId('cmd'),
    kind,
    intent,
    customerId,
    customerName,
    amountPaise,
    confirmationCount: 0,
    requiredConfirmations,
    attempts: 0,
    source,
    createdAt: now.toISOString(),
    ...extra,
  };
}

function promptForPending(pending, lang) {
  const amount = formatRupees(pending.amountPaise);
  if (pending.kind === 'TRANSACTION') {
    return pending.intent === 'ADD_CREDIT'
      ? t(lang, 'creditConfirm', { name: pending.customerName, amount })
      : t(lang, 'paymentConfirm', { name: pending.customerName, amount });
  }
  if (pending.kind === 'UNDO') {
    return t(lang, 'undoConfirm', {
      name: pending.customerName,
      amount,
    });
  }
  if (pending.kind === 'REMINDER') {
    return t(lang, 'reminderConfirm', { name: pending.customerName });
  }
  if (pending.kind === 'ADD_CUSTOMER') {
    return t(lang, 'addCustomerConfirm', { name: pending.customerName });
  }
  return '';
}

function awaitPending(session, ledger, pending, lang, now) {
  return {
    ledger,
    session: {
      ...session,
      status: 'AWAITING_CONFIRMATION',
      pending,
      clarification: null,
      summary: null,
      reminder: null,
      requestManual: false,
      highlightCustomerId: pending.customerId || session.highlightCustomerId,
      lastResponse: {
        id: createId('resp'),
        text: promptForPending(pending, lang),
        lang,
      },
      updatedAt: now.toISOString(),
    },
  };
}

function enterClarification(session, ledger, clarification, lang, key, params = {}, now) {
  return {
    ledger,
    session: {
      ...session,
      status: 'AWAITING_CLARIFICATION',
      pending: null,
      clarification,
      summary: null,
      reminder: null,
      requestManual: false,
      lastResponse: {
        id: createId('resp'),
        text: t(lang, key, params),
        lang,
      },
      updatedAt: now.toISOString(),
    },
  };
}

function buildReminderMessage(name, balancePaise, lang) {
  const amount = formatRupees(balancePaise);
  if (lang === 'en') {
    return `Namaste ${name} ji, your pending balance is ₹${amount}. Please pay when convenient. Thank you.`;
  }
  if (lang === 'mr') {
    return `नमस्कार ${name} जी, आपले ₹${amount} बाकी आहे. कृपया वेळ मिळेल तेव्हा जमा करा. धन्यवाद.`;
  }
  return `Namaste ${name} ji, aapka ₹${amount} baaki hai. Kripya samay milne par jama kar dijiye. Dhanyavaad.`;
}

function reminderRecord(customer, balancePaise, lang, autoOpen = false) {
  const message = buildReminderMessage(customer.name, balancePaise, lang);
  const waNumber = toWhatsAppNumber(customer.phone);
  return {
    id: createId('reminder'),
    customerId: customer.id,
    customerName: customer.name,
    amountPaise: balancePaise,
    phone: customer.phone || '',
    message,
    url: waNumber
      ? `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`
      : null,
    autoOpen: Boolean(autoOpen && waNumber),
  };
}

function balanceResponse(session, ledger, customer, lang) {
  const balance = getCustomerBalance(ledger, customer.id);
  const text =
    balance > 0
      ? t(lang, 'balance', {
          name: customer.name,
          amount: formatRupees(balance),
        })
      : t(lang, 'balanceZero', { name: customer.name });
  return {
    ledger,
    session: respondText(
      { ...session, failures: 0, highlightCustomerId: customer.id },
      lang,
      text
    ),
  };
}

function reminderResponse(session, ledger, customer, lang, now = new Date()) {
  const balance = getCustomerBalance(ledger, customer.id);
  if (balance <= 0) {
    return {
      ledger,
      session: respond(
        { ...session, failures: 0, highlightCustomerId: customer.id },
        lang,
        'noDues',
        { name: customer.name }
      ),
    };
  }

  if (!customer.phone) {
    const reminder = reminderRecord(customer, balance, lang, false);
    return {
      ledger,
      session: respond(
        { ...session, failures: 0, highlightCustomerId: customer.id },
        lang,
        'reminderNoPhone',
        { name: customer.name },
        { reminder }
      ),
    };
  }

  const pending = createPending({
    kind: 'REMINDER',
    intent: 'SEND_REMINDER',
    customerId: customer.id,
    customerName: customer.name,
    now,
  });
  return awaitPending(session, ledger, pending, lang, now);
}

function continueFinancialIntent({
  session,
  ledger,
  intent,
  customer,
  amountPaise,
  now,
  lang,
  source,
}) {
  if (!amountPaise) {
    return enterClarification(
      { ...session, highlightCustomerId: customer.id },
      ledger,
      {
        kind: 'AMOUNT',
        intent,
        customerId: customer.id,
        customerName: customer.name,
        amountPaise: null,
        attempts: 0,
        source,
      },
      lang,
      'askAmount',
      {},
      now
    );
  }

  const pending = createPending({
    kind: 'TRANSACTION',
    intent,
    customerId: customer.id,
    customerName: customer.name,
    amountPaise,
    now,
    source,
  });
  return awaitPending(session, ledger, pending, lang, now);
}

function handleUnknownCustomer({
  session,
  ledger,
  intent,
  suggestedName,
  amountPaise,
  now,
  lang,
  source,
}) {
  if (!suggestedName) {
    return enterClarification(
      session,
      ledger,
      {
        kind: 'CUSTOMER_NAME',
        intent,
        customerId: null,
        customerName: '',
        amountPaise,
        attempts: 0,
        source,
      },
      lang,
      'askCustomerName',
      {},
      now
    );
  }

  const pending = createPending({
    kind: 'ADD_CUSTOMER',
    intent,
    customerName: suggestedName,
    amountPaise,
    now,
    source,
  });
  return awaitPending(session, ledger, pending, lang, now);
}

function handleParsed({ session, ledger, parsed, now, lang, source }) {
  const intent = parsed.intent;

  if (intent === 'UNKNOWN') {
    const failures = (session.failures || 0) + 1;
    return {
      ledger,
      session: respond(
        { ...session, failures, pending: null, clarification: null },
        lang,
        'unknown',
        {},
        { status: 'ERROR', requestManual: failures >= 2 }
      ),
    };
  }

  if (intent === 'DAILY_SUMMARY') {
    const summary = getDailySummary(ledger, now);
    const text =
      summary.count === 0
        ? t(lang, 'summaryEmpty', {
            total: formatRupees(summary.totalOutstandingPaise),
          })
        : t(lang, 'summary', {
            credit: formatRupees(summary.creditPaise),
            payment: formatRupees(summary.paymentPaise),
            count: summary.count,
            total: formatRupees(summary.totalOutstandingPaise),
          });
    return {
      ledger,
      session: respondText(
        {
          ...session,
          failures: 0,
          pending: null,
          clarification: null,
          highlightCustomerId: null,
        },
        lang,
        text,
        { summary: { ...summary, text } }
      ),
    };
  }

  if (intent === 'CHECK_BALANCE' || intent === 'SEND_REMINDER') {
    if (parsed.customerAmbiguous) {
      return enterClarification(
        session,
        ledger,
        {
          kind: 'CUSTOMER',
          intent,
          customerId: null,
          customerName: '',
          amountPaise: null,
          candidates: parsed.customerCandidates,
          attempts: 0,
          source,
        },
        lang,
        'ambiguousCustomer',
        { names: parsed.customerCandidates.map((item) => item.name).join(', ') },
        now
      );
    }

    if (!parsed.customerId) {
      if (parsed.suggestedName) {
        return {
          ledger,
          session: respond(
            { ...session, failures: 0, pending: null },
            lang,
            'unknownCustomer',
            { name: parsed.suggestedName },
            { status: 'ERROR' }
          ),
        };
      }
      return enterClarification(
        session,
        ledger,
        {
          kind: 'CUSTOMER',
          intent,
          customerId: null,
          customerName: '',
          amountPaise: null,
          candidates: [],
          attempts: 0,
          source,
        },
        lang,
        'askCustomer',
        {},
        now
      );
    }

    const customer = findCustomer(ledger, parsed.customerId);
    return intent === 'CHECK_BALANCE'
      ? balanceResponse(session, ledger, customer, lang)
      : reminderResponse(session, ledger, customer, lang, now);
  }

  if (intent === 'UNDO') {
    const transaction = getLastActiveTransaction(ledger);
    if (!transaction) {
      return {
        ledger,
        session: respond(
          { ...session, pending: null, clarification: null },
          lang,
          'undoNone',
          {},
          { status: 'ERROR' }
        ),
      };
    }
    const customer = findCustomer(ledger, transaction.customerId);
    const pending = createPending({
      kind: 'UNDO',
      intent: 'UNDO',
      customerId: transaction.customerId,
      customerName: customer?.name || '',
      amountPaise: transaction.amountPaise,
      now,
      source,
      extra: { transactionId: transaction.id, transactionType: transaction.type },
    });
    return awaitPending(session, ledger, pending, lang, now);
  }

  if (intent === 'ADD_CREDIT' || intent === 'RECORD_PAYMENT') {
    if (parsed.customerAmbiguous) {
      return enterClarification(
        session,
        ledger,
        {
          kind: 'CUSTOMER',
          intent,
          customerId: null,
          customerName: '',
          amountPaise: parsed.amountPaise,
          candidates: parsed.customerCandidates,
          attempts: 0,
          source,
        },
        lang,
        'ambiguousCustomer',
        { names: parsed.customerCandidates.map((item) => item.name).join(', ') },
        now
      );
    }

    if (!parsed.customerId) {
      return handleUnknownCustomer({
        session,
        ledger,
        intent,
        suggestedName: parsed.suggestedName,
        amountPaise: parsed.amountPaise,
        now,
        lang,
        source,
      });
    }

    const customer = findCustomer(ledger, parsed.customerId);

    if (!parsed.amountPaise) {
      const key = parsed.amountAmbiguous
        ? 'ambiguousAmount'
        : parsed.amountInvalid
          ? 'invalidAmount'
          : 'askAmount';
      return enterClarification(
        { ...session, highlightCustomerId: customer.id },
        ledger,
        {
          kind: 'AMOUNT',
          intent,
          customerId: customer.id,
          customerName: customer.name,
          amountPaise: null,
          attempts: 0,
          source,
        },
        lang,
        key,
        {},
        now
      );
    }

    return continueFinancialIntent({
      session,
      ledger,
      intent,
      customer,
      amountPaise: parsed.amountPaise,
      now,
      lang,
      source,
    });
  }

  return {
    ledger,
    session: respond(
      { ...session, pending: null, clarification: null },
      lang,
      'unknown',
      {},
      { status: 'ERROR' }
    ),
  };
}

function handleConfirmationInput({ session, ledger, text, now, lang }) {
  const decision = classifyConfirmation(text);

  if (decision === 'CANCEL') {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null, requestManual: false },
        lang,
        'cancelled'
      ),
    };
  }

  if (decision === 'CONFIRM') {
    return confirmPending({ session, ledger, now, lang });
  }

  const attempts = (session.pending?.attempts || 0) + 1;
  if (attempts >= MAX_CLARIFICATION_ATTEMPTS) {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null },
        lang,
        'clarificationFailed',
        {},
        { status: 'ERROR', requestManual: true }
      ),
    };
  }

  return {
    ledger,
    session: {
      ...session,
      pending: { ...session.pending, attempts },
      lastResponse: {
        id: createId('resp'),
        text: t(lang, 'confirmRetry'),
        lang,
      },
      updatedAt: now.toISOString(),
    },
  };
}

export function confirmPending({ session, ledger, now = new Date(), lang = 'hi' }) {
  if (!session.pending) return { session, ledger };

  const pending = session.pending;
  const confirmationCount = (pending.confirmationCount || 0) + 1;

  if (confirmationCount < pending.requiredConfirmations) {
    return {
      ledger,
      session: {
        ...session,
        status: 'AWAITING_SECOND_CONFIRMATION',
        pending: { ...pending, confirmationCount },
        summary: null,
        reminder: null,
        lastResponse: {
          id: createId('resp'),
          text: t(lang, 'largeConfirm'),
          lang,
        },
        updatedAt: now.toISOString(),
      },
    };
  }

  return executePending({
    session,
    ledger,
    pending: { ...pending, confirmationCount },
    now,
    lang,
  });
}

export function cancelPending({ session, ledger, lang = 'hi' }) {
  if (!session.pending) return { session, ledger };
  return {
    ledger,
    session: respond(
      { ...session, pending: null, clarification: null, requestManual: false },
      lang,
      'cancelled'
    ),
  };
}

function executePending({ session, ledger, pending, now, lang }) {
  if (session.lastExecutedId === pending.id) {
    return { session, ledger };
  }

  try {
    if (pending.kind === 'TRANSACTION') {
      if (!pending.customerId || !pending.amountPaise) {
        throw new LedgerError('INVALID_COMMAND', 'Incomplete transaction.');
      }
      const transactionId = createId('txn');
      const nextLedger =
        pending.intent === 'ADD_CREDIT'
          ? addCredit(
              ledger,
              pending.customerId,
              pending.amountPaise,
              transactionId,
              { timestamp: now, source: pending.source || 'voice' }
            )
          : recordPayment(
              ledger,
              pending.customerId,
              pending.amountPaise,
              transactionId,
              { timestamp: now, source: pending.source || 'voice' }
            );

      const balance = getCustomerBalance(nextLedger, pending.customerId);
      return {
        ledger: nextLedger,
        session: respond(
          {
            ...session,
            pending: null,
            clarification: null,
            requestManual: false,
            highlightCustomerId: pending.customerId,
            lastExecutedId: pending.id,
          },
          lang,
          'saved',
          {
            name: pending.customerName,
            amount: formatRupees(balance),
          }
        ),
      };
    }

    if (pending.kind === 'UNDO') {
      const result = undoLastTransaction(ledger, now);
      const customer = findCustomer(result.state, result.transaction.customerId);
      return {
        ledger: result.state,
        session: respond(
          {
            ...session,
            pending: null,
            clarification: null,
            requestManual: false,
            highlightCustomerId: result.transaction.customerId,
            lastExecutedId: pending.id,
          },
          lang,
          'undoDone',
          {
            name: customer?.name || pending.customerName,
            amount: formatRupees(result.balancePaise),
          }
        ),
      };
    }

    if (pending.kind === 'ADD_CUSTOMER') {
      const nextLedger = addCustomer(ledger, {
        name: pending.customerName,
        aliases: [normalizeText(pending.customerName)],
        phone: '',
        openingBalancePaise: 0,
      });
      const customer = nextLedger.customers[nextLedger.customers.length - 1];

      if (
        pending.amountPaise &&
        (pending.intent === 'ADD_CREDIT' || pending.intent === 'RECORD_PAYMENT')
      ) {
        const transactionPending = createPending({
          kind: 'TRANSACTION',
          intent: pending.intent,
          customerId: customer.id,
          customerName: customer.name,
          amountPaise: pending.amountPaise,
          now,
          source: pending.source,
        });
        return awaitPending(
          { ...session, pending: null, lastExecutedId: pending.id },
          nextLedger,
          transactionPending,
          lang,
          now
        );
      }

      if (pending.intent === 'ADD_CREDIT' || pending.intent === 'RECORD_PAYMENT') {
        return {
          ledger: nextLedger,
          session: {
            ...session,
            status: 'AWAITING_CLARIFICATION',
            pending: null,
            lastExecutedId: pending.id,
            highlightCustomerId: customer.id,
            clarification: {
              kind: 'AMOUNT',
              intent: pending.intent,
              customerId: customer.id,
              customerName: customer.name,
              amountPaise: null,
              attempts: 0,
              source: pending.source,
            },
            lastResponse: {
              id: createId('resp'),
              text: t(lang, 'askAmount'),
              lang,
            },
            updatedAt: now.toISOString(),
          },
        };
      }

      return {
        ledger: nextLedger,
        session: respond(
          {
            ...session,
            pending: null,
            lastExecutedId: pending.id,
            highlightCustomerId: customer.id,
          },
          lang,
          'addCustomerDone',
          { name: customer.name }
        ),
      };
    }

    if (pending.kind === 'REMINDER') {
      const customer = findCustomer(ledger, pending.customerId);
      if (!customer) {
        throw new LedgerError('UNKNOWN_CUSTOMER', 'Customer not found.');
      }
      const balance = getCustomerBalance(ledger, customer.id);
      const reminder = reminderRecord(customer, balance, lang, true);
      return {
        ledger,
        session: respond(
          {
            ...session,
            pending: null,
            lastExecutedId: pending.id,
            highlightCustomerId: customer.id,
          },
          lang,
          'reminderReady',
          { name: customer.name },
          { reminder }
        ),
      };
    }

    throw new LedgerError('INVALID_COMMAND', 'Unknown pending operation.');
  } catch (error) {
    return handleLedgerError({ session, ledger, error, lang });
  }
}

function handleLedgerError({ session, ledger, error, lang }) {
  const cleared = {
    ...session,
    pending: null,
    clarification: null,
    requestManual: false,
  };

  if (error instanceof LedgerError) {
    if (error.code === 'PAYMENT_EXCEEDS_BALANCE') {
      const customer = findCustomer(ledger, session.pending?.customerId);
      return {
        ledger,
        session: respond(
          cleared,
          lang,
          'paymentExceeds',
          {
            name: customer?.name || session.pending?.customerName || 'Customer',
            amount: formatRupees(error.details?.balancePaise || 0),
          },
          { status: 'ERROR' }
        ),
      };
    }
    if (error.code === 'DUPLICATE_CUSTOMER') {
      return {
        ledger,
        session: respond(
          cleared,
          lang,
          'addCustomerDuplicate',
          { name: session.pending?.customerName || '' },
          { status: 'ERROR' }
        ),
      };
    }
    if (error.code === 'NO_ACTIVE_TRANSACTION') {
      return {
        ledger,
        session: respond(cleared, lang, 'undoNone', {}, { status: 'ERROR' }),
      };
    }
    if (error.code === 'INVALID_AMOUNT') {
      return {
        ledger,
        session: respond(cleared, lang, 'invalidAmount', {}, { status: 'ERROR' }),
      };
    }
    if (error.code === 'UNKNOWN_CUSTOMER') {
      return {
        ledger,
        session: respond(
          cleared,
          lang,
          'unknownCustomer',
          { name: session.pending?.customerName || '' },
          { status: 'ERROR' }
        ),
      };
    }
  }

  return {
    ledger,
    session: respond(
      cleared,
      lang,
      'addCustomerFailed',
      {},
      { status: 'ERROR', requestManual: true }
    ),
  };
}

function failedClarification({
  session,
  ledger,
  key,
  params,
  lang,
  now,
  status = 'AWAITING_CLARIFICATION',
}) {
  const clarification = session.clarification;
  const attempts = (clarification?.attempts || 0) + 1;

  if (attempts >= MAX_CLARIFICATION_ATTEMPTS) {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null },
        lang,
        'clarificationFailed',
        {},
        { status: 'ERROR', requestManual: true }
      ),
    };
  }

  return {
    ledger,
    session: respond(
      { ...session, clarification: { ...clarification, attempts } },
      lang,
      key,
      params,
      { status }
    ),
  };
}

function handleClarificationInput({ session, ledger, text, now, lang }) {
  const clarification = session.clarification;
  const normalized = normalizeText(text);

  if (!normalized) {
    return failedClarification({
      session,
      ledger,
      key: 'empty',
      params: {},
      lang,
      now,
    });
  }

  if (classifyConfirmation(normalized) === 'CANCEL') {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null, requestManual: false },
        lang,
        'cancelled'
      ),
    };
  }

  if (clarification.kind === 'AMOUNT') {
    const amount = extractAmount(normalized);
    if (!amount.amountPaise || amount.ambiguous || amount.invalid || amount.unsupported) {
      const key = amount.ambiguous
        ? 'ambiguousAmount'
        : amount.invalid || amount.unsupported
          ? 'invalidAmount'
          : 'askAmountRetry';
      return failedClarification({
        session,
        ledger,
        key,
        params: {},
        lang,
        now,
      });
    }

    const customer = findCustomer(ledger, clarification.customerId);
    if (!customer) {
      return {
        ledger,
        session: respond(
          { ...session, pending: null, clarification: null },
          lang,
          'unknownCustomer',
          { name: clarification.customerName },
          { status: 'ERROR' }
        ),
      };
    }

    return continueFinancialIntent({
      session,
      ledger,
      intent: clarification.intent,
      customer,
      amountPaise: amount.amountPaise,
      now,
      lang,
      source: clarification.source,
    });
  }

  if (clarification.kind === 'CUSTOMER') {
    const candidates = (clarification.candidates || [])
      .map((item) => findCustomer(ledger, item.id))
      .filter(Boolean);
    const match = matchCustomer(
      normalized,
      candidates.length ? candidates : ledger.customers
    );

    if (match.ambiguous) {
      return failedClarification({
        session,
        ledger,
        key: 'ambiguousCustomer',
        params: { names: match.candidates.map((item) => item.name).join(', ') },
        lang,
        now,
      });
    }

    if (!match.customer) {
      return failedClarification({
        session,
        ledger,
        key: 'askCustomer',
        params: {},
        lang,
        now,
      });
    }

    const customer = match.customer;
    if (clarification.intent === 'CHECK_BALANCE') {
      return balanceResponse(session, ledger, customer, lang);
    }
    if (clarification.intent === 'SEND_REMINDER') {
      return reminderResponse(session, ledger, customer, lang, now);
    }

    return continueFinancialIntent({
      session,
      ledger,
      intent: clarification.intent,
      customer,
      amountPaise: clarification.amountPaise,
      now,
      lang,
      source: clarification.source,
    });
  }

  if (clarification.kind === 'CUSTOMER_NAME') {
    const existing = matchCustomer(normalized, ledger.customers);
    if (existing.customer) {
      return continueFinancialIntent({
        session,
        ledger,
        intent: clarification.intent,
        customer: existing.customer,
        amountPaise: clarification.amountPaise,
        now,
        lang,
        source: clarification.source,
      });
    }

    const name = extractCustomerName(normalized);
    if (!name) {
      return failedClarification({
        session,
        ledger,
        key: 'askCustomerName',
        params: {},
        lang,
        now,
      });
    }

    const pending = createPending({
      kind: 'ADD_CUSTOMER',
      intent: clarification.intent,
      customerName: name,
      amountPaise: clarification.amountPaise,
      now,
      source: clarification.source,
    });
    return awaitPending(session, ledger, pending, lang, now);
  }

  return {
    ledger,
    session: respond(
      { ...session, pending: null, clarification: null },
      lang,
      'unknown',
      {},
      { status: 'ERROR' }
    ),
  };
}

export function handleTranscript({
  session = createSession(),
  ledger,
  text,
  now = new Date(),
  lang = 'hi',
  source = 'typed',
}) {
  const base = {
    ...session,
    lastTranscript: normalizeText(text),
    updatedAt: now.toISOString(),
  };

  if (
    base.pending &&
    (base.status === 'AWAITING_CONFIRMATION' ||
      base.status === 'AWAITING_SECOND_CONFIRMATION')
  ) {
    return handleConfirmationInput({ session: base, ledger, text, now, lang });
  }

  if (base.status === 'AWAITING_CLARIFICATION' && base.clarification) {
    return handleClarificationInput({ session: base, ledger, text, now, lang });
  }

  if (!normalizeText(text)) {
    const failures = (session.failures || 0) + 1;
    return {
      ledger,
      session: respond(
        { ...session, failures, pending: null, clarification: null },
        lang,
        'empty',
        {},
        { status: 'ERROR', requestManual: failures >= 2 }
      ),
    };
  }

  const parsed = parseCommand(text, ledger.customers);
  return handleParsed({
    session: base,
    ledger,
    parsed,
    now,
    lang,
    source,
  });
}

export function handleTimeout({
  session,
  ledger,
  now = new Date(),
  lang = 'hi',
}) {
  if (!session.pending) return { session, ledger };
  return {
    ledger,
    session: respond(
      { ...session, pending: null, clarification: null },
      lang,
      'timeout',
      {},
      { status: 'ERROR' }
    ),
  };
}

export function handleManualEntry({
  session = createSession(),
  ledger,
  customerId,
  customerName,
  type,
  amountRupees,
  now = new Date(),
  lang = 'hi',
  source = 'manual',
}) {
  const intent = type === 'PAYMENT' ? 'RECORD_PAYMENT' : 'ADD_CREDIT';
  const numeric = Number(String(amountRupees ?? '').replace(/,/g, ''));
  const amountPaise =
    Number.isFinite(numeric) && numeric > 0
      ? Math.round(numeric * 100)
      : null;

  if (!amountPaise || !Number.isSafeInteger(amountPaise)) {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null },
        lang,
        'invalidAmount',
        {},
        { status: 'ERROR' }
      ),
    };
  }

  if (customerId) {
    const customer = findCustomer(ledger, customerId);
    if (!customer) {
      return {
        ledger,
        session: respond(
          { ...session, pending: null, clarification: null },
          lang,
          'unknownCustomer',
          { name: customerName || '' },
          { status: 'ERROR' }
        ),
      };
    }
    return continueFinancialIntent({
      session,
      ledger,
      intent,
      customer,
      amountPaise,
      now,
      lang,
      source,
    });
  }

  const name = String(customerName || '').trim();
  if (name.length < 2) {
    return {
      ledger,
      session: respond(
        { ...session, pending: null, clarification: null },
        lang,
        'askCustomerName',
        {},
        { status: 'ERROR' }
      ),
    };
  }

  const pending = createPending({
    kind: 'ADD_CUSTOMER',
    intent,
    customerName: name,
    amountPaise,
    now,
    source,
  });
  return awaitPending(session, ledger, pending, lang, now);
}

export function handleReminderPhone({
  session,
  ledger,
  phone,
  now = new Date(),
  lang = 'hi',
}) {
  if (!session.reminder) return { session, ledger };

  try {
    const nextLedger = setCustomerPhone(
      ledger,
      session.reminder.customerId,
      phone
    );
    const customer = findCustomer(nextLedger, session.reminder.customerId);
    const reminder = reminderRecord(
      customer,
      session.reminder.amountPaise,
      lang,
      false
    );
    return {
      ledger: nextLedger,
      session: respond(
        { ...session, highlightCustomerId: customer.id },
        lang,
        'reminderReady',
        { name: customer.name },
        { reminder }
      ),
    };
  } catch {
    return {
      ledger,
      session: respond(
        { ...session, lastResponse: session.lastResponse },
        lang,
        'phoneInvalid',
        {},
        { status: 'ERROR' }
      ),
    };
  }
}
