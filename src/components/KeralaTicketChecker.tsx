import { useState, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { cleanTicketNumber, formatINR, formatPrizeShort, resolveDrawPrizeAmounts } from '../lib/kerala-utils';
import type { KeralaPrizeData } from './LiveKeralaResults';
import defaultDrawsData from '../data/kerala_draws.json';

const fallbackDraws = defaultDrawsData as unknown as Record<string, KeralaPrizeData>;

interface Props {
  draws?: Record<string, KeralaPrizeData>;
}

export default function KeralaTicketChecker({ draws = fallbackDraws }: Props) {
  const effectiveDraws = draws || fallbackDraws;
  const datesList = useMemo(() => Object.keys(effectiveDraws), [effectiveDraws]);
  const [ticketInput, setTicketInput] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(datesList[0] || '');
  const [checkResult, setCheckResult] = useState<{
    checked: boolean;
    won: boolean;
    prizeRank?: string;
    prizeAmount?: number;
    matchedNumber?: string;
    message?: string;
  } | null>(null);

  const activeDraw = effectiveDraws[selectedDate];

  const matchListEntry = (list: string[] | undefined, full: string, num: string, series: string, last4: string) => {
    if (!list || list.length === 0) return null;
    for (const raw of list) {
      const item = String(raw).trim().toUpperCase();
      if (item.length === 4) {
        if (item === last4) return item;
      } else if (/^[A-Z]{1,3}\s+[0-9]{6}$/.test(item)) {
        const [itemSer, itemNum] = item.split(/\s+/);
        if (itemNum === num && (!series || series === itemSer)) return item;
      } else {
        if (item.replace(/\s+/g, '') === num) return item;
      }
    }
    return null;
  };

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketInput.trim() || !activeDraw) return;

    const parsed = cleanTicketNumber(ticketInput);
    const num = parsed.number;
    const series = parsed.series;
    const last4 = num.slice(-4);
    const prizeAmts = resolveDrawPrizeAmounts(activeDraw, selectedDate);

    // 1. Check 1st Prize
    if (activeDraw.first_prize) {
      const fpNum = activeDraw.first_prize.number;
      const fpSeries = activeDraw.first_prize.series;

      // Exact Match
      if (fpNum === num && (!series || fpSeries === series)) {
        confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
        setCheckResult({
          checked: true,
          won: true,
          prizeRank: '1st Prize (ഒന്നാം സമ്മാനം)',
          prizeAmount: prizeAmts.first,
          matchedNumber: `${fpSeries} ${fpNum}`,
          message: `🎉 Bumper Winner! 1st Prize ${formatPrizeShort(prizeAmts.first)}!`
        });
        return;
      }

      // Consolation Prize
      if (fpNum === num && series && fpSeries !== series) {
        confetti({ particleCount: 80, spread: 60 });
        setCheckResult({
          checked: true,
          won: true,
          prizeRank: 'Consolation Prize (സമാശ്വാസ സമ്മാനം)',
          prizeAmount: prizeAmts.consolation,
          matchedNumber: `${series} ${num}`,
          message: `🎉 Congratulations! You won the Consolation Prize ${formatINR(prizeAmts.consolation)}!`
        });
        return;
      }
    }

    // 2. Check 2nd Prize
    if (activeDraw.second_prize) {
      for (const sp of activeDraw.second_prize) {
        const spSeries = (sp.series || '').toUpperCase();
        if (sp.number === num && (!spSeries || !series || spSeries === series)) {
          confetti({ particleCount: 100, spread: 70 });
          const matched = spSeries ? `${spSeries} ${sp.number}` : sp.number;
          setCheckResult({
            checked: true,
            won: true,
            prizeRank: '2nd Prize (രണ്ടാം സമ്മാനം)',
            prizeAmount: sp.amount || prizeAmts.second,
            matchedNumber: matched,
            message: !series && spSeries
              ? `🎉 Number matched 2nd Prize (${matched})! Confirm series ${spSeries} on your ticket.`
              : `🎉 Congratulations! You won the 2nd Prize ${formatPrizeShort(sp.amount || prizeAmts.second)}!`
          });
          return;
        }
      }
    }

    // 3. Check 3rd Prize (Full 6-digit in current schemes / 4-digit in legacy)
    const hit3 = matchListEntry(activeDraw.third_prize, parsed.full, num, series, last4);
    if (hit3) {
      confetti({ particleCount: 70, spread: 60 });
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '3rd Prize (മൂന്നാം സമ്മാനം)',
        prizeAmount: prizeAmts.third,
        matchedNumber: hit3,
        message: `🎉 Congratulations! You won the 3rd Prize ${formatINR(prizeAmts.third)}!`
      });
      return;
    }

    // 4. Check 4th Prize
    const hit4 = matchListEntry(activeDraw.fourth_prize, parsed.full, num, series, last4);
    if (hit4) {
      confetti({ particleCount: 40 });
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '4th Prize (നാലാം സമ്മാനം)',
        prizeAmount: prizeAmts.fourth,
        matchedNumber: hit4,
        message: `🎉 Congratulations! You won the 4th Prize ${formatINR(prizeAmts.fourth)}!`
      });
      return;
    }

    // 5. Check 5th Prize
    const hit5 = matchListEntry(activeDraw.fifth_prize, parsed.full, num, series, last4);
    if (hit5) {
      confetti({ particleCount: 30 });
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '5th Prize (അഞ്ചാം സമ്മാനം)',
        prizeAmount: prizeAmts.fifth,
        matchedNumber: hit5,
        message: `🎉 Congratulations! You won the 5th Prize ${formatINR(prizeAmts.fifth)}!`
      });
      return;
    }

    // 6. Check 6th Prize
    if (activeDraw.sixth_prize?.includes(last4)) {
      confetti({ particleCount: 20 });
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '6th Prize (ആറാം സമ്മാനം)',
        prizeAmount: prizeAmts.sixth,
        matchedNumber: last4,
        message: `🎉 Congratulations! You won the 6th Prize ${formatINR(prizeAmts.sixth)}!`
      });
      return;
    }

    // 7. Check 7th Prize
    if (activeDraw.seventh_prize?.includes(last4)) {
      confetti({ particleCount: 15 });
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '7th Prize (ഏഴാം സമ്മാനം)',
        prizeAmount: prizeAmts.seventh,
        matchedNumber: last4,
        message: `🎉 Congratulations! You won the 7th Prize ${formatINR(prizeAmts.seventh)}!`
      });
      return;
    }

    // 8. Check 8th Prize
    if (activeDraw.eighth_prize?.includes(last4)) {
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '8th Prize (എട്ടാം സമ്മാനം)',
        prizeAmount: prizeAmts.eighth,
        matchedNumber: last4,
        message: `🎉 You won the 8th Prize ${formatINR(prizeAmts.eighth)}!`
      });
      return;
    }

    // 9. Check 9th Prize
    if (activeDraw.ninth_prize?.includes(last4)) {
      setCheckResult({
        checked: true,
        won: true,
        prizeRank: '9th Prize (ഒമ്പതാം സമ്മാനം)',
        prizeAmount: prizeAmts.ninth,
        matchedNumber: last4,
        message: `🎉 You won the 9th Prize ${formatINR(prizeAmts.ninth)}!`
      });
      return;
    }

    // Not Won
    setCheckResult({
      checked: true,
      won: false,
      message: 'No prize matched for this ticket. Better luck in the next 3:00 PM draw!'
    });
  };

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-3.5 sm:p-5 shadow-sm space-y-3 sm:space-y-4 overflow-hidden w-full">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
        <span className="text-xl shrink-0">🎟️</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-black text-sm sm:text-base text-slate-900 leading-tight">
            Kerala Lottery Ticket Checker • ടിക്കറ്റ് പരിശോധിക്കുക
          </h3>
          <p className="text-[11px] text-slate-500">
            Check your 6-digit ticket number against all prize tiers
          </p>
        </div>
      </div>

      <form onSubmit={handleCheck} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          
          {/* Date Selector */}
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Draw Date
            </label>
            <select
              value={selectedDate}
              onChange={(e) => { setSelectedDate(e.target.value); setCheckResult(null); }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 text-xs font-bold text-slate-900"
            >
              {datesList.map(d => (
                <option key={d} value={d}>
                  {d.split('-').reverse().join('/')} ({draws[d]?.draw_name || 'Draw'})
                </option>
              ))}
            </select>
          </div>

          {/* Ticket Input */}
          <div className="sm:col-span-2">
            <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Ticket Number (e.g. WN 845192 or 845192)
            </label>
            <div className="flex gap-1.5 sm:gap-2 w-full">
              <input
                type="text"
                value={ticketInput}
                onChange={(e) => setTicketInput(e.target.value.toUpperCase())}
                placeholder="Enter 6-digit number..."
                maxLength={9}
                className="min-w-0 flex-1 bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 text-xs sm:text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none uppercase placeholder:text-slate-400 placeholder:text-xs"
              />
              <button
                type="submit"
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl shadow-xs transition-transform active:scale-95 shrink-0 whitespace-nowrap"
              >
                Check
              </button>
            </div>
          </div>

        </div>
      </form>

      {/* Result Display Banner */}
      {checkResult && (
        <div className={`p-4 rounded-2xl border text-center animate-in fade-in duration-200 ${
          checkResult.won
            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 shadow-inner'
            : 'bg-slate-50 border-slate-200 text-slate-700'
        }`}>
          {checkResult.won ? (
            <div className="space-y-1">
              <span className="inline-block text-2xl">🏆</span>
              <h4 className="font-black text-base sm:text-lg text-emerald-900">
                {checkResult.prizeRank}
              </h4>
              <div className="font-mono font-black text-2xl sm:text-3xl text-emerald-800">
                {formatINR(checkResult.prizeAmount || 0)}
              </div>
              <p className="text-xs font-bold text-emerald-700">
                {checkResult.message}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <span className="inline-block text-xl">ℹ️</span>
              <p className="text-xs font-bold text-slate-700">
                {checkResult.message}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
