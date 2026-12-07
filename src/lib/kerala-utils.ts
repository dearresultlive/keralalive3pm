import { KERALA_WEEKLY_SCHEMES, getSchemeForDateStr, type KeralaSchemeInfo } from '../data/schemes';

export function getISTNow(): Date {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + 5.5 * 3600000);
}

export function getISTDateString(d: Date = getISTNow()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayKeralaScheme(d: Date = getISTNow()): KeralaSchemeInfo {
  const dayOfWeek = d.getDay(); // 0-6
  return KERALA_WEEKLY_SCHEMES[dayOfWeek] || KERALA_WEEKLY_SCHEMES[1];
}

export function getYesterdayKeralaScheme(d: Date = getISTNow()): KeralaSchemeInfo {
  const yesterday = new Date(d);
  yesterday.setDate(yesterday.getDate() - 1);
  const dayOfWeek = yesterday.getDay(); // 0-6
  return KERALA_WEEKLY_SCHEMES[dayOfWeek] || KERALA_WEEKLY_SCHEMES[0];
}

export function getKeralaDrawCountdown(istDate: Date = getISTNow()): {
  hours: number;
  minutes: number;
  seconds: number;
  isLive: boolean;
  isPast: boolean;
  totalSecondsRemaining: number;
} {
  const h = istDate.getHours();
  const m = istDate.getMinutes();
  const s = istDate.getSeconds();
  const totalSecNow = h * 3600 + m * 60 + s;

  // Draw scheduled for 3:00 PM (15:00 IST = 54000 seconds)
  const drawTargetSec = 15 * 3600;

  // Live drawing active window: 2:55 PM to 5:00 PM (14:55 to 17:00 IST)
  // Live draw starts at 3:00 PM, 1st prize drawn ~3:05-3:15 PM, and full official gazette releases ~4:00-4:45 PM
  if (totalSecNow >= 14 * 3600 + 55 * 60 && totalSecNow <= 17 * 3600) {
    return { hours: 0, minutes: 0, seconds: 0, isLive: true, isPast: false, totalSecondsRemaining: 0 };
  }

  // If past 5:00 PM, next draw is tomorrow at 3:00 PM IST
  if (totalSecNow > 17 * 3600) {
    const remainingToMidnight = 24 * 3600 - totalSecNow;
    const remaining = remainingToMidnight + drawTargetSec;
    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;
    return { hours, minutes, seconds, isLive: false, isPast: true, totalSecondsRemaining: remaining };
  }

  const remaining = Math.max(0, drawTargetSec - totalSecNow);
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;

  return { hours, minutes, seconds, isLive: false, isPast: false, totalSecondsRemaining: remaining };
}

export function formatINR(val: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(val);
}

export const formatIndianRupees = formatINR;

export function cleanTicketNumber(input: string): { series: string; number: string; full: string } {
  const cleaned = input.toUpperCase().trim().replace(/[^A-Z0-9]/g, '');
  const m = cleaned.match(/^([A-Z]{1,3})?(\d{4,6})$/);
  if (m) {
    return {
      series: m[1] || '',
      number: m[2] || '',
      full: m[1] ? `${m[1]} ${m[2]}` : m[2]
    };
  }
  return { series: '', number: cleaned, full: cleaned };
}

export function formatPrizeShort(val: number): string {
  if (val >= 10000000) {
    const cr = val / 10000000;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(1)} Crore`;
  }
  if (val >= 100000) {
    const lk = val / 100000;
    return `₹${Number.isInteger(lk) ? lk : lk.toFixed(1)} Lakhs`;
  }
  return formatINR(val);
}

export function isBumperDraw(draw?: any): boolean {
  if (!draw) return false;
  return /^BR-/i.test(draw.draw_number || '') || /BUMPER/i.test(draw.draw_name || '') || /bumper/i.test(draw.scheme_id || '');
}

export function resolveDrawPrizeAmounts(draw?: any, dateStr?: string) {
  const scheme = getSchemeForDateStr(draw?.draw_date || dateStr);
  const bumper = isBumperDraw(draw);
  const firstThirdItem = String(draw?.third_prize?.[0] || '').trim();
  const isLegacy4DigitThird = firstThirdItem.length === 4 && !bumper;

  if (bumper) {
    return {
      first: draw?.first_prize?.amount || 120000000,
      consolation: draw?.consolation_prize?.amount || 100000,
      second: draw?.second_prize?.[0]?.amount || 5000000,
      third: draw?.third_prize_amount || 500000,
      fourth: draw?.fourth_prize_amount || 300000,
      fifth: draw?.fifth_prize_amount || 200000,
      sixth: draw?.sixth_prize_amount || 5000,
      seventh: draw?.seventh_prize_amount || 2000,
      eighth: draw?.eighth_prize_amount || 1000,
      ninth: draw?.ninth_prize_amount || 500,
      isBumper: true,
      isLegacy4DigitThird: false
    };
  }

  if (isLegacy4DigitThird) {
    return {
      first: draw?.first_prize?.amount || 7500000,
      consolation: draw?.consolation_prize?.amount || 8000,
      second: draw?.second_prize?.[0]?.amount || 500000,
      third: draw?.third_prize_amount || 5000,
      fourth: draw?.fourth_prize_amount || 2000,
      fifth: draw?.fifth_prize_amount || 1000,
      sixth: draw?.sixth_prize_amount || 500,
      seventh: draw?.seventh_prize_amount || 200,
      eighth: draw?.eighth_prize_amount || 100,
      ninth: draw?.ninth_prize_amount || 100,
      isBumper: false,
      isLegacy4DigitThird: true
    };
  }

  return {
    first: draw?.first_prize?.amount || scheme.firstPrize,
    consolation: draw?.consolation_prize?.amount || scheme.consolationPrize,
    second: draw?.second_prize?.[0]?.amount || scheme.secondPrize,
    third: draw?.third_prize_amount || scheme.thirdPrize,
    fourth: draw?.fourth_prize_amount || scheme.fourthPrize,
    fifth: draw?.fifth_prize_amount || scheme.fifthPrize,
    sixth: draw?.sixth_prize_amount || scheme.sixthPrize,
    seventh: draw?.seventh_prize_amount || scheme.seventhPrize,
    eighth: draw?.eighth_prize_amount || scheme.eighthPrize,
    ninth: draw?.ninth_prize_amount || scheme.ninthPrize,
    isBumper: false,
    isLegacy4DigitThird: false
  };
}
