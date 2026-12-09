import NepaliDate from 'nepali-date-converter';

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

const AD_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AD_MONTHS_NE = [
  'जनवरी',
  'फेब्रुअरी',
  'मार्च',
  'अप्रिल',
  'मे',
  'जुन',
  'जुलाई',
  'अगस्ट',
  'सेप्टेम्बर',
  'अक्टोबर',
  'नोभेम्बर',
  'डिसेम्बर',
];

const BS_MONTHS_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

const BS_MONTHS_NE = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
];

export function getBSMonthList(lang = 'en') {
  return lang === 'ne' ? BS_MONTHS_NE : BS_MONTHS_EN;
}

export function getADMonthList(lang = 'en') {
  return lang === 'ne' ? AD_MONTHS_NE : AD_MONTHS_EN;
}

export function toNepaliDigits(value) {
  return String(value ?? '').replace(/[0-9]/g, (d) => NEPALI_DIGITS[Number(d)]);
}

export function localizeDigits(value, useNepaliDigits = false) {
  const str = String(value ?? '');
  return useNepaliDigits ? toNepaliDigits(str) : str;
}

/**
 * Formats numbers in Nepali/South Asian lakh-crore grouping:
 * e.g. Rs. 1,25,000 (en) or रु. १,२५,००० (ne with Nepali digits)
 */
export function formatNPR(
  amount,
  { decimals = 0, showPlus = false, lang = 'en', useNepaliDigits = false } = {}
) {
  const num = Number(amount || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: Math.max(decimals, Number.isInteger(abs) ? 0 : 2),
  }).format(abs);
  const prefix = num < 0 ? '- ' : showPlus && num > 0 ? '+ ' : '';
  const symbol = lang === 'ne' ? 'रु.' : 'Rs.';
  const result = `${prefix}${symbol} ${formatted}`;
  return localizeDigits(result, useNepaliDigits);
}

export function formatDate(
  dateInput,
  { lang = 'en', calendarType = 'AD', useNepaliDigits = false } = {}
) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';

  if (calendarType === 'BS') {
    try {
      const nd = new NepaliDate(d);
      const bsYear = nd.getYear();
      const bsMonth = BS_MONTHS_NE[nd.getMonth()] && lang === 'ne'
        ? BS_MONTHS_NE[nd.getMonth()]
        : BS_MONTHS_EN[nd.getMonth()];
      const bsDay = nd.getDate();
      const formatted =
        lang === 'ne' ? `${bsYear} ${bsMonth} ${bsDay}` : `${bsMonth} ${bsDay}, ${bsYear} BS`;
      return localizeDigits(formatted, useNepaliDigits);
    } catch {
      // Fallback to AD if out of BS range
    }
  }

  if (lang === 'ne') {
    const m = AD_MONTHS_NE[d.getMonth()];
    const day = d.getDate();
    const yr = d.getFullYear();
    return localizeDigits(`${yr} ${m} ${day}`, useNepaliDigits);
  }

  const adStr = d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  return localizeDigits(adStr, useNepaliDigits);
}

export function formatMonthLabel(monthIndex1Based, { lang = 'en', calendarType = 'AD' } = {}) {
  const idx = Math.max(0, Math.min(11, Number(monthIndex1Based) - 1));
  if (calendarType === 'BS') {
    // Map AD month mid-point to approximate BS month label for axis display
    const approxBsIdx = (idx + 8) % 12;
    return lang === 'ne' ? BS_MONTHS_NE[approxBsIdx] : BS_MONTHS_EN[approxBsIdx];
  }
  return lang === 'ne' ? AD_MONTHS_NE[idx] : AD_MONTHS_EN[idx];
}

export function toInputDate(dateInput = new Date()) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getGreetingKey() {
  const hour = new Date().getHours();
  if (hour < 12) return 'greetings.morning';
  if (hour < 17) return 'greetings.afternoon';
  return 'greetings.evening';
}

/**
 * Groups transactions into Today, Yesterday, and formatted AD/BS calendar dates
 */
export function groupTransactionsByDate(
  transactions,
  { t, lang = 'en', calendarType = 'AD', useNepaliDigits = false } = {}
) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const groups = [];
  const groupMap = new Map();

  for (const tx of transactions) {
    const d = new Date(tx.date);
    const txDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startOfToday - txDayStart) / dayMs);

    let label;
    if (diffDays === 0) {
      label = t ? t('dates.today') : 'Today';
    } else if (diffDays === 1) {
      label = t ? t('dates.yesterday') : 'Yesterday';
    } else {
      label = formatDate(d, { lang, calendarType, useNepaliDigits });
    }

    if (!groupMap.has(label)) {
      const bucket = { label, items: [] };
      groupMap.set(label, bucket);
      groups.push(bucket);
    }
    groupMap.get(label).items.push(tx);
  }

  return groups;
}
