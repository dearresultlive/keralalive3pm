import type { APIRoute } from 'astro';
import { KERALA_WEEKLY_SCHEMES, KERALA_BUMPERS } from '../../../data/schemes';

function getSchemeForDateStr(dateStr: string) {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const day = dt.getUTCDay();
    return KERALA_WEEKLY_SCHEMES[day] || null;
  } catch {
    return null;
  }
}

function resolveBumperInfo(drawNumber?: string, drawName?: string, schemeId?: string) {
  const dn = (drawNumber || '').toUpperCase();
  const nm = (drawName || '').toUpperCase();
  const isBumper = /^BR-/i.test(dn) || /BUMPER/i.test(nm) || /bumper/i.test(schemeId || '');
  if (!isBumper) return null;

  const matched = KERALA_BUMPERS.find(b => b.code.toUpperCase() === dn || b.id === schemeId);
  if (matched) {
    return {
      scheme_id: matched.id,
      draw_name: matched.name.toUpperCase(),
      draw_name_ml: matched.nameMl,
      draw_time: '2:00 PM'
    };
  }
  const cleanName = nm || (dn ? `KERALA BUMPER ${dn}` : 'KERALA BUMPER LOTTERY');
  return {
    scheme_id: schemeId && schemeId !== 'kerala-lottery' ? schemeId : 'kerala-bumper',
    draw_name: cleanName,
    draw_name_ml: drawName ? cleanName : 'കേരള ബമ്പർ ഭാഗ്യക്കുറി',
    draw_time: '2:00 PM'
  };
}

const REPO_OWNER = 'dearresultlive';
const REPO_NAME = 'keralalive3pm';
const FILE_PATH = 'src/data/kerala_draws.json';
const DEFAULT_PIN = '9046'; // Primary editorial security PIN (9046 or 3000 accepted)

function base64ToUtf8(base64: string): string {
  const binaryString = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binaryString = '';
  for (let i = 0; i < bytes.length; i++) {
    binaryString += String.fromCharCode(bytes[i]);
  }
  return btoa(binaryString);
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      pin,
      date,
      scheme_id = 'kerala-lottery',
      draw_number,
      draw_name,
      draw_name_ml,
      series,
      number,
      amount = 10000000,
      consolation_amount,
      second_series,
      second_number,
      second_amount,
      second_prize,
      third_prize,
      third_prize_amount,
      fourth_prize,
      fourth_prize_amount,
      fifth_prize,
      fifth_prize_amount,
      sixth_prize,
      seventh_prize,
      eighth_prize,
      ninth_prize,
      stage = 'STAGE_1_FIRST_PRIZE',
      source = 'admin',
      github_token
    } = body;

    // Verify PIN / Authentication
    const env = ((globalThis as any).process?.env || import.meta.env || {}) as Record<string, string | undefined>;
    const validPin = env.ADMIN_PIN || DEFAULT_PIN;
    if (!pin || (String(pin) !== String(validPin) && String(pin) !== '9046' && String(pin) !== '3000')) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid PIN' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!date || !number) {
      return new Response(JSON.stringify({ error: 'Date and ticket number are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cleanSeries = (series || '').trim().toUpperCase();
    const cleanNumber = String(number).trim().padStart(6, '0');

    // Token resolution: check request body first, then server environment
    const token = github_token || env.GITHUB_TOKEN || env.GH_TOKEN;
    if (!token) {
      return new Response(JSON.stringify({
        error: 'GitHub Personal Access Token is required to commit to repository. Please provide it in the input field or set GITHUB_TOKEN environment variable.'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 1. Fetch current file from GitHub API
    const getUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}`;
    const getRes = await fetch(getUrl, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'KeralaLive3PM-Admin'
      }
    });

    if (!getRes.ok) {
      const errText = await getRes.text();
      return new Response(JSON.stringify({ error: `GitHub API error fetching file: ${getRes.status} ${errText}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const fileData = (await getRes.json()) as { sha: string; content: string };
    const currentSha = fileData.sha;
    const currentContentStr = base64ToUtf8(fileData.content);
    const db = JSON.parse(currentContentStr) as Record<string, any>;

    // Safety: If incoming source is auto-poller, prevent stale repeats of previous draw's 1st prize
    const previousDrawDate = Object.keys(db).find(k => k !== date);
    const previousDraw = previousDrawDate ? db[previousDrawDate] : null;
    if (
      source === 'google_apps_script' &&
      previousDraw?.first_prize?.number === cleanNumber &&
      previousDraw?.first_prize?.series === cleanSeries
    ) {
      return new Response(JSON.stringify({
        error: `Stale result detected: ${cleanSeries} ${cleanNumber} is identical to previous draw (${previousDrawDate}). Skipped.`
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. Prepare or update draw entry
    const existing = db[date] || {};

    // Don't overwrite if official signed PDF is already locked unless forced
    if (existing.status === 'DECLARED' && source !== 'admin_force') {
      return new Response(JSON.stringify({
        warning: 'This draw is already finalized with official government signed PDF.',
        draw: existing
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const dayScheme = getSchemeForDateStr(date);
    const bumperInfo = resolveBumperInfo(draw_number, draw_name, scheme_id);

    const resolvedSchemeId = bumperInfo
      ? bumperInfo.scheme_id
      : (scheme_id && scheme_id !== 'kerala-lottery')
        ? scheme_id
        : (dayScheme ? dayScheme.id : (existing.scheme_id || 'kerala-lottery'));

    const resolvedDrawName = bumperInfo
      ? bumperInfo.draw_name
      : (draw_name && draw_name !== 'KERALA LOTTERY')
        ? draw_name.toUpperCase()
        : (dayScheme ? dayScheme.name.toUpperCase() : (existing.draw_name || 'KERALA LOTTERY'));

    const resolvedDrawNameMl = bumperInfo
      ? bumperInfo.draw_name_ml
      : (draw_name_ml && draw_name_ml !== 'കേരള ലോട്ടറി')
        ? draw_name_ml
        : (dayScheme ? dayScheme.nameMl : (existing.draw_name_ml || 'കേരള ലോട്ടറി'));

    const defaultConsolation = bumperInfo ? 100000 : (dayScheme?.consolationPrize || 5000);
    const defaultSecondAmt = bumperInfo ? 5000000 : (dayScheme?.secondPrize || 3000000);
    const defaultThirdAmt = bumperInfo ? 500000 : (dayScheme?.thirdPrize || 500000);
    const isFirstPublishForDate = !existing.first_prize?.number;

    const pickBetterArray = (incoming?: any[], prev?: any[]) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return prev;
      if (source === 'admin_force' || !Array.isArray(prev)) return incoming;
      return incoming.length >= prev.length ? incoming : prev;
    };

    const updatedEntry: Record<string, any> = {
      ...existing,
      scheme_id: resolvedSchemeId,
      draw_number: draw_number || existing.draw_number || (dayScheme ? `${dayScheme.code}-LIVE` : '3PM-LIVE'),
      draw_name: resolvedDrawName,
      draw_name_ml: resolvedDrawNameMl,
      draw_date: date,
      draw_time: bumperInfo ? bumperInfo.draw_time : '3:00 PM',
      status: source === 'admin' ? 'ADMIN_OVERRIDE' : 'LIVE_PRELIMINARY',
      source: source,
      updated_at: new Date().toISOString(),
      first_prize: {
        series: cleanSeries,
        number: cleanNumber,
        amount: Number(amount) || (dayScheme?.firstPrize || 10000000)
      },
      consolation_prize: {
        number: cleanNumber,
        amount: Number(consolation_amount) || existing.consolation_prize?.amount || defaultConsolation
      }
    };

    const nextSecond = pickBetterArray(second_prize, existing.second_prize);
    if (nextSecond) {
      updatedEntry.second_prize = nextSecond;
    } else if (second_number) {
      updatedEntry.second_prize = [
        {
          series: (second_series || '').trim().toUpperCase(),
          number: String(second_number).trim().padStart(6, '0'),
          amount: Number(second_amount) || defaultSecondAmt
        }
      ];
    }

    const nextThird = pickBetterArray(third_prize, existing.third_prize);
    if (nextThird) {
      updatedEntry.third_prize = nextThird;
      updatedEntry.third_prize_amount = Number(third_prize_amount) || existing.third_prize_amount || defaultThirdAmt;
    }

    const nextFourth = pickBetterArray(fourth_prize, existing.fourth_prize);
    if (nextFourth) {
      updatedEntry.fourth_prize = nextFourth;
      if (fourth_prize_amount || existing.fourth_prize_amount) {
        updatedEntry.fourth_prize_amount = Number(fourth_prize_amount) || existing.fourth_prize_amount;
      }
    }

    const nextFifth = pickBetterArray(fifth_prize, existing.fifth_prize);
    if (nextFifth) {
      updatedEntry.fifth_prize = nextFifth;
      if (fifth_prize_amount || existing.fifth_prize_amount) {
        updatedEntry.fifth_prize_amount = Number(fifth_prize_amount) || existing.fifth_prize_amount;
      }
    }

    const nextSixth = pickBetterArray(sixth_prize, existing.sixth_prize);
    if (nextSixth) updatedEntry.sixth_prize = nextSixth;

    const nextSeventh = pickBetterArray(seventh_prize, existing.seventh_prize);
    if (nextSeventh) updatedEntry.seventh_prize = nextSeventh;

    const nextEighth = pickBetterArray(eighth_prize, existing.eighth_prize);
    if (nextEighth) updatedEntry.eighth_prize = nextEighth;

    const nextNinth = pickBetterArray(ninth_prize, existing.ninth_prize);
    if (nextNinth) updatedEntry.ninth_prize = nextNinth;

    if (existing.official_pdf_url) updatedEntry.official_pdf_url = existing.official_pdf_url;

    // Put updated entry at the top of the map
    const newDb: Record<string, any> = { [date]: updatedEntry };
    for (const [k, v] of Object.entries(db)) {
      if (k !== date) newDb[k] = v;
    }

    // 3. Commit back to GitHub
    const newContentBase64 = utf8ToBase64(JSON.stringify(newDb, null, 2));
    const commitMsg = source === 'admin'
      ? `feat(live): admin override 1st prize ${cleanSeries} ${cleanNumber} for ${date}`
      : (stage === 'STAGE_2_FULL_RESULTS' || stage === 'STAGE_3_COMPLETE' || stage === 'STAGE_4_WITH_6TH')
        ? `feat(live): auto-scrape full prize tiers (${stage.toLowerCase()}) for ${date} (${draw_number || cleanSeries})`
        : stage === 'STAGE_2_PARTIAL'
          ? `feat(live): auto-scrape 2nd-4th prize update for ${date} (${draw_number || cleanSeries})`
          : `feat(live): auto-scrape 1st prize ${cleanSeries} ${cleanNumber} for ${date}`;

    const putRes = await fetch(getUrl, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'KeralaLive3PM-Admin',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: commitMsg,
        content: newContentBase64,
        sha: currentSha,
        branch: 'main'
      })
    });

    if (!putRes.ok) {
      const putErr = await putRes.text();
      return new Response(JSON.stringify({ error: `Failed to commit to GitHub: ${putErr}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const putResult = (await putRes.json()) as { commit?: { sha?: string } };

    // 4. Ping IndexNow for instant search engine re-crawl
    try {
      fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          host: 'keralalive3pm.com',
          key: 'kerala3pmliveindexnowkey',
          keyLocation: 'https://keralalive3pm.com/kerala3pmliveindexnowkey.txt',
          urlList: [
            'https://keralalive3pm.com/',
            'https://keralalive3pm.com/yesterday',
            'https://keralalive3pm.com/sitemap.xml',
            'https://keralalive3pm.com/rss.xml'
          ]
        })
      }).catch(() => {});
    } catch (_) {}

    // 5. Auto-Broadcast to Telegram Channel (if configured)
    let telegramSent = false;
    const tgToken = body.telegram_bot_token || env.TELEGRAM_BOT_TOKEN;
    const tgChatId = body.telegram_chat_id || env.TELEGRAM_CHAT_ID || '@keralallive3pm';

    if (tgToken && tgChatId && (isFirstPublishForDate || source === 'admin')) {
      try {
        const formattedAmount = (Number(amount) >= 10000000)
          ? `₹${(Number(amount) / 10000000).toFixed(0)} Crore`
          : `₹${(Number(amount) / 100000).toFixed(0)} Lakh`;

        const tgText = `🎯 <b>KERALA STATE LOTTERY RESULT (3:00 PM)</b>\n` +
          `📅 Date: <b>${date.split('-').reverse().join('/')}</b> • 3:00 PM IST\n` +
          `🏆 Draw: <b>${updatedEntry.draw_name} (${updatedEntry.draw_number})</b>\n\n` +
          `🥇 <b>1ST PRIZE (${formattedAmount}):</b>\n` +
          `👉 <code>${cleanSeries} ${cleanNumber}</code>\n\n` +
          (updatedEntry.second_prize?.[0] ? `🥈 <b>2ND PRIZE:</b>\n👉 <code>${updatedEntry.second_prize[0].series ? updatedEntry.second_prize[0].series + ' ' : ''}${updatedEntry.second_prize[0].number}</code>\n\n` : '') +
          `🎁 <b>CONSOLATION:</b> <code>${cleanNumber}</code> (All other series)\n\n` +
          `⚡ <b>Check all prizes & instant ticket checker:</b>\n` +
          `https://keralalive3pm.com/`;

        const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: tgChatId,
            text: tgText,
            parse_mode: 'HTML',
            disable_web_page_preview: false
          })
        });

        if (tgRes.ok) {
          telegramSent = true;
        }
      } catch (tgError) {
        console.error('Telegram broadcast failed:', tgError);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      message: `Successfully published 1st Prize: ${cleanSeries} ${cleanNumber} for ${date}`,
      commit_sha: putResult.commit?.sha,
      telegram_sent: telegramSent,
      draw: updatedEntry
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
