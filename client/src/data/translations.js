export const LANGUAGES = [
  { code: 'hi', label: 'हिंदी', short: 'HI', speech: 'hi-IN' },
  { code: 'mr', label: 'मराठी', short: 'MR', speech: 'mr-IN' },
  { code: 'en', label: 'English', short: 'EN', speech: 'en-IN' },
];

export const SAMPLE_COMMANDS = [
  { text: 'Ramesh ne 450 ka udhaar liya.', intent: 'credit' },
  { text: 'Sunita ne 200 diye.', intent: 'payment' },
  { text: 'Ramesh ka kitna baaki hai?', intent: 'balance' },
  { text: 'Aaj ka hisaab.', intent: 'summary' },
];

export function formatRupees(paise) {
  const value = Number(paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatTransactionDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

const messages = {
  hi: {
    creditConfirm: ({ name, amount }) =>
      `${name}, ${amount} rupaye udhaar. Sahi hai?`,
    paymentConfirm: ({ name, amount }) =>
      `${name} se ${amount} rupaye mile. Sahi hai?`,
    largeConfirm: () => 'Bada amount hai. Dobara haan boliye.',
    saved: ({ name, amount }) =>
      `Likh diya. ${name} ka baaki ${amount} rupaye hai.`,
    cancelled: () => 'Theek hai, dobara boliye.',
    confirmRetry: () => 'Haan ya nahi boliye. Sahi hai?',
    balance: ({ name, amount }) => `${name} ka ${amount} rupaye baaki hai.`,
    balanceZero: ({ name }) => `${name} ka koi baaki nahi hai.`,
    noDues: ({ name }) => `${name} ka koi payment baaki nahi hai.`,
    reminderConfirm: ({ name }) => `${name} ko WhatsApp reminder taiyaar karein?`,
    reminderReady: ({ name }) => `${name} ke liye reminder taiyaar hai.`,
    reminderNoPhone: ({ name }) =>
      `${name} ka number nahi hai. Message copy kijiye ya number daaliye.`,
    undoConfirm: ({ name, amount }) =>
      `${name} ki ${amount} rupaye ki entry wapas kar doon?`,
    undoDone: ({ name, amount }) =>
      `Entry wapas kar di. ${name} ka baaki ${amount} rupaye hai.`,
    undoNone: () => 'Wapas karne ke liye koi entry nahi hai.',
    askAmount: () => 'Kitne rupaye?',
    askAmountRetry: () => 'Sirf amount boliye, jaise 450.',
    askCustomer: () => 'Kis customer ka?',
    askCustomerName: () => 'Customer ka naam bataiye.',
    ambiguousCustomer: ({ names }) =>
      `Do customer mile: ${names}. Kaun sa?`,
    ambiguousAmount: () => 'Ek hi amount boliye.',
    invalidAmount: () => 'Amount sahi nahi hai. Kitne rupaye?',
    unknownCustomer: ({ name }) => `${name} ka koi record nahi hai.`,
    addCustomerConfirm: ({ name }) => `${name} naam ka naya customer add karein?`,
    addCustomerDone: ({ name }) => `${name} add ho gaya.`,
    addCustomerDuplicate: ({ name }) => `${name} pehle se hai.`,
    addCustomerFailed: () => 'Customer add nahi ho paya. Form se try kijiye.',
    unknown: () =>
      'Samajh nahi aaya. Aise boliye: Ramesh ne 450 udhaar.',
    empty: () => 'Kuch sunai nahi diya, thoda paas se boliye.',
    storageError: () => 'Save nahi ho paya. Dobara koshish kijiye.',
    networkError: () => 'Net ki dikkat hai, tap karke likhiye.',
    micDenied: () => 'Mic ki permission nahi mili. Neeche type karke likhiye.',
    voiceNotConfigured: () =>
      'Voice API key not configured. Try sample commands or manual entry.',
    paymentExceeds: ({ name, amount }) =>
      `${name} ka sirf ${amount} rupaye baaki hai.`,
    clarificationFailed: () =>
      'Samajh nahi aaya. Neeche manual entry use kijiye.',
    timeout: () => 'Command cancel ho gaya. Dobara boliye.',
    phoneInvalid: () => 'Sahi 10 digit mobile number daaliye.',
    summary: ({ credit, payment, count, total }) =>
      `Aaj ${credit} rupaye udhaar diye, ${payment} mile. ${count} entry hui. Kul baaki ${total} rupaye hai.`,
    summaryEmpty: ({ total }) =>
      `Aaj koi entry nahi hui. Kul baaki ${total} rupaye hai.`,
    manualHint: () => 'Aap neeche type karke ya form se likh sakte hain.',
  },
  mr: {
    creditConfirm: ({ name, amount }) =>
      `${name}, ${amount} रुपये उधार. बरोबर आहे?`,
    paymentConfirm: ({ name, amount }) =>
      `${name} कडून ${amount} रुपये मिळाले. बरोबर आहे?`,
    largeConfirm: () => 'मोठी रक्कम आहे. पुन्हा हो म्हणा.',
    saved: ({ name, amount }) =>
      `नोंद झाली. ${name} चे ${amount} रुपये बाकी आहेत.`,
    cancelled: () => 'ठीक आहे, पुन्हा सांगा.',
    confirmRetry: () => 'हो किंवा नाही म्हणा. बरोबर आहे?',
    balance: ({ name, amount }) => `${name} चे ${amount} रुपये बाकी आहेत.`,
    balanceZero: ({ name }) => `${name} चे काही बाकी नाही.`,
    noDues: ({ name }) => `${name} चे कोणतेही पेमेंट बाकी नाही.`,
    reminderConfirm: ({ name }) => `${name} साठी WhatsApp रिमाइंडर तयार करायचा?`,
    reminderReady: ({ name }) => `${name} साठी रिमाइंडर तयार आहे.`,
    reminderNoPhone: ({ name }) =>
      `${name} चा नंबर नाही. मेसेज कॉपी करा किंवा नंबर टाका.`,
    undoConfirm: ({ name, amount }) =>
      `${name} ची ${amount} रुपयांची नोंद परत करायची?`,
    undoDone: ({ name, amount }) =>
      `नोंद परत केली. ${name} चे ${amount} रुपये बाकी आहेत.`,
    undoNone: () => 'परत करण्यासाठी कोणतीही नोंद नाही.',
    askAmount: () => 'किती रुपये?',
    askAmountRetry: () => 'फक्त रक्कम सांगा, जसे 450.',
    askCustomer: () => 'कोणत्या ग्राहकाचे?',
    askCustomerName: () => 'ग्राहकाचे नाव सांगा.',
    ambiguousCustomer: ({ names }) =>
      `दोन ग्राहक सापडले: ${names}. कोणता?`,
    ambiguousAmount: () => 'एकच रक्कम सांगा.',
    invalidAmount: () => 'रक्कम बरोबर नाही. किती रुपये?',
    unknownCustomer: ({ name }) => `${name} ची कोणतीही नोंद नाही.`,
    addCustomerConfirm: ({ name }) => `${name} नावाचा नवीन ग्राहक जोडायचा?`,
    addCustomerDone: ({ name }) => `${name} जोडला गेला.`,
    addCustomerDuplicate: ({ name }) => `${name} आधीच आहे.`,
    addCustomerFailed: () => 'ग्राहक जोडता आला नाही. फॉर्ममधून प्रयत्न करा.',
    unknown: () => 'समजले नाही. असे सांगा: रमेश ने 450 उधार.',
    empty: () => 'काही ऐकू आले नाही, जवळून बोला.',
    storageError: () => 'सेव्ह झाले नाही. पुन्हा प्रयत्न करा.',
    networkError: () => 'नेटची अडचण आहे, टाइप करून लिहा.',
    micDenied: () => 'माइकची परवानगी नाही. खाली टाइप करा.',
    voiceNotConfigured: () =>
      'Voice API key not configured. Try sample commands or manual entry.',
    paymentExceeds: ({ name, amount }) =>
      `${name} चे फक्त ${amount} रुपये बाकी आहेत.`,
    clarificationFailed: () => 'समजले नाही. खालील मॅन्युअल एंट्री वापरा.',
    timeout: () => 'कमांड रद्द झाली. पुन्हा बोला.',
    phoneInvalid: () => 'योग्य 10 अंकी मोबाइल नंबर टाका.',
    summary: ({ credit, payment, count, total }) =>
      `आज ${credit} रुपये उधार दिले, ${payment} मिळाले. ${count} नोंदी झाल्या. एकूण बाकी ${total} रुपये आहेत.`,
    summaryEmpty: ({ total }) =>
      `आज कोणतीही नोंद नाही. एकूण बाकी ${total} रुपये आहेत.`,
    manualHint: () => 'खाली टाइप करा किंवा फॉर्ममधून लिहा.',
  },
  en: {
    creditConfirm: ({ name, amount }) =>
      `${name}, ${amount} rupees on credit. Is that correct?`,
    paymentConfirm: ({ name, amount }) =>
      `Received ${amount} rupees from ${name}. Is that correct?`,
    largeConfirm: () => 'That is a large amount. Please confirm again.',
    saved: ({ name, amount }) =>
      `Saved. ${name} now owes ${amount} rupees.`,
    cancelled: () => 'Okay, cancelled. Please say it again.',
    confirmRetry: () => 'Please say yes or no. Is that correct?',
    balance: ({ name, amount }) => `${name} owes ${amount} rupees.`,
    balanceZero: ({ name }) => `${name} has no pending balance.`,
    noDues: ({ name }) => `${name} has no pending payment.`,
    reminderConfirm: ({ name }) => `Prepare a WhatsApp reminder for ${name}?`,
    reminderReady: ({ name }) => `The reminder for ${name} is ready.`,
    reminderNoPhone: ({ name }) =>
      `${name} has no phone number. Copy the message or add a number.`,
    undoConfirm: ({ name, amount }) =>
      `Undo ${name}'s ${amount} rupee entry?`,
    undoDone: ({ name, amount }) =>
      `Entry reversed. ${name} now owes ${amount} rupees.`,
    undoNone: () => 'There is no entry to undo.',
    askAmount: () => 'How many rupees?',
    askAmountRetry: () => 'Please say only the amount, like 450.',
    askCustomer: () => 'Which customer?',
    askCustomerName: () => 'What is the customer name?',
    ambiguousCustomer: ({ names }) =>
      `I found more than one customer: ${names}. Which one?`,
    ambiguousAmount: () => 'Please say only one amount.',
    invalidAmount: () => 'That amount is not valid. How many rupees?',
    unknownCustomer: ({ name }) => `No record found for ${name}.`,
    addCustomerConfirm: ({ name }) => `Add a new customer named ${name}?`,
    addCustomerDone: ({ name }) => `${name} has been added.`,
    addCustomerDuplicate: ({ name }) => `${name} already exists.`,
    addCustomerFailed: () => 'Could not add the customer. Try the form below.',
    unknown: () =>
      'I did not understand. Try: Ramesh ne 450 udhaar.',
    empty: () => 'I could not hear anything. Please speak closer.',
    storageError: () => 'Could not save. Please try again.',
    networkError: () => 'Network problem. Please type the entry.',
    micDenied: () => 'Microphone permission was denied. Type below instead.',
    voiceNotConfigured: () =>
      'Voice API key not configured. Try sample commands or manual entry.',
    paymentExceeds: ({ name, amount }) =>
      `${name} only owes ${amount} rupees.`,
    clarificationFailed: () =>
      'I did not understand. Please use manual entry below.',
    timeout: () => 'The command was cancelled. Please try again.',
    phoneInvalid: () => 'Enter a valid 10 digit mobile number.',
    summary: ({ credit, payment, count, total }) =>
      `Today: ${credit} rupees credit, ${payment} rupees received, ${count} entries. Total outstanding ${total} rupees.`,
    summaryEmpty: ({ total }) =>
      `No entries today. Total outstanding ${total} rupees.`,
    manualHint: () => 'You can type a command or use the form below.',
  },
};

export function t(lang, key, params = {}) {
  const table = messages[lang] || messages.hi;
  const entry = table[key] ?? messages.hi[key];
  if (typeof entry === 'function') return entry(params);
  return entry ?? key;
}

export function speechLocale(lang) {
  return LANGUAGES.find((item) => item.code === lang)?.speech || 'hi-IN';
}
