import {
  extractAmount,
  normalizeText,
  tokenize,
} from './numberParser.js';

export { extractAmount, normalizeText, tokenize };

const INTENT_KEYWORDS = {
  undo: [
    'wapas karo',
    'wapas kar do',
    'wapas kar',
    'undo',
    'reverse',
    'radd karo',
    'radd kar',
    'hata do',
    'hataao',
    'वापस करो',
    'वापस कर',
    'रद्द कर',
    'काढून टाका',
    'परत करा',
  ],
  daily: [
    'aaj ka hisaab',
    'aaj ka hisab',
    'aaj ka summary',
    'today summary',
    'todays summary',
    'daily summary',
    'aaj kitna',
    'aaj ka total',
    'आज का हिसाब',
    'आज का हिसाब',
    'आजचा हिशोब',
    'आजचा हिसाब',
    'आज कितना',
  ],
  reminder: [
    'yaad dilao',
    'yaad dila',
    'yaad dilado',
    'yaad karwa',
    'याद दिलाओ',
    'याद दिला',
    'आठवण कर',
    'reminder bhejo',
    'remind',
  ],
  balance: [
    'kitna baaki',
    'kitna baki',
    'baaki kitna',
    'baki kitna',
    'balance batao',
    'balance bata',
    'balance kitna',
    'how much',
    'kitna hai',
    'कितना बाकी',
    'बाकी कितना',
    'किती पैसे बाकी',
    'किती बाकी',
    'कितना है',
  ],
};

const CREDIT_TOKENS = [
  'udhaar',
  'udhar',
  'udhari',
  'credit',
  'उधार',
  'उधारी',
  'कर्ज',
  'karz',
  'likho',
  'likh',
  'likha',
  'likhdo',
];
const CREDIT_PHRASES = [
  'saaman liya',
  'saman liya',
  'maal liya',
  'add credit',
  'naam likho',
  'नावावर',
  'सामान लिया',
  'माल लिया',
];
const PAYMENT_TOKENS = [
  'diye',
  'diya',
  'dile',
  'dila',
  'दिए',
  'दिया',
  'दिले',
  'दिला',
  'payment',
  'paid',
  'pay',
  'jama',
  'jamaa',
  'bhugtan',
  'चुकाए',
  'चुकता',
  'मिळाले',
  'मिले',
  'mila',
  'mile',
  'aaya',
  'aaye',
  'जमा',
];
const PAYMENT_PHRASES = [
  'wapas kiye',
  'wapas kiya',
  'वापस किए',
  'परत दिले',
  'payment aaya',
  'payment aayi',
];

const NEGATIONS = new Set([
  'nahi',
  'nahin',
  'na',
  'no',
  'not',
  'cancel',
  'galat',
  'wrong',
  'nako',
  'naka',
  'mat',
  'stop',
  'band',
  'नहीं',
  'नको',
  'गलत',
  'रद्द',
  'मत',
  'ना',
  'नाही',
]);
const POSITIVES = new Set([
  'haan',
  'han',
  'ha',
  'haanji',
  'yes',
  'yeah',
  'yep',
  'confirm',
  'confirmed',
  'sahi',
  'theek',
  'thik',
  'ok',
  'okay',
  'ho',
  'barobar',
  'bilkul',
  'sure',
  'proceed',
  'chalo',
  'ji',
  'हाँ',
  'हां',
  'हा',
  'हो',
  'ठीक',
  'सही',
  'बरोबर',
  'जी',
  'करा',
  'होय',
]);

const NAME_STOPWORDS = new Set([
  'ne',
  'ko',
  'ka',
  'ke',
  'ki',
  'se',
  'me',
  'mein',
  'par',
  'na',
  'naam',
  'nam',
  'name',
  'navavar',
  'ji',
  'aaj',
  'kal',
  'today',
  'kitna',
  'kitne',
  'kiti',
  'batao',
  'bata',
  'bataiye',
  'bolo',
  'bol',
  'hai',
  'hain',
  'ho',
  'kya',
  'kaun',
  'konsa',
  'which',
  'who',
  'udhaar',
  'udhar',
  'udhari',
  'credit',
  'payment',
  'paid',
  'pay',
  'jama',
  'jamaa',
  'diya',
  'diye',
  'dile',
  'dila',
  'liya',
  'liye',
  'likho',
  'likh',
  'likha',
  'likhdo',
  'karo',
  'kar',
  'kiya',
  'kiye',
  'karein',
  'karna',
  'de',
  'do',
  'dena',
  'dene',
  'wapas',
  'undo',
  'reverse',
  'radd',
  'hata',
  'hatao',
  'hataao',
  'reminder',
  'yaad',
  'dilao',
  'dila',
  'dilaao',
  'bhejo',
  'bhej',
  'send',
  'message',
  'whatsapp',
  'balance',
  'hisaab',
  'hisab',
  'summary',
  'total',
  'baaki',
  'baki',
  'outstanding',
  'owe',
  'owes',
  'amount',
  'rupaye',
  'rupees',
  'rupee',
  'rupay',
  'rs',
  'paise',
  'paisa',
  'add',
  'new',
  'customer',
  'naya',
  'nayi',
  'nava',
  'navin',
  'form',
  'manual',
  'sahi',
  'theek',
  'thik',
  'haan',
  'nahi',
  'नमस्ते',
  'नमस्कार',
  'ने',
  'को',
  'का',
  'के',
  'की',
  'से',
  'में',
  'नाम',
  'नाव',
  'नावावर',
  'आज',
  'कितना',
  'कितने',
  'बताओ',
  'बोलो',
  'है',
  'हैं',
  'उधार',
  'उधारी',
  'क्रेडिट',
  'पेमेंट',
  'दिया',
  'दिए',
  'दिले',
  'लिया',
  'लिखो',
  'लिख',
  'करो',
  'कर',
  'किया',
  'वापस',
  'रिमाइंडर',
  'याद',
  'दिलाओ',
  'भेजो',
  'बैलेंस',
  'हिसाब',
  'हिशोब',
  'बाकी',
  'रुपये',
  'रुपए',
  'पैसे',
  'नया',
  'ग्राहक',
]);

const DEVANAGARI_SUFFIXES = ['च्या', 'चा', 'ची', 'चे', 'ला', 'ने', 'ना'];

function includesAny(tokens, list) {
  return list.some((word) => tokens.includes(word));
}

function includesPhrase(text, list) {
  return list.some((phrase) => text.includes(phrase));
}

export function detectIntent(text, tokens = tokenize(text)) {
  if (!text) return 'UNKNOWN';

  if (
    includesPhrase(text, INTENT_KEYWORDS.undo) &&
    !includesPhrase(text, ['wapas diye', 'wapas diya', 'wapas kiye', 'wapas kiya', 'परत दिले'])
  ) {
    return 'UNDO';
  }

  if (
    includesPhrase(text, INTENT_KEYWORDS.daily) ||
    (includesAny(tokens, ['summary', 'hisaab', 'hisab', 'हिसाब', 'हिशोब']) &&
      includesAny(tokens, ['aaj', 'today', 'आज', 'आजचा']))
  ) {
    return 'DAILY_SUMMARY';
  }

  if (
    includesAny(tokens, ['reminder', 'remind', 'yaad', 'आठवण']) ||
    includesPhrase(text, INTENT_KEYWORDS.reminder)
  ) {
    return 'SEND_REMINDER';
  }

  if (
    includesPhrase(text, INTENT_KEYWORDS.balance) ||
    (includesAny(tokens, ['balance']) &&
      !includesAny(tokens, ['udhaar', 'udhar', 'credit', 'payment', 'diye', 'diya']))
  ) {
    return 'CHECK_BALANCE';
  }

  if (includesPhrase(text, ['udhaar wapas', 'udhar wapas', 'udhaar chuka', 'udhar chuka', 'उधार वापस'])) {
    return 'RECORD_PAYMENT';
  }

  if (includesAny(tokens, CREDIT_TOKENS) || includesPhrase(text, CREDIT_PHRASES)) {
    return 'ADD_CREDIT';
  }

  if (includesAny(tokens, PAYMENT_TOKENS) || includesPhrase(text, PAYMENT_PHRASES)) {
    return 'RECORD_PAYMENT';
  }

  return 'UNKNOWN';
}

export function classifyConfirmation(input) {
  const tokens = tokenize(input);
  if (!tokens.length) return 'NEUTRAL';

  // A negation always wins, even when a positive word is also present.
  if (tokens.some((token) => NEGATIONS.has(token))) return 'CANCEL';
  if (tokens.some((token) => POSITIVES.has(token))) return 'CONFIRM';
  return 'NEUTRAL';
}

export function isCancellation(input) {
  return classifyConfirmation(input) === 'CANCEL';
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      diagonal = temp;
    }
  }
  return previous[b.length];
}

function commonPrefixLength(a, b) {
  const limit = Math.min(a.length, b.length);
  let index = 0;
  while (index < limit && a[index] === b[index]) index += 1;
  return index;
}

function normalizedAliases(customer) {
  return [customer.name, ...(customer.aliases || [])]
    .map((alias) => normalizeText(alias))
    .filter(Boolean);
}

/**
 * Conservative customer matching.
 * Exact token matches win, then long Devanagari/possessive prefixes,
 * then a tightly constrained fuzzy pass. Ties are reported as ambiguous.
 */
export function matchCustomer(input, customers = []) {
  const text = normalizeText(input);
  const tokens = text ? text.split(' ') : [];
  const exact = new Map();
  const prefix = new Map();

  for (const customer of customers) {
    for (const alias of normalizedAliases(customer)) {
      if (alias.includes(' ')) {
        if (text.includes(alias)) exact.set(customer.id, customer);
        continue;
      }
      if (tokens.includes(alias)) {
        exact.set(customer.id, customer);
        continue;
      }
      if (
        alias.length >= 3 &&
        tokens.some((token) => token.startsWith(alias) && token.length > alias.length)
      ) {
        const existing = prefix.get(customer.id);
        if (!existing || alias.length > existing.aliasLength) {
          prefix.set(customer.id, { customer, aliasLength: alias.length });
        }
      }
    }
  }

  if (exact.size === 1) {
    return { customer: [...exact.values()][0], ambiguous: false, candidates: [] };
  }
  if (exact.size > 1) {
    return {
      customer: null,
      ambiguous: true,
      candidates: [...exact.values()],
    };
  }

  if (prefix.size === 1) {
    return {
      customer: [...prefix.values()][0].customer,
      ambiguous: false,
      candidates: [],
    };
  }
  if (prefix.size > 1) {
    const entries = [...prefix.values()];
    const longest = Math.max(...entries.map((entry) => entry.aliasLength));
    const best = entries.filter((entry) => entry.aliasLength === longest);
    if (best.length === 1) {
      return { customer: best[0].customer, ambiguous: false, candidates: [] };
    }
    return {
      customer: null,
      ambiguous: true,
      candidates: best.map((entry) => entry.customer),
    };
  }

  const fuzzy = [];
  for (const customer of customers) {
    let bestDistance = Infinity;
    for (const alias of normalizedAliases(customer)) {
      if (alias.includes(' ') || alias.length < 5) continue;
      const threshold = alias.length >= 8 ? 2 : 1;
      for (const token of tokens) {
        if (token.length < 4) continue;
        if (token[0] !== alias[0]) continue;
        if (Math.abs(token.length - alias.length) > 2) continue;
        if (commonPrefixLength(token, alias) < 4) continue;
        const distance = levenshtein(token, alias);
        if (distance <= threshold && distance < bestDistance) {
          bestDistance = distance;
        }
      }
    }
    if (bestDistance < Infinity) {
      fuzzy.push({ customer, distance: bestDistance });
    }
  }

  if (fuzzy.length) {
    const minimum = Math.min(...fuzzy.map((entry) => entry.distance));
    const best = fuzzy.filter((entry) => entry.distance === minimum);
    if (best.length === 1) {
      return { customer: best[0].customer, ambiguous: false, candidates: [] };
    }
    return {
      customer: null,
      ambiguous: true,
      candidates: best.map((entry) => entry.customer),
    };
  }

  return { customer: null, ambiguous: false, candidates: [] };
}

function stripNameSuffix(token) {
  let name = token;
  for (const suffix of DEVANAGARI_SUFFIXES) {
    if (name.endsWith(suffix) && name.length - suffix.length >= 2) {
      name = name.slice(0, -suffix.length);
      break;
    }
  }
  if (name.endsWith('ji') && name.length > 4) name = name.slice(0, -2);
  if (/[a-z]s$/.test(name) && name.length >= 5 && !name.endsWith('ss')) {
    name = name.slice(0, -1);
  }
  return name;
}

function isValidName(name) {
  if (!name || name.length < 2 || name.length > 40) return false;
  if (NAME_STOPWORDS.has(name)) return false;
  if (/^\d+$/.test(name)) return false;
  return /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u.test(name);
}

function titleCase(name) {
  if (!/^[a-z]/.test(name)) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Best-effort name extraction used only when no known customer matched.
 * Never invents a name from verbs, numbers or currency words.
 */
export function extractCustomerName(input) {
  const tokens = tokenize(input);
  if (!tokens.length) return '';

  const markers = new Set([
    'ne',
    'ko',
    'ka',
    'ke',
    'ki',
    'se',
    'la',
    'naam',
    'nam',
    'name',
    'navavar',
    'ने',
    'को',
    'का',
    'के',
    'की',
    'ला',
    'च्या',
    'नावावर',
    'नाव',
    'नाम',
  ]);

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];

    if ((token === 'naam' || token === 'nam' || token === 'name' || token === 'नाव' || token === 'नाम') && index + 1 < tokens.length) {
      const candidate = titleCase(stripNameSuffix(tokens[index + 1]));
      if (isValidName(candidate)) return candidate;
    }

    if (markers.has(token) && index > 0) {
      const candidate = titleCase(stripNameSuffix(tokens[index - 1]));
      if (isValidName(candidate)) return candidate;
    }
  }

  const firstNumberIndex = tokens.findIndex((token) =>
    /^\d/.test(token)
  );
  const limit = firstNumberIndex === -1 ? tokens.length : firstNumberIndex;

  for (let index = 0; index < limit; index += 1) {
    const candidate = titleCase(stripNameSuffix(tokens[index]));
    if (isValidName(candidate)) return candidate;
  }

  return '';
}

export function parseCommand(rawTranscript, customers = []) {
  const normalizedTranscript = normalizeText(rawTranscript);
  const tokens = normalizedTranscript ? normalizedTranscript.split(' ') : [];
  const intent = detectIntent(normalizedTranscript, tokens);
  const customerMatch = matchCustomer(normalizedTranscript, customers);

  const needsAmount = intent === 'ADD_CREDIT' || intent === 'RECORD_PAYMENT';
  const amountResult = needsAmount
    ? extractAmount(normalizedTranscript)
    : {
        amountPaise: null,
        candidates: [],
        ambiguous: false,
        invalid: false,
        unsupported: false,
      };

  const suggestedName =
    !customerMatch.customer && !customerMatch.ambiguous
      ? extractCustomerName(normalizedTranscript)
      : '';

  const needsCustomer = [
    'ADD_CREDIT',
    'RECORD_PAYMENT',
    'CHECK_BALANCE',
    'SEND_REMINDER',
  ].includes(intent);

  const missingFields = [];
  if (needsCustomer && !customerMatch.customer) missingFields.push('customer');
  if (needsAmount && !amountResult.amountPaise) missingFields.push('amount');

  const amountAmbiguous =
    amountResult.ambiguous || amountResult.invalid || amountResult.unsupported;

  return {
    intent,
    customerId: customerMatch.customer?.id || null,
    customerName: customerMatch.customer?.name || suggestedName || '',
    customerKnown: Boolean(customerMatch.customer),
    customerAmbiguous: customerMatch.ambiguous,
    customerCandidates: customerMatch.candidates.map((customer) => ({
      id: customer.id,
      name: customer.name,
    })),
    suggestedName,
    amountPaise: amountResult.amountPaise,
    amountCandidates: amountResult.candidates,
    amountAmbiguous: amountResult.ambiguous,
    amountInvalid: amountResult.invalid || amountResult.unsupported,
    missingFields,
    ambiguous: customerMatch.ambiguous || amountAmbiguous,
    rawTranscript: String(rawTranscript ?? ''),
    normalizedTranscript,
  };
}
