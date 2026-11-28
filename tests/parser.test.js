import { describe, expect, it } from 'vitest';
import {
  classifyConfirmation,
  extractCustomerName,
  matchCustomer,
  parseCommand,
} from '../client/src/services/parser.js';
import {
  extractAmount,
  normalizeText,
  parseWordRun,
  rupeesToPaise,
  tokenize,
} from '../client/src/services/numberParser.js';
import { createSeedState } from '../client/src/data/seed.js';

const NOW = new Date('2026-11-29T10:00:00+05:30');
const CUSTOMERS = createSeedState(NOW).customers;

function parse(text, customers = CUSTOMERS) {
  return parseCommand(text, customers);
}

describe('number parsing', () => {
  it('parses digits, separators and Devanagari digits', () => {
    expect(extractAmount('450').amountPaise).toBe(45000);
    expect(extractAmount('1,200').amountPaise).toBe(120000);
    expect(extractAmount('४५०').amountPaise).toBe(45000);
    expect(extractAmount('₹2,500').amountPaise).toBe(250000);
  });

  it('parses Hindi and English number words', () => {
    expect(extractAmount('paanch sau').amountPaise).toBe(50000);
    expect(extractAmount('do sau').amountPaise).toBe(20000);
    expect(extractAmount('ek hazaar paanch sau').amountPaise).toBe(150000);
    expect(extractAmount('fifty').amountPaise).toBe(5000);
    expect(extractAmount('two hundred').amountPaise).toBe(20000);
    expect(extractAmount('पाँच सौ').amountPaise).toBe(50000);
    expect(extractAmount('दो सौ').amountPaise).toBe(20000);
  });

  it('parses Indian fractional amounts', () => {
    expect(extractAmount('saadhe teen sau').amountPaise).toBe(35000);
    expect(extractAmount('dedh sau').amountPaise).toBe(15000);
    expect(extractAmount('dhai sau').amountPaise).toBe(25000);
  });

  it('flags competing and invalid amounts instead of guessing', () => {
    const competing = extractAmount('450 aur 200');
    expect(competing.ambiguous).toBe(true);
    expect(competing.amountPaise).toBeNull();

    const negative = extractAmount('-500');
    expect(negative.invalid).toBe(true);
    expect(negative.amountPaise).toBeNull();

    const zero = extractAmount('0 rupaye');
    expect(zero.amountPaise).toBeNull();
  });

  it('parses word runs additively', () => {
    expect(parseWordRun(tokenize('do sau'), 0).value).toBe(200);
    expect(parseWordRun(tokenize('ek hazaar paanch sau'), 0).value).toBe(1500);
  });

  it('normalizes punctuation, case and rupees', () => {
    expect(normalizeText('  Ramesh   NE 450, Rupaye! ')).toBe('ramesh ne 450 rupaye');
    expect(rupeesToPaise('1,200')).toBe(120000);
    expect(rupeesToPaise('-5')).toBeNull();
  });
});

describe('intent parsing', () => {
  it('extracts a credit command', () => {
    const result = parse('Ramesh ne 450 ka udhaar liya.');
    expect(result.intent).toBe('ADD_CREDIT');
    expect(result.customerId).toBe('customer_001');
    expect(result.customerName).toBe('Ramesh');
    expect(result.amountPaise).toBe(45000);
    expect(result.missingFields).toEqual([]);
    expect(result.ambiguous).toBe(false);
  });

  it('extracts a repayment command', () => {
    const result = parse('Sunita ne 200 diye.');
    expect(result.intent).toBe('RECORD_PAYMENT');
    expect(result.customerId).toBe('customer_002');
    expect(result.amountPaise).toBe(20000);
    expect(result.missingFields).toEqual([]);
  });

  it('extracts a balance query', () => {
    const result = parse('Ramesh ka kitna baaki hai?');
    expect(result.intent).toBe('CHECK_BALANCE');
    expect(result.customerId).toBe('customer_001');
    expect(result.missingFields).toEqual([]);
  });

  it('handles mixed Hindi and English', () => {
    expect(parse('Ramesh add credit 300').intent).toBe('ADD_CREDIT');
    expect(parse('Ramesh add credit 300').amountPaise).toBe(30000);
    expect(parse('Sunita paid 200').intent).toBe('RECORD_PAYMENT');
    expect(parse('Sunita paid 200').amountPaise).toBe(20000);
    expect(parse('Ramesh ka balance batao.').intent).toBe('CHECK_BALANCE');
  });

  it('handles Hindi and Marathi commands', () => {
    const hindi = parse('रमेश ने 450 रुपये का उधार लिया।');
    expect(hindi.intent).toBe('ADD_CREDIT');
    expect(hindi.customerId).toBe('customer_001');
    expect(hindi.amountPaise).toBe(45000);

    const marathiCredit = parse('रमेशच्या नावावर 500 रुपये उधार लिहा.');
    expect(marathiCredit.intent).toBe('ADD_CREDIT');
    expect(marathiCredit.customerId).toBe('customer_001');
    expect(marathiCredit.amountPaise).toBe(50000);

    const marathiPayment = parse('सुनीताने 200 रुपये दिले.');
    expect(marathiPayment.intent).toBe('RECORD_PAYMENT');
    expect(marathiPayment.customerId).toBe('customer_002');
    expect(marathiPayment.amountPaise).toBe(20000);
  });

  it('parses daily summary, reminder and undo intents', () => {
    expect(parse('Aaj ka hisaab.').intent).toBe('DAILY_SUMMARY');
    expect(parse('Ramesh ko yaad dilao.').intent).toBe('SEND_REMINDER');
    expect(parse('Wapas karo.').intent).toBe('UNDO');
  });

  it('reports unknown customers without inventing an id', () => {
    const result = parse('Mohan ne 300 udhaar liya');
    expect(result.customerId).toBeNull();
    expect(result.suggestedName).toBe('Mohan');
    expect(result.missingFields).toContain('customer');
  });

  it('reports ambiguous customers', () => {
    const customers = [
      {
        id: 'c1',
        name: 'Ramesh',
        aliases: ['ramesh', 'ramu'],
        openingBalancePaise: 0,
      },
      {
        id: 'c2',
        name: 'Ramu',
        aliases: ['ramu'],
        openingBalancePaise: 0,
      },
    ];
    const result = parse('Ramu ne 100 diye', customers);
    expect(result.customerId).toBeNull();
    expect(result.customerAmbiguous).toBe(true);
    expect(result.customerCandidates.map((item) => item.id).sort()).toEqual([
      'c1',
      'c2',
    ]);
  });

  it('does not fuzzy-match a different consonant name', () => {
    const result = matchCustomer('Rakesh ne 300 udhaar liya', CUSTOMERS);
    expect(result.customer).toBeNull();
    expect(result.ambiguous).toBe(false);
    expect(extractCustomerName('Rakesh ne 300 udhaar liya')).toBe('Rakesh');
  });

  it('reports a missing amount', () => {
    const result = parse('Ramesh ne udhaar liya');
    expect(result.intent).toBe('ADD_CREDIT');
    expect(result.customerId).toBe('customer_001');
    expect(result.amountPaise).toBeNull();
    expect(result.missingFields).toContain('amount');
  });

  it('flags multiple competing amounts', () => {
    const result = parse('Ramesh ne 450 aur 200 ka udhaar liya');
    expect(result.amountAmbiguous).toBe(true);
    expect(result.amountPaise).toBeNull();
    expect(result.missingFields).toContain('amount');
  });

  it('returns UNKNOWN for unsupported commands', () => {
    const result = parse('Kya haal hai');
    expect(result.intent).toBe('UNKNOWN');
    expect(result.missingFields).toEqual([]);
  });
});

describe('confirmation classification', () => {
  it('accepts positive confirmations', () => {
    for (const phrase of ['Haan', 'Haan ji', 'Sahi hai', 'Yes', 'Confirm', 'हाँ', 'सही है', 'हो', 'बरोबर']) {
      expect(classifyConfirmation(phrase)).toBe('CONFIRM');
    }
  });

  it('rejects negative confirmations', () => {
    for (const phrase of ['Nahi', 'Galat hai', 'Cancel', 'No', 'नहीं', 'नको', 'nahi haan', 'haan nahi']) {
      expect(classifyConfirmation(phrase)).toBe('CANCEL');
    }
  });

  it('treats unrelated speech as neutral', () => {
    expect(classifyConfirmation('Ramesh ka balance')).toBe('NEUTRAL');
  });
});
