import { describe, expect, it } from 'vitest';
import {
  cancelPending,
  confirmPending,
  createSession,
  handleManualEntry,
  handleTimeout,
  handleTranscript,
} from '../client/src/services/dialog.js';
import {
  getCustomerBalance,
  setCustomerPhone,
} from '../client/src/services/ledger.js';
import { createSeedState } from '../client/src/data/seed.js';

const NOW = new Date('2026-11-29T10:00:00+05:30');

function seeded() {
  return createSeedState(NOW);
}

function say(session, ledger, text, now = NOW) {
  return handleTranscript({
    session,
    ledger,
    text,
    now,
    lang: 'hi',
    source: 'typed',
  });
}

function confirm(session, ledger, now = NOW) {
  return confirmPending({ session, ledger, now, lang: 'hi' });
}

describe('add credit flow', () => {
  it('does not mutate the ledger before confirmation', () => {
    const ledger = seeded();
    const result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');

    expect(result.ledger).toBe(ledger);
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.kind).toBe('TRANSACTION');
    expect(result.session.pending.amountPaise).toBe(45000);
    expect(result.session.pending.requiredConfirmations).toBe(1);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(120000);
    expect(result.session.lastResponse.text).toContain('450');
  });

  it('saves after confirmation and reports the new balance', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    result = confirm(result.session, result.ledger);

    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(165000);
    expect(result.ledger.transactions).toHaveLength(1);
    expect(result.ledger.transactions[0].type).toBe('CREDIT');
    expect(result.session.pending).toBeNull();
    expect(result.session.status).toBe('RESPONDING');
    expect(result.session.lastResponse.text).toContain('1,650');
  });

  it('accepts voice confirmation through the same pipeline', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    result = say(result.session, result.ledger, 'Haan ji');

    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(165000);
    expect(result.session.pending).toBeNull();
  });

  it('never executes a pending transaction twice', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    const first = confirm(result.session, result.ledger);
    const second = confirm(first.session, first.ledger);

    expect(first.ledger.transactions).toHaveLength(1);
    expect(second.ledger).toBe(first.ledger);
    expect(second.ledger.transactions).toHaveLength(1);
    expect(getCustomerBalance(second.ledger, 'customer_001')).toBe(165000);
  });
});

describe('confirmation rejection', () => {
  it('leaves balances unchanged when cancelled by button', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    result = cancelPending({ session: result.session, ledger: result.ledger, lang: 'hi' });

    expect(result.ledger).toBe(ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(120000);
    expect(result.session.pending).toBeNull();
    expect(result.session.status).toBe('RESPONDING');
  });

  it('leaves balances unchanged when rejected by voice', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    result = say(result.session, result.ledger, 'Nahi');

    expect(result.ledger).toBe(ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(120000);
    expect(result.session.pending).toBeNull();
  });
});

describe('repayment flow', () => {
  it('records a repayment after confirmation', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Sunita ne do sau rupaye diye.');
    expect(result.session.pending.amountPaise).toBe(20000);
    result = confirm(result.session, result.ledger);

    expect(getCustomerBalance(result.ledger, 'customer_002')).toBe(10000);
    expect(result.session.lastResponse.text).toContain('100');
  });

  it('rejects a repayment above the outstanding balance', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Sunita ne 500 diye.');
    result = confirm(result.session, result.ledger);

    expect(result.ledger).toBe(ledger);
    expect(result.session.pending).toBeNull();
    expect(result.session.status).toBe('ERROR');
    expect(result.session.lastResponse.text).toContain('300');
    expect(getCustomerBalance(result.ledger, 'customer_002')).toBe(30000);
  });
});

describe('balance and daily summary', () => {
  it('answers a balance query without confirmation', () => {
    let result = say(createSession(), seeded(), 'Ramesh ne 450 ka udhaar liya.');
    result = confirm(result.session, result.ledger);
    const ledger = result.ledger;

    const balance = say(createSession(), ledger, 'Ramesh ka kitna baaki hai?');
    expect(balance.ledger).toBe(ledger);
    expect(balance.session.status).toBe('RESPONDING');
    expect(balance.session.pending).toBeNull();
    expect(balance.session.lastResponse.text).toContain('1,650');
    expect(balance.session.highlightCustomerId).toBe('customer_001');
  });

  it('builds the daily summary in Asia/Kolkata time', () => {
    let result = say(createSession(), seeded(), 'Ramesh ne 450 ka udhaar liya.');
    result = confirm(result.session, result.ledger);
    result = say(createSession(), result.ledger, 'Sunita ne 200 diye.');
    result = confirm(result.session, result.ledger);

    const summary = say(createSession(), result.ledger, 'Aaj ka hisaab.');
    expect(summary.session.summary.creditPaise).toBe(45000);
    expect(summary.session.summary.paymentPaise).toBe(20000);
    expect(summary.session.summary.count).toBe(2);
    expect(summary.session.summary.totalOutstandingPaise).toBe(175000);
    expect(summary.session.lastResponse.text).toContain('1,750');
  });

  it('reports an unknown balance customer without creating one', () => {
    const ledger = seeded();
    const result = say(createSession(), ledger, 'Mohan ka kitna baaki hai?');
    expect(result.ledger).toBe(ledger);
    expect(result.session.pending).toBeNull();
    expect(result.session.status).toBe('ERROR');
    expect(result.session.lastResponse.text).toContain('Mohan');
  });
});

describe('clarification flows', () => {
  it('asks for a missing amount and then confirms', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne udhaar liya');
    expect(result.session.status).toBe('AWAITING_CLARIFICATION');
    expect(result.session.clarification.kind).toBe('AMOUNT');
    expect(result.ledger).toBe(ledger);

    result = say(result.session, result.ledger, '450');
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.amountPaise).toBe(45000);

    result = confirm(result.session, result.ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(165000);
  });

  it('resolves an ambiguous customer explicitly', () => {
    const base = seeded();
    const ledger = {
      ...base,
      customers: [
        {
          id: 'c1',
          name: 'Ramesh',
          aliases: ['ramesh', 'ramu'],
          phone: '',
          openingBalancePaise: 10000,
          createdAt: NOW.toISOString(),
        },
        {
          id: 'c2',
          name: 'Ramu',
          aliases: ['ramu'],
          phone: '',
          openingBalancePaise: 0,
          createdAt: NOW.toISOString(),
        },
      ],
    };

    let result = say(createSession(), ledger, 'Ramu ne 100 diye');
    expect(result.session.status).toBe('AWAITING_CLARIFICATION');
    expect(result.session.clarification.kind).toBe('CUSTOMER');
    expect(result.session.clarification.candidates).toHaveLength(2);

    result = say(result.session, result.ledger, 'Ramesh');
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.customerId).toBe('c1');
    expect(result.session.pending.amountPaise).toBe(10000);
  });

  it('offers to add an unknown customer before creating it', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Mohan ne 300 udhaar liya');
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.kind).toBe('ADD_CUSTOMER');
    expect(result.session.pending.customerName).toBe('Mohan');
    expect(result.ledger).toBe(ledger);
    expect(result.ledger.customers).toHaveLength(3);

    result = confirm(result.session, result.ledger);
    expect(result.ledger.customers).toHaveLength(4);
    const mohan = result.ledger.customers.find((item) => item.name === 'Mohan');
    expect(mohan).toBeTruthy();
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.kind).toBe('TRANSACTION');
    expect(result.session.pending.customerId).toBe(mohan.id);

    result = confirm(result.session, result.ledger);
    expect(getCustomerBalance(result.ledger, mohan.id)).toBe(30000);
  });

  it('falls back to manual entry after two failed clarifications', () => {
    let result = say(createSession(), seeded(), 'Ramesh ne udhaar liya');
    result = say(result.session, result.ledger, 'kya');
    expect(result.session.clarification.attempts).toBe(1);
    result = say(result.session, result.ledger, 'kya');
    expect(result.session.status).toBe('ERROR');
    expect(result.session.requestManual).toBe(true);
    expect(result.session.clarification).toBeNull();
  });
});

describe('large transactions', () => {
  it('requires two confirmations above ₹5,000', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 6000 ka udhaar liya');
    expect(result.session.pending.requiredConfirmations).toBe(2);

    result = confirm(result.session, result.ledger);
    expect(result.session.status).toBe('AWAITING_SECOND_CONFIRMATION');
    expect(result.ledger).toBe(ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(120000);

    result = confirm(result.session, result.ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(720000);
    expect(result.ledger.transactions).toHaveLength(1);
  });
});

describe('undo flow', () => {
  it('reverses the last transaction after confirmation', () => {
    let result = say(createSession(), seeded(), 'Ramesh ne 450 ka udhaar liya.');
    result = confirm(result.session, result.ledger);
    const afterCredit = result.ledger;

    result = say(createSession(), afterCredit, 'Wapas karo');
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.kind).toBe('UNDO');
    expect(result.ledger).toBe(afterCredit);

    result = confirm(result.session, result.ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(120000);
    expect(result.ledger.transactions[0].status).toBe('REVERSED');
  });

  it('says there is nothing to undo on an empty ledger', () => {
    const result = say(createSession(), seeded(), 'Wapas karo');
    expect(result.session.status).toBe('ERROR');
    expect(result.session.pending).toBeNull();
    expect(result.session.lastResponse.text).toMatch(/koi entry nahi/i);
  });
});

describe('reminders', () => {
  it('prepares a copyable message when no phone exists', () => {
    const ledger = seeded();
    const result = say(createSession(), ledger, 'Ramesh ko yaad dilao');
    expect(result.ledger).toBe(ledger);
    expect(result.session.reminder).toBeTruthy();
    expect(result.session.reminder.message).toContain('1,200');
    expect(result.session.reminder.url).toBeNull();
  });

  it('requires confirmation before opening WhatsApp', () => {
    const ledger = setCustomerPhone(seeded(), 'customer_001', '9876543210');
    let result = say(createSession(), ledger, 'Ramesh ko yaad dilao');
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.session.pending.kind).toBe('REMINDER');
    expect(result.ledger).toBe(ledger);

    result = confirm(result.session, result.ledger);
    expect(result.session.reminder.url).toContain('wa.me/919876543210');
    expect(result.session.reminder.autoOpen).toBe(true);
  });
});

describe('manual entry and timeout', () => {
  it('requires confirmation for manual entries', () => {
    const ledger = seeded();
    let result = handleManualEntry({
      session: createSession(),
      ledger,
      customerId: 'customer_001',
      type: 'CREDIT',
      amountRupees: '450',
      now: NOW,
      lang: 'hi',
    });
    expect(result.session.status).toBe('AWAITING_CONFIRMATION');
    expect(result.ledger).toBe(ledger);

    result = confirm(result.session, result.ledger);
    expect(getCustomerBalance(result.ledger, 'customer_001')).toBe(165000);
  });

  it('asks to add a new customer for manual entry', () => {
    const result = handleManualEntry({
      session: createSession(),
      ledger: seeded(),
      customerName: 'Mohan',
      type: 'PAYMENT',
      amountRupees: '100',
      now: NOW,
      lang: 'hi',
    });
    expect(result.session.pending.kind).toBe('ADD_CUSTOMER');
    expect(result.session.pending.customerName).toBe('Mohan');
  });

  it('cancels stale pending commands', () => {
    const ledger = seeded();
    let result = say(createSession(), ledger, 'Ramesh ne 450 ka udhaar liya.');
    result = handleTimeout({
      session: result.session,
      ledger: result.ledger,
      now: NOW,
      lang: 'hi',
    });
    expect(result.session.pending).toBeNull();
    expect(result.session.status).toBe('ERROR');
    expect(result.ledger).toBe(ledger);
  });
});

describe('unknown commands', () => {
  it('returns an error without touching the ledger', () => {
    const ledger = seeded();
    const result = say(createSession(), ledger, 'Kya haal hai');
    expect(result.ledger).toBe(ledger);
    expect(result.session.status).toBe('ERROR');
    expect(result.session.pending).toBeNull();
    expect(result.session.lastResponse.text).toMatch(/samajh nahi aaya/i);
  });
});
