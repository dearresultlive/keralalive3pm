export interface KeralaSchemeInfo {
  id: string;
  code: string;
  name: string;
  nameMl: string;
  day: string;
  dayMl: string;
  firstPrize: number;
  firstPrizeFormatted: string;
  consolationPrize: number;
  secondPrize: number;
  thirdPrize: number;
  fourthPrize: number;
  fifthPrize: number;
  sixthPrize: number;
  seventhPrize: number;
  eighthPrize: number;
  ninthPrize: number;
  ticketPrice: number;
  color: string;
  badgeBg: string;
}

export const KERALA_WEEKLY_SCHEMES: Record<number, KeralaSchemeInfo> = {
  // 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday
  0: {
    id: 'samrudhi',
    code: 'SM',
    name: 'Samrudhi',
    nameMl: 'സമൃദ്ധി',
    day: 'Sunday',
    dayMl: 'ഞായർ',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 2500000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#0284c7',
    badgeBg: 'bg-sky-500'
  },
  1: {
    id: 'bhagyathara',
    code: 'BT',
    name: 'Bhagyathara',
    nameMl: 'ഭാഗ്യതാര',
    day: 'Monday',
    dayMl: 'തിങ്കൾ',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 3000000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#2563eb',
    badgeBg: 'bg-blue-600'
  },
  2: {
    id: 'sthree-sakthi',
    code: 'SS',
    name: 'Sthree Sakthi',
    nameMl: 'സ്ത്രീ ശക്തി',
    day: 'Tuesday',
    dayMl: 'ചൊവ്വ',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 3000000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#db2777',
    badgeBg: 'bg-pink-600'
  },
  3: {
    id: 'dhanalekshmi',
    code: 'DL',
    name: 'Dhanalekshmi',
    nameMl: 'ധനലക്ഷ്മി',
    day: 'Wednesday',
    dayMl: 'ബുധൻ',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 3000000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#ea580c',
    badgeBg: 'bg-orange-600'
  },
  4: {
    id: 'karunya-plus',
    code: 'KN',
    name: 'Karunya Plus',
    nameMl: 'കാരുണ്യ പ്ലസ്',
    day: 'Thursday',
    dayMl: 'വ്യാഴം',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 3000000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#7c3aed',
    badgeBg: 'bg-violet-600'
  },
  5: {
    id: 'suvarna-keralam',
    code: 'SK',
    name: 'Suvarna Keralam',
    nameMl: 'സുവർണ്ണ കേരളം',
    day: 'Friday',
    dayMl: 'വെള്ളി',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 3000000,
    thirdPrize: 500000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#059669',
    badgeBg: 'bg-emerald-600'
  },
  6: {
    id: 'karunya',
    code: 'KR',
    name: 'Karunya',
    nameMl: 'കാരുണ്യ',
    day: 'Saturday',
    dayMl: 'ശനി',
    firstPrize: 10000000,
    firstPrizeFormatted: '₹1 Crore',
    consolationPrize: 5000,
    secondPrize: 2500000,
    thirdPrize: 1000000,
    fourthPrize: 5000,
    fifthPrize: 2000,
    sixthPrize: 1000,
    seventhPrize: 500,
    eighthPrize: 200,
    ninthPrize: 100,
    ticketPrice: 50,
    color: '#b45309',
    badgeBg: 'bg-amber-700'
  }
};

export function getSchemeForDateStr(dateStr?: string): KeralaSchemeInfo {
  if (dateStr) {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      if (y && m && d) {
        const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        const day = dt.getUTCDay();
        if (KERALA_WEEKLY_SCHEMES[day]) return KERALA_WEEKLY_SCHEMES[day];
      }
    } catch {
      // Fallback below
    }
  }
  return KERALA_WEEKLY_SCHEMES[1];
}

export const KERALA_BUMPERS = [
  { id: 'xmas-new-year-bumper', code: 'BR-113', name: 'Xmas New Year Bumper', nameMl: 'ക്രിസ്മസ് ന്യൂ ഇയർ ബമ്പർ', firstPrize: '₹25 Crore', drawMonth: 'February' },
  { id: 'pooja-bumper', code: 'BR-112', name: 'Pooja Bumper', nameMl: 'പൂജ ബമ്പർ', firstPrize: '₹12 Crore', drawMonth: 'November' },
  { id: 'thiruvonam-bumper', code: 'BR-111', name: 'Thiruvonam (Onam) Bumper', nameMl: 'തിരുവോണം ബമ്പർ', firstPrize: '₹25 Crore', drawMonth: 'September' },
  { id: 'monsoon-bumper', code: 'BR-110', name: 'Monsoon Bumper', nameMl: 'മൺസൂൺ ബമ്പർ', firstPrize: '₹10 Crore', drawMonth: 'July' },
  { id: 'vishu-bumper', code: 'BR-109', name: 'Vishu Bumper', nameMl: 'വിഷു ബമ്പർ', firstPrize: '₹12 Crore', drawMonth: 'May' },
  { id: 'summer-bumper', code: 'BR-108', name: 'Summer Bumper', nameMl: 'സമ്മർ ബമ്പർ', firstPrize: '₹10 Crore', drawMonth: 'March' }
];

export const BUMPER_SCHEMES = KERALA_BUMPERS;
