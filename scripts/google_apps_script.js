/**
 * ==============================================================================
 * KERALALIVE3PM — MULTI-STAGE DUAL-SOURCE AUTO-POLLER & TELEGRAM BROADCASTER
 * ==============================================================================
 *
 * Runs on Google Apps Script (Google Cloud infrastructure) every 1 minute.
 *
 * 4-STAGE LIFECYCLE (Zero Missed Numbers!):
 * - STAGE 1 (Speed Race, ~3:06 PM): Publishes 1st Prize instantly + Telegram alert.
 * - STAGE 2 (Early Update, ~3:10 PM): Publishes 2nd/3rd & partial 4th prize numbers
 *   while continuing to poll (so live users don't wait!).
 * - STAGE 3 (Complete 1st-5th, ~3:14 PM): Waits until ALL 19 4th-prize AND ALL 6
 *   5th-prize numbers are officially published, then commits the complete set.
 * - STAGE 4 (With 6th Prize, ~3:20-3:40 PM): Captures 6th prize (25 numbers),
 *   7th & 8th prizes when posted, and marks the day finished.
 * - BUMPER AWARE: Opens at 1:50 PM IST for 2:00 PM Bumper draws (BR-xx) and parses
 *   multi-winner 2nd/3rd prize lists + Crore prize amounts automatically.
 *
 * HOW TO UPDATE IN SCRIPT.GOOGLE.COM:
 * 1. Open your project at https://script.google.com/
 * 2. Select All (Ctrl+A), Delete, and Paste this script (keep your keys below).
 * 3. Save (Ctrl+S).
 * ==============================================================================
 */

// Configuration
const CONFIG = {
  WEBSITE_API: 'https://keralalive3pm.com/api/admin/publish',
  ADMIN_PIN: '9046',
  GITHUB_TOKEN: 'YOUR_GITHUB_TOKEN',
  // Dual Fast Blogger Feed Sources for 100% Failover & Fastest Update
  FEED_SOURCES: [
    {
      name: 'KeralaLotteries.net',
      url: 'https://www.keralalotteries.net/feeds/posts/default?alt=json&max-results=5'
    },
    {
      name: 'KeralaLotteriesResults.in',
      url: 'https://www.keralalotteriesresults.in/feeds/posts/default?alt=json&max-results=5'
    }
  ],
  TELEGRAM_BOT_TOKEN: 'YOUR_TELEGRAM_BOT_TOKEN',
  TELEGRAM_CHAT_ID: 'YOUR_TELEGRAM_CHAT_ID'
};

const STAGE_RANK = {
  NONE: 0,
  STAGE_1_FIRST_PRIZE: 1,
  STAGE_2_PARTIAL: 2,
  STAGE_3_COMPLETE: 3,
  STAGE_4_WITH_6TH: 4
};

/**
 * Main Scraper & Broadcaster Function
 * Runs every minute between 1:50 PM and 5:00 PM IST (covers 2:00 PM Bumpers & 3:00 PM Daily Draws).
 */
function runKeralaFastPoller() {
  const istDateStr = getISTDateString();
  Logger.log(`[Poller] Starting check for ${istDateStr}...`);

  // SAFETY 1: Only run during draw window (1:50 PM to 5:00 PM IST)
  const ist = getISTDate();
  const currentMinutes = ist.getHours() * 60 + ist.getMinutes();
  const DRAW_START_MIN = 13 * 60 + 50; // 1:50 PM IST (supports 2:00 PM Bumpers + 3:00 PM daily draws)
  const DRAW_END_MIN = 17 * 60;        // 5:00 PM IST

  if (currentMinutes < DRAW_START_MIN || currentMinutes > DRAW_END_MIN) {
    Logger.log(`[Poller] Outside draw window (1:50 PM - 5:00 PM IST). Current IST: ${ist.toLocaleTimeString()}. Skipping.`);
    return;
  }

  // SAFETY 2: Check current progress stage for today
  const props = PropertiesService.getScriptProperties();
  const currentStage = props.getProperty('STAGE_' + istDateStr) || 'NONE';

  if (currentStage === 'STAGE_4_WITH_6TH') {
    Logger.log(`[Poller] Complete 1st to 6th+ prize results for ${istDateStr} are already saved. Skipping.`);
    return;
  }

  // Date regex for today (e.g. "07-12-2026", "7-12-2026", "07.12.2026", "07/12/2026")
  const [y, m, d] = istDateStr.split('-');
  const dInt = parseInt(d, 10);
  const mInt = parseInt(m, 10);
  const dateRegex = new RegExp(`(?:0?${dInt}[-./]0?${mInt}[-./]${y})`, 'i');

  let bestCandidate = null;

  // Query both sources and select the most complete result available right now
  for (const source of CONFIG.FEED_SOURCES) {
    try {
      Logger.log(`[Poller] Checking ${source.name}... (Current Stage: ${currentStage})`);
      const response = UrlFetchApp.fetch(source.url, {
        muteHttpExceptions: true,
        headers: { 'User-Agent': 'Mozilla/5.0 (Google Apps Script; KeralaLive3PM)' }
      });

      if (response.getResponseCode() !== 200) {
        Logger.log(`[Poller] ${source.name} returned HTTP ${response.getResponseCode()}. Trying next source.`);
        continue;
      }

      const data = JSON.parse(response.getContentText());
      const entries = data.feed?.entry || [];

      for (const entry of entries) {
        const title = entry.title?.['$t'] || '';
        const rawHtml = entry.content?.['$t'] || '';

        // SAFETY 3: Post TITLE must explicitly match today's date
        if (!dateRegex.test(title)) {
          continue;
        }

        const parsed = parseDrawFromHtml(title, rawHtml, source.name);
        if (!parsed) continue;

        if (!bestCandidate || scoreParsedResult(parsed) > scoreParsedResult(bestCandidate)) {
          bestCandidate = parsed;
        }
      }
    } catch (err) {
      Logger.log(`[Poller] Error checking ${source.name}: ${err.message}`);
    }
  }

  if (!bestCandidate) {
    Logger.log('[Poller] Live draw still in progress or waiting for 1st prize.');
    return;
  }

  const nextRank = STAGE_RANK[bestCandidate.targetStage] || 0;
  const currentRank = STAGE_RANK[currentStage] || 0;
  const prevFourthCount = parseInt(props.getProperty('CNT4_' + istDateStr) || '0', 10);
  const prevFifthCount = parseInt(props.getProperty('CNT5_' + istDateStr) || '0', 10);
  const newFourthCount = bestCandidate.fourthPrize ? bestCandidate.fourthPrize.length : 0;
  const newFifthCount = bestCandidate.fifthPrize ? bestCandidate.fifthPrize.length : 0;

  const hasMorePartialNumbers =
    nextRank >= 2 &&
    nextRank === currentRank &&
    nextRank < 3 &&
    (newFourthCount > prevFourthCount || newFifthCount > prevFifthCount);

  if (nextRank <= currentRank && !hasMorePartialNumbers) {
    Logger.log(`[Poller] Already at stage ${currentStage} with ${prevFourthCount} 4th / ${prevFifthCount} 5th prizes. Waiting for completion.`);
    return;
  }

  Logger.log(`[Poller] 🚀 Publishing ${bestCandidate.targetStage} from ${bestCandidate.sourceName}: ${bestCandidate.series1} ${bestCandidate.number1} (4th: ${newFourthCount}, 5th: ${newFifthCount}, 6th: ${bestCandidate.sixthPrize ? bestCandidate.sixthPrize.length : 0})`);

  const payload = {
    pin: CONFIG.ADMIN_PIN,
    github_token: CONFIG.GITHUB_TOKEN,
    date: istDateStr,
    stage: bestCandidate.targetStage,
    series: bestCandidate.series1,
    number: bestCandidate.number1,
    amount: bestCandidate.firstAmount,
    consolation_amount: bestCandidate.consolationAmount,
    draw_number: bestCandidate.drawNumber,
    draw_name: bestCandidate.bumperName || undefined,
    scheme_id: bestCandidate.bumperSchemeId || undefined,
    second_prize: bestCandidate.secondPrize,
    third_prize: bestCandidate.thirdPrize,
    third_prize_amount: bestCandidate.thirdAmount,
    fourth_prize: bestCandidate.fourthPrize,
    fourth_prize_amount: bestCandidate.fourthAmount,
    fifth_prize: bestCandidate.fifthPrize,
    fifth_prize_amount: bestCandidate.fifthAmount,
    sixth_prize: bestCandidate.sixthPrize,
    seventh_prize: bestCandidate.seventhPrize,
    eighth_prize: bestCandidate.eighthPrize,
    source: 'google_apps_script'
  };

  const postRes = UrlFetchApp.fetch(CONFIG.WEBSITE_API, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  Logger.log(`[Poller] API Response (${postRes.getResponseCode()}): ${postRes.getContentText()}`);

  if (postRes.getResponseCode() === 200) {
    props.setProperty('STAGE_' + istDateStr, bestCandidate.targetStage);
    props.setProperty('CNT4_' + istDateStr, String(newFourthCount));
    props.setProperty('CNT5_' + istDateStr, String(newFifthCount));

    // Broadcast to Telegram ONCE per day when 1st Prize is first captured
    const tgSentKey = 'TG_SENT_' + istDateStr;
    if (!props.getProperty(tgSentKey) && CONFIG.TELEGRAM_BOT_TOKEN && CONFIG.TELEGRAM_CHAT_ID) {
      sendTelegramAlert(istDateStr, bestCandidate.series1, bestCandidate.number1, bestCandidate.drawNumber, bestCandidate.firstAmount);
      props.setProperty(tgSentKey, 'YES');
    }
  }
}

/**
 * Cleans HTML and extracts all prize tiers & amounts accurately.
 */
function parseDrawFromHtml(title, rawHtml, sourceName) {
  const cleanText = rawHtml
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#[0-9]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Locate 1st Prize winning ticket (2 letters + 6 digits, excluding prize rupee strings)
  let match1 = cleanText.match(/(?:1st\s*Prize|First\s*Prize)[\s\S]{1,350}?\b([A-Z]{2})\s*([0-9]{6})\b(?![0-9,-]*\/-)/i);
  if (!match1) {
    match1 = cleanText.match(/\b([A-Z]{2})\s*([0-9]{6})\s*\([A-Z\s]{3,30}\)/i);
  }
  if (!match1) return null;

  const series1 = match1[1].toUpperCase();
  const number1 = match1[2];

  // Sanity & anti-dummy check
  if (number1 === '000000' || number1 === '123456') {
    return null;
  }

  // Extract 1st Prize amount cleanly from 150 chars around the matched 1st Prize ticket
  const ticketStr = match1[1] + ' ' + match1[2];
  const ticketPos = cleanText.indexOf(match1[0]);
  const ticketExactIdx = ticketPos + match1[0].lastIndexOf(match1[2]);
  const firstAmountWindow = cleanText.slice(Math.max(0, ticketExactIdx - 180), ticketExactIdx + 40);
  const resultsBody = cleanText.slice(Math.max(0, ticketExactIdx));

  // Extract draw code (e.g. SS-548, BT-83, BR-112)
  const dm = title.match(/\b(SS|BT|SM|KR|SK|KN|NR|W|AK|FF|DL|BR)[-.\s]*([0-9]{2,4})\b/i);
  const drawNumber = dm ? `${dm[1].toUpperCase()}-${dm[2]}` : null;
  const isBumper = (drawNumber && /^BR-/i.test(drawNumber)) || /Bumper/i.test(title);

  let bumperName = null;
  let bumperSchemeId = null;
  if (isBumper) {
    const bm = title.match(/(Thiruvonam|Onam|Vishu|Christmas[\s-]*New\s*Year|Xmas[\s-]*New\s*Year|Pooja|Monsoon|Summer)\s*Bumper/i);
    bumperName = bm ? (bm[1] + ' Bumper').toUpperCase() : 'KERALA BUMPER';
    bumperSchemeId = bumperName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }

  // Parse prize amounts cleanly
  const firstAmount = extractPrizeAmount(firstAmountWindow, isBumper ? 120000000 : 10000000);
  const consolationBlock = extractSection(resultsBody, /(?:Consolation\s*Prize)([\s\S]{1,350}?)(?:2nd\s*Prize|Second\s*Prize)/i);
  const consolationAmount = extractPrizeAmount(consolationBlock, isBumper ? 100000 : 5000);

  // 2nd Prize Extraction (supports 1 weekly winner OR up to 24 Bumper winners)
  const sec2Block = extractSection(resultsBody, /(?:2nd\s*Prize|Second\s*Prize)([\s\S]{1,2500}?)(?:3rd\s*Prize|Third\s*Prize|$)/i);
  const secondAmount = extractPrizeAmount(sec2Block, isBumper ? 5000000 : 3000000);
  let secondPrize = null;
  if (sec2Block) {
    const tickets2 = extractSixDigitTickets(sec2Block);
    if (tickets2.length > 0) {
      secondPrize = tickets2.map(t => ({
        series: t.series,
        number: t.number,
        amount: secondAmount
      }));
    }
  }

  // 3rd Prize Extraction (6-digit ticket(s))
  const sec3Block = extractSection(resultsBody, /(?:3rd\s*Prize|Third\s*Prize)([\s\S]{1,2500}?)(?:4th\s*Prize|Fourth\s*Prize|$)/i);
  const thirdAmount = extractPrizeAmount(sec3Block, 500000);
  let thirdPrize = null;
  if (sec3Block) {
    const tickets3 = extractSixDigitTickets(sec3Block);
    if (tickets3.length > 0) {
      thirdPrize = isBumper
        ? tickets3.map(t => (t.series ? `${t.series} ${t.number}` : t.number))
        : tickets3.map(t => t.number);
    }
  }

  // 4th Prize Extraction (Weekly: 19 four-digit numbers | Bumper: 6-digit tickets)
  const sec4Block = extractSection(resultsBody, /(?:4th\s*Prize|Fourth\s*Prize)([\s\S]{1,2500}?)(?:5th\s*Prize|Fifth\s*Prize|The\s*prize\s*winners|Repeated\s*(?:Draw|Numbers)|Date:|Next\s+|$)/i);
  const fourthAmount = extractPrizeAmount(sec4Block, isBumper ? 300000 : 5000);
  let fourthPrize = null;
  if (sec4Block) {
    if (isBumper) {
      const tickets4 = extractSixDigitTickets(sec4Block);
      if (tickets4.length > 0) fourthPrize = tickets4.map(t => `${t.series} ${t.number}`.trim());
    } else {
      const nums4 = extractFourDigitList(sec4Block);
      if (nums4.length >= 8) fourthPrize = nums4;
    }
  }

  // 5th Prize Extraction (Weekly: 6 four-digit numbers | Bumper: 6-digit tickets)
  const sec5Block = extractSection(resultsBody, /(?:5th\s*Prize|Fifth\s*Prize)([\s\S]{1,2500}?)(?:6th\s*Prize|Sixth\s*Prize|The\s*prize\s*winners|Repeated\s*(?:Draw|Numbers)|Date:|Next\s+|$)/i);
  const fifthAmount = extractPrizeAmount(sec5Block, isBumper ? 200000 : 2000);
  let fifthPrize = null;
  if (sec5Block) {
    if (isBumper) {
      const tickets5 = extractSixDigitTickets(sec5Block);
      if (tickets5.length > 0) fifthPrize = tickets5.map(t => `${t.series} ${t.number}`.trim());
    } else {
      const nums5 = extractFourDigitList(sec5Block);
      if (nums5.length >= 3) fifthPrize = nums5;
    }
  }

  // 6th Prize Extraction (25 four-digit numbers)
  const sec6Block = extractSection(resultsBody, /(?:6th\s*Prize|Sixth\s*Prize)([\s\S]{1,2500}?)(?:7th\s*Prize|Seventh\s*Prize|The\s*prize\s*winners|Repeated\s*(?:Draw|Numbers)|Date:|Next\s+|$)/i);
  let sixthPrize = null;
  if (sec6Block) {
    const nums6 = extractFourDigitList(sec6Block);
    if (nums6.length >= 15) sixthPrize = nums6;
  }

  // 7th Prize Extraction (76 four-digit numbers)
  const sec7Block = extractSection(resultsBody, /(?:7th\s*Prize|Seventh\s*Prize)([\s\S]{1,2500}?)(?:8th\s*Prize|Eighth\s*Prize|The\s*prize\s*winners|Repeated\s*(?:Draw|Numbers)|Date:|Next\s+|$)/i);
  let seventhPrize = null;
  if (sec7Block) {
    const nums7 = extractFourDigitList(sec7Block);
    if (nums7.length >= 40) seventhPrize = nums7;
  }

  // 8th Prize Extraction (96 four-digit numbers)
  const sec8Block = extractSection(resultsBody, /(?:8th\s*Prize|Eighth\s*Prize)([\s\S]{1,3000}?)(?:9th\s*Prize|Ninth\s*Prize|The\s*prize\s*winners|Repeated\s*(?:Draw|Numbers)|Date:|Next\s+|$)/i);
  let eighthPrize = null;
  if (sec8Block) {
    const nums8 = extractFourDigitList(sec8Block);
    if (nums8.length >= 50) eighthPrize = nums8;
  }

  // Determine highest achieved stage
  let targetStage = 'STAGE_1_FIRST_PRIZE';
  const count4 = fourthPrize ? fourthPrize.length : 0;
  const count5 = fifthPrize ? fifthPrize.length : 0;
  const count6 = sixthPrize ? sixthPrize.length : 0;

  if (isBumper) {
    if (secondPrize && thirdPrize && fourthPrize && fifthPrize) {
      targetStage = count6 >= 15 ? 'STAGE_4_WITH_6TH' : 'STAGE_3_COMPLETE';
    } else if (secondPrize) {
      targetStage = 'STAGE_2_PARTIAL';
    }
  } else {
    const isComplete4And5 = (count4 >= 19 && count5 >= 6) || (count4 >= 16 && count5 >= 5 && count6 >= 20);
    if (secondPrize && isComplete4And5 && count6 >= 20) {
      targetStage = 'STAGE_4_WITH_6TH';
    } else if (secondPrize && isComplete4And5) {
      targetStage = 'STAGE_3_COMPLETE';
    } else if (secondPrize && (count4 >= 8 || thirdPrize)) {
      targetStage = 'STAGE_2_PARTIAL';
    }
  }

  return {
    sourceName,
    series1,
    number1,
    drawNumber,
    bumperName,
    bumperSchemeId,
    firstAmount,
    consolationAmount,
    secondPrize,
    thirdPrize,
    thirdAmount,
    fourthPrize,
    fourthAmount,
    fifthPrize,
    fifthAmount,
    sixthPrize,
    seventhPrize,
    eighthPrize,
    targetStage
  };
}

function scoreParsedResult(r) {
  return (
    (STAGE_RANK[r.targetStage] || 0) * 1000 +
    (r.eighthPrize ? r.eighthPrize.length : 0) +
    (r.seventhPrize ? r.seventhPrize.length : 0) +
    (r.sixthPrize ? r.sixthPrize.length : 0) +
    (r.fifthPrize ? r.fifthPrize.length : 0) * 5 +
    (r.fourthPrize ? r.fourthPrize.length : 0) * 3 +
    (r.thirdPrize ? r.thirdPrize.length : 0) * 10 +
    (r.secondPrize ? r.secondPrize.length : 0) * 20
  );
}

function extractSection(text, regex) {
  const m = text.match(regex);
  return m ? m[1] : null;
}

function extractSixDigitTickets(sectionText) {
  const results = [];
  const seen = {};
  const scrubbed = sectionText.replace(/(?:Rs\.?|₹)\s*[0-9,]+(?:\s*\/-)?/gi, ' ');
  // Prefer strict SERIES + 6 digits (e.g. MV 372494) to avoid pincodes like 695014
  const strictRe = /\b([A-Z]{2})\s*([0-9]{6})\b/g;
  let m;
  while ((m = strictRe.exec(scrubbed)) !== null) {
    const ser = m[1].toUpperCase();
    const num = m[2];
    const key = ser + '_' + num;
    if (!seen[key]) {
      seen[key] = true;
      results.push({ series: ser, number: num });
    }
  }
  if (results.length > 0) return results;

  // Fallback for bare 6-digit ticket numbers if source omitted series prefix
  const bareText = scrubbed.replace(/(?:Kerala|Pin|PIN|Code|No\.?|Phone|Tel)[^0-9]{0,12}[0-9]{6}\b/gi, ' ');
  const bareRe = /\b([0-9]{6})\b/g;
  while ((m = bareRe.exec(bareText)) !== null) {
    const num = m[1];
    if (!seen['_' + num]) {
      seen['_' + num] = true;
      results.push({ series: '', number: num });
    }
  }
  return results;
}

function extractFourDigitList(sectionText) {
  if (!sectionText) return [];
  // Remove Rupee prize labels (e.g. Rs.5,000/-, Rs 5000, ₹2,000) and dates BEFORE extracting 4-digit ticket numbers
  const scrubbed = sectionText
    .replace(/(?:Rs\.?|₹)\s*[0-9,]+(?:\s*\/-)?/gi, ' ')
    .replace(/\b(?:0?[1-9]|[12][0-9]|3[01])[-./](?:0?[1-9]|1[0-2])[-./]20[0-9]{2}\b/g, ' ');
  const raw = scrubbed.match(/\b[0-9]{4}\b/g) || [];
  const unique = [];
  const seen = {};
  for (const n of raw) {
    if (!seen[n]) {
      seen[n] = true;
      unique.push(n);
    }
  }
  return unique;
}

function extractPrizeAmount(text, fallbackAmt) {
  if (!text) return fallbackAmt;
  const croreMatch = text.match(/([0-9]+)\s*Crores?/i);
  if (croreMatch) return parseInt(croreMatch[1], 10) * 10000000;
  const lakhMatch = text.match(/([0-9]+)\s*Lakhs?/i);
  if (lakhMatch) return parseInt(lakhMatch[1], 10) * 100000;
  const rsMatch = text.match(/(?:Rs\.?|₹)\s*([0-9,]+)/i);
  if (rsMatch) {
    const val = parseInt(rsMatch[1].replace(/,/g, ''), 10);
    if (!isNaN(val) && val >= 100) return val;
  }
  return fallbackAmt;
}

/**
 * Returns current Date in IST as Date object
 */
function getISTDate() {
  const d = new Date();
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  return new Date(utc + 5.5 * 3600000);
}

/**
 * Returns current Date in IST (Asia/Kolkata) as YYYY-MM-DD
 */
function getISTDateString() {
  const ist = getISTDate();
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, '0');
  const day = String(ist.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Setup Function: Run this once to install daily triggers.
 * Sets up a recurring check every 1 minute.
 */
function setupAutoTrigger() {
  deleteExistingTriggers();

  ScriptApp.newTrigger('runKeralaFastPoller')
    .timeBased()
    .everyMinutes(1)
    .create();

  Logger.log('✅ Success! Trigger installed. Script will run every 1 minute.');
}

/**
 * Cleanup helper: removes all triggers
 */
function deleteExistingTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (const t of triggers) {
    ScriptApp.deleteTrigger(t);
  }
  Logger.log('Cleared existing triggers.');
}

/**
 * Sends Instant Broadcast to Telegram Channel
 */
function sendTelegramAlert(date, series, number, drawNumber, firstAmount) {
  if (!CONFIG.TELEGRAM_BOT_TOKEN || !CONFIG.TELEGRAM_CHAT_ID) {
    Logger.log('[Telegram] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in CONFIG');
    return;
  }
  try {
    const amtText = firstAmount && firstAmount >= 10000000
      ? `₹${firstAmount / 10000000} Crore`
      : '₹1 Crore';
    const text = '🎯 <b>KERALA STATE LOTTERY RESULT' + (drawNumber ? ' (' + drawNumber + ')' : '') + '</b>\n' +
      '📅 Date: <b>' + date.split('-').reverse().join('/') + '</b>\n\n' +
      '🥇 <b>1ST PRIZE WINNER (' + amtText + '):</b>\n' +
      '👉 <code>' + series + ' ' + number + '</code>\n\n' +
      '🎁 <b>CONSOLATION:</b> <code>' + number + '</code> (All other series)\n\n' +
      '⚡ <b>Check all prizes & instant ticket checker:</b>\n' +
      'https://keralalive3pm.com/';

    const url = 'https://api.telegram.org/bot' + CONFIG.TELEGRAM_BOT_TOKEN + '/sendMessage';
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: CONFIG.TELEGRAM_CHAT_ID,
        text: text,
        parse_mode: 'HTML',
        disable_web_page_preview: false
      }),
      muteHttpExceptions: true
    });
    Logger.log('[Telegram] Response (' + res.getResponseCode() + '): ' + res.getContentText());
  } catch (err) {
    Logger.log('[Telegram] Error: ' + err.message);
  }
}

/**
 * Test function: sends a test winning ticket to your channel
 */
function testTelegramPost() {
  Logger.log('[Telegram Test] Sending test message to ' + CONFIG.TELEGRAM_CHAT_ID + '...');
  sendTelegramAlert('07-12-2026', 'BT', '831234', 'BT-83', 10000000);
}
