// Amount in words for payment receipts, Indian numbering (hazaar/lakh/crore).
// English + Hindi (Devanagari). Poore rupaye only; paise handled by caller if ever needed.

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

const HI_1_99 = ['', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ', 'दस',
  'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस',
  'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस',
  'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस', 'चालीस',
  'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास', 'पचास',
  'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अठावन', 'उनसठ', 'साठ',
  'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर', 'सत्तर',
  'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी', 'अस्सी',
  'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अठासी', 'नवासी', 'नब्बे',
  'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे'];

function twoEn(n: number): string {
  return n < 20 ? EN_ONES[n] : `${EN_TENS[Math.floor(n / 10)]}${n % 10 ? ` ${EN_ONES[n % 10]}` : ''}`;
}

// Breaks n into Indian-system chunks: [crore, lakh, thousand, hundred, rest(<100)].
function chunks(n: number): [number, number, number, number, number] {
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  const hundred = Math.floor(n / 100); n %= 100;
  return [crore, lakh, thousand, hundred, n];
}

export function amountWordsEnglish(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  if (n === 0) return 'zero rupees only';
  if (n > 99_99_99_999) throw new Error('amount too large');
  const [crore, lakh, thousand, hundred, rest] = chunks(n);
  const parts: string[] = [];
  if (crore) parts.push(`${twoEn(crore)} crore`);
  if (lakh) parts.push(`${twoEn(lakh)} lakh`);
  if (thousand) parts.push(`${twoEn(thousand)} thousand`);
  if (hundred) parts.push(`${EN_ONES[hundred]} hundred`);
  if (rest) parts.push(twoEn(rest));
  return `${parts.join(' ')} rupees only`;
}

export function amountWordsHindi(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  if (n === 0) return 'शून्य रुपये मात्र';
  if (n > 99_99_99_999) throw new Error('amount too large');
  const [crore, lakh, thousand, hundred, rest] = chunks(n);
  const parts: string[] = [];
  if (crore) parts.push(`${HI_1_99[crore]} करोड़`);
  if (lakh) parts.push(`${HI_1_99[lakh]} लाख`);
  if (thousand) parts.push(`${HI_1_99[thousand]} हज़ार`);
  if (hundred) parts.push(`${HI_1_99[hundred]} सौ`);
  if (rest) parts.push(HI_1_99[rest]);
  return `${parts.join(' ')} रुपये मात्र`;
}
