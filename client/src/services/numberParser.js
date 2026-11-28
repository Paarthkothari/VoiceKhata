/**
 * Limited, tested multilingual number parsing.
 *
 * Supported:
 *  - Arabic digits: 450, 1,200, 2 sau, 1.5 hazaar
 *  - Devanagari digits: ४५०
 *  - Hindi / Hinglish number words: paanch sau, do sau, ek hazaar paanch sau
 *  - Fractions: saadhe teen sau (350), dedh sau (150), dhai sau (250), sava/paune
 *  - English words: fifty, two hundred, one thousand
 *  - Marathi words: don she, tin hajar
 *
 * Unsupported or competing expressions are surfaced instead of guessed.
 */

const DEVANAGARI_DIGITS = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const UNITS = {
  // Hindi / Hinglish
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  paach: 5,
  chhe: 6,
  che: 6,
  chah: 6,
  chhah: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  gyarah: 11,
  barah: 12,
  terah: 13,
  chaudah: 14,
  pandrah: 15,
  solah: 16,
  satrah: 17,
  atharah: 18,
  unnis: 19,
  bees: 20,
  pachees: 25,
  pachchees: 25,
  tees: 30,
  chalees: 40,
  chalis: 40,
  pachas: 50,
  pachaas: 50,
  sattar: 70,
  assi: 80,
  nabbe: 90,
  // Marathi
  don: 2,
  tin: 3,
  saha: 6,
  daha: 10,
  vis: 20,
  pannas: 50,
  ainshi: 80,
  navvad: 90,
  // English
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  // Devanagari
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  छह: 6,
  छे: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  नऊ: 9,
  दस: 10,
  दहा: 10,
  ग्यारह: 11,
  बारह: 12,
  तेरह: 13,
  चौदह: 14,
  पंद्रह: 15,
  सोलह: 16,
  सत्रह: 17,
  अठारह: 18,
  उन्नीस: 19,
  बीस: 20,
  वीस: 20,
  पच्चीस: 25,
  तीस: 30,
  चालीस: 40,
  चाळीस: 40,
  पचास: 50,
  पन्नास: 50,
  साठ: 60,
  सत्तर: 70,
  अस्सी: 80,
  ऐंशी: 80,
  नब्बे: 90,
  नव्वद: 90,
};

const MULTIPLIERS = {
  sau: 100,
  she: 100,
  सौ: 100,
  शे: 100,
  शंभर: 100,
  hundred: 100,
  hazaar: 1000,
  hajar: 1000,
  hajaar: 1000,
  hazar: 1000,
  हज़ार: 1000,
  हजार: 1000,
  thousand: 1000,
  lakh: 100000,
  lak: 100000,
  लाख: 100000,
};

const FRACTIONS = {
  saadhe: 0.5,
  sadhe: 0.5,
  sava: 0.25,
  sowa: 0.25,
  paune: -0.25,
  pone: -0.25,
  dedh: 1.5,
  dhai: 2.5,
  साढ़े: 0.5,
  सवा: 0.25,
  पौने: -0.25,
  डेढ़: 1.5,
  ढाई: 2.5,
  अडीच: 2.5,
  दीड: 1.5,
};

const NEGATIVE_TOKENS = new Set(['minus', 'negative', 'ऋण']);

export function normalizeText(input) {
  if (input == null) return '';
  let text = String(input).normalize('NFKC');
  text = text.replace(/[०-९]/g, (digit) => DEVANAGARI_DIGITS[digit] || digit);
  text = text.replace(/[₹]/g, ' ');
  text = text.replace(/[,]/g, '');
  text = text.replace(/[-–—]/g, ' minus ');
  text = text.toLowerCase();
  text = text.replace(/[।!?.,;:"“”'’()[\]{}\\/|@#$%^&*+=~`<>]/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

export function tokenize(input) {
  const text = normalizeText(input);
  return text ? text.split(' ') : [];
}

function isDigitToken(token) {
  return /^\d+(?:\.\d+)?$/.test(token);
}

/**
 * Parse a continuous run of number words into a single value.
 * Returns null when the run contains no number token.
 */
export function parseWordRun(tokens, start) {
  let index = start;
  let total = 0;
  let current = 0;
  let consumed = false;

  while (index < tokens.length) {
    const token = tokens[index];

    if (MULTIPLIERS[token] !== undefined) {
      const multiplier = MULTIPLIERS[token];
      current = (current || 1) * multiplier;
      if (multiplier >= 1000) {
        total += current;
        current = 0;
      }
      consumed = true;
      index += 1;
      continue;
    }

    if (UNITS[token] !== undefined) {
      current += UNITS[token];
      consumed = true;
      index += 1;
      continue;
    }

    break;
  }

  if (!consumed) return null;
  return { value: total + current, end: index };
}

function parseFraction(tokens, start) {
  const fraction = FRACTIONS[tokens[start]];
  let index = start + 1;
  let base = 0;
  let consumedBase = false;

  if (fraction === 0.5 || fraction === 0.25 || fraction === -0.25) {
    while (index < tokens.length && UNITS[tokens[index]] !== undefined) {
      base += UNITS[tokens[index]];
      consumedBase = true;
      index += 1;
    }
  }

  let multiplier = 1;
  let consumedMultiplier = false;
  if (index < tokens.length && MULTIPLIERS[tokens[index]] !== undefined) {
    multiplier = MULTIPLIERS[tokens[index]];
    consumedMultiplier = true;
    index += 1;
  }

  if (!consumedBase && !consumedMultiplier) {
    return { unsupported: true, end: index };
  }

  const value =
    fraction === 1.5 || fraction === 2.5
      ? (fraction + base) * multiplier
      : (base + fraction) * multiplier;

  return { value, end: index };
}

/**
 * Extract monetary amounts from a transcript.
 * Amounts are returned in integer paise.
 */
export function extractAmount(input) {
  const tokens = tokenize(input);
  const rawValues = [];
  let invalid = false;
  let unsupported = false;

  for (let index = 0; index < tokens.length; ) {
    const token = tokens[index];

    if (NEGATIVE_TOKENS.has(token)) {
      const next = tokens[index + 1];
      if (
        next &&
        (isDigitToken(next) ||
          UNITS[next] !== undefined ||
          MULTIPLIERS[next] !== undefined ||
          FRACTIONS[next] !== undefined)
      ) {
        invalid = true;
        index += 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (FRACTIONS[token] !== undefined) {
      const parsed = parseFraction(tokens, index);
      if (parsed.unsupported) {
        unsupported = true;
        index = parsed.end;
        continue;
      }
      if (Number.isFinite(parsed.value) && parsed.value !== 0) {
        rawValues.push(parsed.value);
      } else {
        invalid = true;
      }
      index = parsed.end;
      continue;
    }

    if (isDigitToken(token)) {
      let value = Number(token);
      let end = index + 1;
      if (MULTIPLIERS[tokens[end]] !== undefined) {
        value *= MULTIPLIERS[tokens[end]];
        end += 1;
      }
      if (Number.isFinite(value)) {
        rawValues.push(value);
      } else {
        invalid = true;
      }
      index = end;
      continue;
    }

    if (UNITS[token] !== undefined || MULTIPLIERS[token] !== undefined) {
      const parsed = parseWordRun(tokens, index);
      if (parsed) {
        rawValues.push(parsed.value);
        index = parsed.end;
        continue;
      }
    }

    index += 1;
  }

  const candidates = [];
  for (const value of rawValues) {
    if (!Number.isFinite(value) || value <= 0) {
      invalid = true;
      continue;
    }
    const paise = Math.round(value * 100);
    if (!Number.isSafeInteger(paise) || paise <= 0) {
      invalid = true;
      continue;
    }
    if (!candidates.includes(paise)) candidates.push(paise);
  }

  const ambiguous = candidates.length > 1;
  const amountPaise =
    !invalid && !ambiguous && candidates.length === 1 ? candidates[0] : null;

  return {
    amountPaise,
    candidates,
    ambiguous,
    invalid,
    unsupported,
  };
}

export function rupeesToPaise(rupees) {
  const value = typeof rupees === 'string' ? Number(rupees.replace(/,/g, '')) : Number(rupees);
  if (!Number.isFinite(value)) return null;
  const paise = Math.round(value * 100);
  if (!Number.isSafeInteger(paise) || paise <= 0) return null;
  return paise;
}
