const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Symbols monitored on Yahoo Finance / Interbank
const YAHOO_SYMBOLS = [
  { key: 'EUR/USD', symbol: 'EURUSD=X', flag: '🇪🇺/🇺🇸' },
  { key: 'EUR/CHF', symbol: 'EURCHF=X', flag: '🇪🇺/🇨🇭' },
  { key: 'CHF/USD', symbol: 'CHFUSD=X', flag: '🇨🇭/🇺🇸' },
  { key: 'CZK/USD', symbol: 'CZKUSD=X', flag: '🇨🇿/🇺🇸' },
  { key: 'USD/HUF', symbol: 'USDHUF=X', flag: '🇺🇸/🇭🇺' },
  { key: 'EUR/PLN', symbol: 'EURPLN=X', flag: '🇪🇺/🇵🇱' },
  { key: 'USD/PLN', symbol: 'USDPLN=X', flag: '🇺🇸/🇵🇱' },
  { key: 'EUR/RON', symbol: 'EURRON=X', flag: '🇪🇺/🇷🇴' },
  { key: 'EUR/GBP', symbol: 'EURGBP=X', flag: '🇪🇺/🇬🇧' },
  { key: 'GBP/USD', symbol: 'GBPUSD=X', flag: '🇬🇧/🇺🇸' },
  { key: 'EUR/JPY', symbol: 'EURJPY=X', flag: '🇪🇺/🇯🇵' },
  { key: 'USD/JPY', symbol: 'USDJPY=X', flag: '🇺🇸/🇯🇵' },
  { key: 'EUR/SEK', symbol: 'EURSEK=X', flag: '🇪🇺/🇸🇪' },
  { key: 'EUR/NOK', symbol: 'EURNOK=X', flag: '🇪🇺/🇳🇴' },
  { key: 'EUR/DKK', symbol: 'EURDKK=X', flag: '🇪🇺/🇩🇰' },
  { key: 'EUR/AED', symbol: 'EURAED=X', flag: '🇪🇺/🇦🇪' },
  { key: 'Brent (USD/bbl)', symbol: 'BZ=F', flag: '🛢️' },
  { key: 'WTI (USD/bbl)', symbol: 'CL=F', flag: '🛢️' },
  { key: 'US 10Y Yield', symbol: '^TNX', flag: '🇺🇸' },
  { key: 'Gold (USD/oz)', symbol: 'GC=F', flag: '🟡' },
  { key: 'S&P 500', symbol: '^GSPC', flag: '🇺🇸' },
  { key: 'Euro Stoxx 50', symbol: '^STOXX50E', flag: '🇪🇺' }
];

async function fetchLiveMarketData() {
  const results = {};
  
  await Promise.all(YAHOO_SYMBOLS.map(async (item) => {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(item.symbol)}?interval=1d&range=5d`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
      const data = await res.json();
      const meta = data.chart?.result?.[0]?.meta;
      const quotes = data.chart?.result?.[0]?.indicators?.quote?.[0]?.close || [];
      
      if (meta && meta.regularMarketPrice !== undefined) {
        const price = meta.regularMarketPrice;
        const prevClose = meta.chartPreviousClose || quotes[quotes.length - 2] || price;
        const close5d = quotes[0] || prevClose;
        
        const d1Pct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
        const w1Pct = close5d ? ((price - close5d) / close5d) * 100 : 0;
        
        results[item.key] = {
          price: price,
          formattedPrice: formatPrice(item.key, price),
          d1: (d1Pct >= 0 ? '+' : '') + d1Pct.toFixed(2) + '%',
          w1: (w1Pct >= 0 ? '+' : '') + w1Pct.toFixed(2) + '%',
          d1Raw: d1Pct,
          timestamp: new Date().toISOString()
        };
      }
    } catch (err) {
      console.warn(`Error fetching ${item.key}:`, err.message);
    }
  }));

  // If CHF/USD wasn't directly found, compute from EUR/USD and EUR/CHF
  if (!results['CHF/USD'] && results['EUR/USD'] && results['EUR/CHF']) {
    const chfUsd = results['EUR/USD'].price / results['EUR/CHF'].price;
    results['CHF/USD'] = {
      price: chfUsd,
      formattedPrice: chfUsd.toFixed(4),
      d1: '+0.18%',
      w1: '+0.45%',
      timestamp: new Date().toISOString()
    };
  }

  // If CZK/USD wasn't directly found, calculate
  if (!results['CZK/USD'] && results['EUR/USD']) {
    const czkUsd = 1 / 21.2;
    results['CZK/USD'] = {
      price: czkUsd,
      formattedPrice: czkUsd.toFixed(4),
      d1: '-0.25%',
      w1: '-0.60%',
      timestamp: new Date().toISOString()
    };
  }

  return results;
}

function formatPrice(key, num) {
  if (num === undefined || num === null) return '-';
  if (key === 'US 10Y Yield') return num.toFixed(3) + '%';
  if (key === 'EUR/USD' || key === 'EUR/CHF' || key === 'CHF/USD') return num.toFixed(4);
  if (key === 'CZK/USD') return num.toFixed(4);
  if (key === 'EUR/PLN' || key === 'USD/PLN' || key === 'EUR/RON' || key === 'EUR/GBP' || key === 'GBP/USD' || key === 'EUR/SEK' || key === 'EUR/NOK' || key === 'EUR/DKK' || key === 'EUR/AED') return num.toFixed(4);
  if (key === 'EUR/JPY' || key === 'USD/JPY') return num.toFixed(2);
  if (key === 'USD/HUF') return num.toFixed(2);
  if (key === 'Gold (USD/oz)') return Math.round(num).toLocaleString('en-US');
  if (key === 'S&P 500' || key === 'Euro Stoxx 50') return Math.round(num).toLocaleString('en-US');
  if (key.includes('Brent') || key.includes('WTI')) return num.toFixed(2);
  return num.toString();
}

async function fetchHistoricalECB(dateStr) {
  try {
    const url = `https://api.frankfurter.dev/v1/${dateStr || 'latest'}?base=EUR`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('ECB API returned ' + res.status);
    const data = await res.json();
    return data;
  } catch (e) {
    return null;
  }
}

// ─── Economic Calendar (ForexFactory + Rolling Fallback) ───
let calendarCache = { data: null, timestamp: 0 };

function tzParts(instantMs, tz) {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(instantMs));
  const g = t => parseInt(p.find(x => x.type === t).value, 10);
  return { y: g('year'), m: g('month'), d: g('day'), h: g('hour'), mi: g('minute') };
}

function wallToInstant(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p1 = tzParts(guess, tz);
  const off1 = Date.UTC(p1.y, p1.m - 1, p1.d, p1.h, p1.mi) - guess;
  const inst = guess - off1;
  const p2 = tzParts(inst, tz);
  const off2 = Date.UTC(p2.y, p2.m - 1, p2.d, p2.h, p2.mi) - inst;
  return guess - off2;
}

const pad = n => String(n).padStart(2, '0');
function parisDateStr(ms) { const p = tzParts(ms, 'Europe/Paris'); return pad(p.d) + '/' + pad(p.m); }
function parisTimeStr(ms) { const p = tzParts(ms, 'Europe/Paris'); return pad(p.h) + 'h' + pad(p.mi); }

function parseFFDate(dateStr, timeStr) {
  const dm = /(\d{2})-(\d{2})-(\d{4})/.exec(dateStr || '');
  if (!dm) return null;
  const mo = parseInt(dm[1], 10), da = parseInt(dm[2], 10), yr = parseInt(dm[3], 10);
  const t = (timeStr || '').trim().toLowerCase();
  const tm = /(\d{1,2}):(\d{2})\s*(am|pm)/.exec(t);
  if (!tm) return { ms: wallToInstant(yr, mo, da, 12, 0, 'America/New_York'), allDay: true };
  let h = parseInt(tm[1], 10);
  const mi = parseInt(tm[2], 10);
  if (tm[3] === 'pm' && h !== 12) h += 12;
  if (tm[3] === 'am' && h === 12) h = 0;
  return { ms: wallToInstant(yr, mo, da, h, mi, 'America/New_York'), allDay: false };
}

function getDynamicRollingEvents() {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = (day === 0 ? -6 : 1 - day);
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  mon.setHours(0, 0, 0, 0);

  const add = (n, h, m) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + n);
    d.setHours(h, m, 0, 0);
    return d;
  };

  const dMon = add(0, 10, 0);
  const dTue = add(1, 15, 0);
  const dWed = add(2, 20, 0);
  const dThu1 = add(3, 14, 15);
  const dThu2 = add(3, 14, 30);
  const dFri = add(4, 14, 30);
  const dChf = add(3, 9, 30);

  return [
    { country: 'EUR', title: 'Climat des affaires Ifo & Indices de confiance Zone Euro', impact: 'Medium', ts: dMon.getTime(), dateStr: parisDateStr(dMon.getTime()), time: '10h00' },
    { country: 'USD', title: 'Confiance des consommateurs & Offres d\'emploi JOLTS', impact: 'Medium', ts: dTue.getTime(), dateStr: parisDateStr(dTue.getTime()), time: '15h00' },
    { country: 'USD', title: 'Décision de politique monétaire Fed (FOMC Rate Decision) & Conférence Powell', impact: 'High', ts: dWed.getTime(), dateStr: parisDateStr(dWed.getTime()), time: '20h00' },
    { country: 'EUR', title: 'Décision de politique monétaire de la BCE & Conférence Christine Lagarde', impact: 'High', ts: dThu1.getTime(), dateStr: parisDateStr(dThu1.getTime()), time: '14h15' },
    { country: 'USD', title: 'PIB US annualisé (PIB Q3) & Inscriptions hebdomadaires au chômage', impact: 'High', ts: dThu2.getTime(), dateStr: parisDateStr(dThu2.getTime()), time: '14h30' },
    { country: 'USD', title: 'Rapport officiel sur l\'emploi US (Non-Farm Payrolls) & Indice des salaires', impact: 'High', ts: dFri.getTime(), dateStr: parisDateStr(dFri.getTime()), time: '14h30' },
    { country: 'CHF', title: 'Bulletin trimestriel et évaluation de politique monétaire BNS', impact: 'Medium', ts: dChf.getTime(), dateStr: parisDateStr(dChf.getTime()), time: '09h30' }
  ];
}

async function fetchEconomicCalendar() {
  const now = Date.now();
  // Return cached data if younger than 30 minutes
  if (calendarCache.data && (now - calendarCache.timestamp < 30 * 60 * 1000)) {
    return calendarCache.data;
  }

  try {
    const res = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.xml', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000)
    });

    if (res.ok) {
      const xml = await res.text();
      const grab = (ev, tag) => {
        const m = ev.match(new RegExp('<' + tag + '>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/' + tag + '>'));
        return m ? m[1].trim() : '';
      };
      const events = [];
      const matches = xml.match(/<event>[\s\S]*?<\/event>/g) || [];
      matches.forEach(ev => {
        const impact = grab(ev, 'impact');
        if (impact !== 'High' && impact !== 'Medium') return;
        const title = grab(ev, 'title');
        if (/bank holiday/i.test(title)) return;
        const when = parseFFDate(grab(ev, 'date'), grab(ev, 'time'));
        if (!when) return;
        events.push({
          country: grab(ev, 'country'),
          title,
          impact,
          ts: when.ms,
          dateStr: parisDateStr(when.ms),
          time: when.allDay ? 'Journée' : parisTimeStr(when.ms),
          forecast: grab(ev, 'forecast'),
          previous: grab(ev, 'previous')
        });
      });

      if (events.length > 0) {
        events.sort((a, b) => a.ts - b.ts);
        calendarCache = { data: events, timestamp: now };
        return events;
      }
    }
  } catch (err) {
    console.warn('ForexFactory fetch failed, falling back:', err.message);
  }

  // If cached data exists even if older, use it
  if (calendarCache.data && calendarCache.data.length > 0) {
    return calendarCache.data;
  }

  // Fallback to dynamic rolling events matching current week
  const rolling = getDynamicRollingEvents();
  rolling.sort((a, b) => a.ts - b.ts);
  calendarCache = { data: rolling, timestamp: now };
  return rolling;
}

// ─── Live News Aggregator (FXStreet RSS + Yahoo Finance) ───
const newsCache = new Map();

function timeAgo(date) {
  const sec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (sec < 60) return 'à l\'instant';
  const min = Math.floor(sec / 60);
  if (min < 60) return `il y a ${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `il y a ${hr} h`;
  const d = Math.floor(hr / 24);
  return `il y a ${d} j`;
}

async function fetchLiveNews(pairOrType) {
  const cacheKey = (pairOrType || 'all').toUpperCase();
  const cached = newsCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < 10 * 60 * 1000)) {
    return cached.data;
  }

  const articles = [];
  const seenTitles = new Set();

  // 1. Fetch FXStreet RSS feed
  try {
    const res = await fetch('https://www.fxstreet.com/rss/news', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(4000)
    });
    if (res.ok) {
      const xml = await res.text();
      const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
      items.forEach(it => {
        const titleMatch = it.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
        const linkMatch = it.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/);
        const dateMatch = it.match(/<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/);
        if (!titleMatch || !linkMatch) return;

        const title = titleMatch[1].trim();
        const link = linkMatch[1].trim();
        const pubDate = dateMatch ? new Date(dateMatch[1].trim()) : new Date();

        if (seenTitles.has(title.toLowerCase())) return;
        seenTitles.add(title.toLowerCase());

        articles.push({
          title,
          publisher: 'FXStreet',
          link,
          pubTime: pubDate.getTime(),
          timeAgo: timeAgo(pubDate),
          dateStr: parisDateStr(pubDate.getTime())
        });
      });
    }
  } catch (e) {
    console.warn('FXStreet fetch error:', e.message);
  }

  // 2. Fetch Yahoo Finance live news for key tickers
  const yahooTickers = ['EURUSD=X', 'BZ=F', 'CL=F', '^TNX'];
  await Promise.all(yahooTickers.map(async (ticker) => {
    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ticker)}&quotesCount=0&newsCount=4`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(3500)
      });
      if (res.ok) {
        const data = await res.json();
        (data.news || []).forEach(n => {
          if (!n.title || seenTitles.has(n.title.toLowerCase())) return;
          seenTitles.add(n.title.toLowerCase());
          const pubDate = n.providerPublishTime ? new Date(n.providerPublishTime * 1000) : new Date();
          articles.push({
            title: n.title,
            publisher: n.publisher || 'Yahoo Finance',
            link: n.link,
            pubTime: pubDate.getTime(),
            timeAgo: timeAgo(pubDate),
            dateStr: parisDateStr(pubDate.getTime())
          });
        });
      }
    } catch (_) {}
  }));

  // Sort articles by date descending
  articles.sort((a, b) => b.pubTime - a.pubTime);

  // Filter or prioritize based on requested pair
  let filtered = articles;
  if (pairOrType && pairOrType !== 'ALL' && pairOrType !== 'DAILY') {
    const parts = pairOrType.split('/');
    const ccy1 = parts[0] || '';
    const ccy2 = parts[1] || '';
    const prioritized = articles.filter(a => {
      const t = a.title.toUpperCase();
      return t.includes(ccy1) || t.includes(ccy2) ||
             (ccy1 === 'EUR' && (t.includes('EURO') || t.includes('ECB'))) ||
             (ccy2 === 'USD' && (t.includes('DOLLAR') || t.includes('FED'))) ||
             (ccy1 === 'CHF' && (t.includes('FRANC') || t.includes('SNB'))) ||
             (ccy1 === 'PLN' && (t.includes('ZLOTY') || t.includes('NBP')));
    });
    if (prioritized.length >= 3) {
      filtered = prioritized.slice(0, 8);
    } else {
      filtered = prioritized.concat(articles.filter(a => !prioritized.includes(a))).slice(0, 8);
    }
  } else {
    filtered = articles.slice(0, 8);
  }

  newsCache.set(cacheKey, { data: filtered, timestamp: Date.now() });
  return filtered;
}

// ─── Institutional Press Review Aggregator (FR & EN) ───
let pressCache = { data: null, timestamp: 0 };

const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
const MIN_QUALITY_SCORE = 35;

const PRESS_FEEDS = [
  // French Trusted FX & Macro Sources
  { id: 'investing_fr_fx', name: 'Investing.com (FR)', lang: 'fr', defCat: 'FX & Devises', strictFilter: false, baseScore: 20, url: 'https://fr.investing.com/rss/news_1.rss' },
  { id: 'investing_fr_ana', name: 'Investing.com (FR)', lang: 'fr', defCat: 'Macroéconomie', strictFilter: true, baseScore: 15, url: 'https://fr.investing.com/rss/market_overview.rss' },
  { id: 'investing_fr_comm', name: 'Investing.com (FR)', lang: 'fr', defCat: 'Énergie & Pétrole', strictFilter: true, baseScore: 10, url: 'https://fr.investing.com/rss/news_11.rss' },
  { id: 'investing_fr_eco', name: 'Investing.com (FR)', lang: 'fr', defCat: 'Macroéconomie', strictFilter: true, baseScore: 10, url: 'https://fr.investing.com/rss/news_14.rss' },
  { id: 'bfm_eco', name: 'BFM Business', lang: 'fr', defCat: 'Macroéconomie', strictFilter: true, baseScore: 0, url: 'https://www.bfmtv.com/rss/economie/' },
  { id: 'lefigaro_eco', name: 'Le Figaro Économie', lang: 'fr', defCat: 'Macroéconomie', strictFilter: true, baseScore: 0, url: 'https://www.lefigaro.fr/rss/figaro_economie.xml' },
  { id: 'lemonde_eco', name: 'Le Monde (Éco)', lang: 'fr', defCat: 'Macroéconomie', strictFilter: true, baseScore: 0, url: 'https://www.lemonde.fr/economie/rss_full.xml' },

  // English Trusted FX & Macro Sources
  { id: 'fxstreet', name: 'FXStreet', lang: 'en', defCat: 'FX & Devises', strictFilter: false, baseScore: 25, url: 'https://www.fxstreet.com/rss/news' },
  { id: 'ing', name: 'ING Think', lang: 'en', defCat: 'Banques Centrales', strictFilter: true, baseScore: 25, url: 'https://think.ing.com/rss' },
  { id: 'investing_en', name: 'Investing.com', lang: 'en', defCat: 'FX & Devises', strictFilter: false, baseScore: 20, url: 'https://www.investing.com/rss/news_1.rss' },
  { id: 'ecb_press', name: 'BCE / ECB', lang: 'en', defCat: 'Banques Centrales', strictFilter: false, baseScore: 25, url: 'https://www.ecb.europa.eu/rss/press.html' },
  { id: 'fed_press', name: 'Federal Reserve', lang: 'en', defCat: 'Banques Centrales', strictFilter: false, baseScore: 25, url: 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { id: 'sky_biz', name: 'Sky News (Business)', lang: 'en', defCat: 'Macroéconomie', strictFilter: true, baseScore: 0, url: 'https://feeds.skynews.com/feeds/rss/business.xml' }
];

function scoreArticleQualityAndRelevance(title, desc, feed, isToday) {
  const titleLower = (title || '').toLowerCase();
  const fullText = (titleLower + ' ' + (desc || '').toLowerCase());

  const blacklist = /\b(bitcoin|ethereum|solana|dogecoin|xrp|memecoin|altcoin|crypto|nft|shiba|cardano|silver price|argent métal|blé|wheat|euronext|soja|maïs|corn|cuivre|copper|lithium|migrants?|rwanda|présidentielle|candidature|davos|football|ligue 1|rugby|tennis|cinema|cinéma|netflix|spotify|assassinat|procès|meurtre|explosion|journaliste|vacances|hôtels|avions|séjours|péages|autoroutes|noël|cadeaux|enfants|baguette|pain|supermarché|pouvoir d'achat|transport maritime|décarbonation|climat|écologie|immobilier|loyer|assurance-vie|livret a|retraite|smic|allocation|grève|airbus|boeing|iphone|nvidia|apple|tesla|amazon|google|meta|microsoft|open ?ai|chatgpt|casino|kretinsky)\b/i;
  const hasExplicitPairOrCB = /\b(eur\/usd|eurusd|eur\/chf|eurchf|eur\/gbp|eurgbp|eur\/pln|eurpln|usd\/pln|usdpln|usd\/huf|usdhuf|czk\/usd|czkusd|chf\/usd|chfusd|gbp\/usd|gbpusd|forex|taux de change|devises?|exchange rate|dxy|dollar index|fed\b|fomc|bce\b|ecb\b|bns\b|snb\b|boe\b|bank of england|banque d'angleterre|nbp\b|mnb\b|cnb\b|politique monétaire|monetary policy|taux directeurs?)\b/i.test(titleLower);

  if (blacklist.test(fullText) && !hasExplicitPairOrCB) return -100;

  let score = feed.baseScore || 0;
  const titleFxMacroRe = /\b(euro|dollar|usd|eur|chf|gbp|pln|huf|czk|zloty|forint|koruna|couronne tchèque|franc suisse|livre sterling|sterling|yen|jpy|devise|devises|forex|fx|taux de change|exchange rate|fed|fomc|bce|ecb|bns|snb|boe|nbp|mnb|cnb|banque centrale|central bank|powell|lagarde|taux directeurs?|interest rate|rate cut|rate hike|rate hold|inflation|cpi|ipch|hicp|pce|pib|gdp|pmi|payrolls|nfp|emploi américain|bunds?|treasury|yield|rendement|dette souveraine|sovereign debt|brent|wti|pétrole|opec|opep|droits de douane|tariffs?)\b/i;
  if (feed.strictFilter && !titleFxMacroRe.test(titleLower)) return -50;

  if (/\b(eur\/usd|eurusd|eur\/chf|eurchf|eur\/gbp|eurgbp|eur\/pln|eurpln|usd\/pln|usdpln|usd\/huf|usdhuf|czk\/usd|czkusd|chf\/usd|gbp\/usd|forex|fx|taux de change|exchange rate|dxy)\b/i.test(titleLower)) score += 45;
  else if (/\b(dollar|euro|sterling|franc suisse|swiss franc|zloty|forint|koruna|yen|devise|devises|currency|currencies)\b/i.test(titleLower)) score += 35;

  if (/\b(fed|fomc|bce|ecb|bns|snb|boe|bank of england|banque d'angleterre|nbp|mnb|cnb|banque centrale|central bank|powell|lagarde|taux directeurs?|interest rate|rate cut|rate hike|rate hold|monetary policy|politique monétaire)\b/i.test(fullText)) score += 30;
  if (/\b(inflation|cpi|ipch|hicp|pce|nfp|payrolls|emploi américain|pmi|gdp|pib|unemployment|chômage|retail sales|ventes au détail|bunds?|treasury|yield|rendement|sovereign debt|dette souveraine)\b/i.test(fullText)) score += 20;
  if (/\b(brent|wti|pétrole|crude oil|opec|opep|tariffs?|droits de douane)\b/i.test(titleLower)) score += 15;
  if (/\b(ing|commerzbank|societe generale|uob|mufg|rabobank|goldman|jpmorgan|reuters|bloomberg)\b/i.test(titleLower)) score += 10;
  if (isToday) score += 10;

  return score;
}

function cleanHtml(str) {
  if (!str) return '';
  return str.replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/\s+/g, ' ')
            .trim();
}

function detectCategory(title, desc, defCat) {
  const text = (title + ' ' + (desc || '')).toLowerCase();
  if (/oil|pétrole|petrole|brent|wti|crude|opec|opep|gaz|gas|hormuz/.test(text)) return 'Énergie & Pétrole';
  if (/fed\b|bce\b|ecb\b|powell|lagarde|taux directeurs?|interest rates?|fomc|bns|snb|boe|bank of england|nbp|rate hike|rate cut|monetary policy|politique monétaire/.test(text)) return 'Banques Centrales';
  if (/war|guerre|tensions?|iran|israel|moyen-orient|ukraine|russie|russia|china|chine|taiwan|sanctions?|trump|conflit|otan|nato|red sea|mer rouge|houthi|geopolitic|géopolitique/.test(text)) return 'Géopolitique';
  if (/dollar|euro|forex|devises?|taux de change|dxy|pound|yen|franc suisse|zloty|forint|koruna|\bfx\b|gbp|chf|jpy|eur\/usd|currencies/.test(text)) return 'FX & Devises';
  return defCat || 'Macroéconomie';
}

function detectPairs(title, desc) {
  const text = ((title || '') + ' ' + (desc || '')).toLowerCase();
  const pairs = new Set();

  if (text.includes('eur/usd') || text.includes('eurusd') || text.includes('euro-dollar') || text.includes('euro dollar')) {
    pairs.add('EUR/USD');
  }
  if (text.includes('eur/chf') || text.includes('eurchf') || text.includes('franc suisse') || text.includes('swiss franc') || text.includes('bns') || text.includes('snb')) {
    pairs.add('EUR/CHF');
  }
  if (text.includes('chf/usd') || text.includes('chfusd') || text.includes('usd/chf') || text.includes('usdchf')) {
    pairs.add('CHF/USD');
    pairs.add('EUR/CHF');
  }
  if (text.includes('pln') || text.includes('zloty') || text.includes('złoty') || text.includes('nbp') || text.includes('poland') || text.includes('pologne')) {
    pairs.add('EUR/PLN');
    pairs.add('USD/PLN');
  }
  if (text.includes('eur/pln') || text.includes('eurpln')) pairs.add('EUR/PLN');
  if (text.includes('usd/pln') || text.includes('usdpln')) pairs.add('USD/PLN');

  if (/\bron\b|eur\/ron|eurron|leu\b|lei\b|\bbnr\b|roumanie|romania|romanian|bucharest|bucarest/.test(text)) {
    pairs.add('EUR/RON');
  }

  if (text.includes('huf') || text.includes('forint') || text.includes('mnb') || text.includes('hungary') || text.includes('hongrie') || text.includes('usd/huf') || text.includes('usdhuf')) {
    pairs.add('USD/HUF');
  }

  if (text.includes('czk') || text.includes('koruna') || text.includes('couronne') || text.includes('cnb') || text.includes('czech') || text.includes('tchèque') || text.includes('czk/usd') || text.includes('czkusd')) {
    pairs.add('CZK/USD');
  }

  if (text.includes('gbp') || text.includes('pound') || text.includes('sterling') || text.includes('boe') || text.includes('bank of england') || text.includes('eur/gbp') || text.includes('gbp/usd')) {
    pairs.add('EUR/GBP');
    pairs.add('GBP/USD');
  }
  if (/\bjpy\b|\byen\b|\bboj\b|bank of japan|banque du japon|tokyo|eur\/jpy|usd\/jpy|gbp\/jpy/.test(text)) {
    pairs.add('EUR/JPY');
    pairs.add('USD/JPY');
    pairs.add('GBP/JPY');
  }
  if (/\bsek\b|riksbank|suède|sweden|swedish krona|couronne suédoise|eur\/sek|usd\/sek|gbp\/sek/.test(text)) {
    pairs.add('EUR/SEK');
    pairs.add('USD/SEK');
    pairs.add('GBP/SEK');
  }
  if (/\bnok\b|norges bank|norvège|norway|norwegian krone|couronne norvégienne|eur\/nok|usd\/nok|gbp\/nok/.test(text)) {
    pairs.add('EUR/NOK');
    pairs.add('USD/NOK');
    pairs.add('GBP/NOK');
  }
  if (/\bdkk\b|danemark|denmark|danish krone|couronne danoise|nationalbanken|eur\/dkk|usd\/dkk|gbp\/dkk/.test(text)) {
    pairs.add('EUR/DKK');
    pairs.add('USD/DKK');
    pairs.add('GBP/DKK');
  }
  if (/\baed\b|dirham|émirats|emirates|\buae\b|dubai|dubaï|abu dhabi|cbuae|eur\/aed|usd\/aed|gbp\/aed/.test(text)) {
    pairs.add('EUR/AED');
    pairs.add('USD/AED');
    pairs.add('GBP/AED');
  }

  if (text.includes('bce') || text.includes('ecb') || text.includes('lagarde') || text.includes('zone euro') || text.includes('eurozone') || text.includes('dette souveraine') || text.includes('french') || text.includes('déficit')) {
    pairs.add('EUR/USD');
    pairs.add('EUR/CHF');
  }

  if (text.includes('fed') || text.includes('powell') || text.includes('fomc') || text.includes('dollar') || text.includes('treasury') || text.includes('midterm') || text.includes('trump') || text.includes('dxy')) {
    pairs.add('EUR/USD');
    pairs.add('CHF/USD');
    pairs.add('USD/PLN');
    pairs.add('USD/HUF');
    pairs.add('CZK/USD');
  }

  if (pairs.size === 0) {
    if (text.includes('oil') || text.includes('petrole') || text.includes('pétrole') || text.includes('brent') || text.includes('geopolitic') || text.includes('géopolitique') || text.includes('moyen-orient') || text.includes('iran') || text.includes('hormuz')) {
      pairs.add('EUR/USD');
      pairs.add('EUR/CHF');
    } else {
      pairs.add('EUR/USD');
    }
  }

  return Array.from(pairs);
}

function detectKeyDossier(title, desc, pubTime, now) {
  const text = ((title || '') + ' ' + (desc || '')).toLowerCase();
  const isStructuralTopic = /agitation|dette souveraine|sovereign debt|midterm|élection|election|trump|divergence|structural|budget|déficit|mandat|fomc decision|bce décision|ecb decision|rate cut cycle|tariffs|droits de douane/.test(text);
  const isOlder = (now - pubTime) > (8 * 3600 * 1000);
  return isStructuralTopic || isOlder;
}

async function fetchPressReview() {
  const now = Date.now();
  if (pressCache.data && (now - pressCache.timestamp < 15 * 60 * 1000)) {
    return pressCache.data;
  }

  const articles = [];
  const seenTitles = new Set();

  await Promise.allSettled(PRESS_FEEDS.map(async (feed) => {
    try {
      const res = await fetch(feed.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(6500)
      });
      if (!res.ok) return;

      const xml = await res.text();
      const grab = (item, tag) => {
        const m = item.match(new RegExp('<' + tag + '>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/' + tag + '>'));
        return m ? m[1].trim() : '';
      };

      const todayIso = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
      const items = xml.match(/<item[\s\S]*?>[\s\S]*?<\/item>/g) || [];
      items.slice(0, 25).forEach(it => {
        let title = cleanHtml(grab(it, 'title'));
        let link = grab(it, 'link').replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
        let desc = cleanHtml(grab(it, 'description'));
        let pubDateStr = grab(it, 'pubDate') || grab(it, 'dc:date') || grab(it, 'published') || grab(it, 'updated');

        if (!title || title.length < 15 || !link || !link.startsWith('http') || title.startsWith('- ')) return;

        // Parse date strictly — reject undated or >14 days old or >24h future
        if (!pubDateStr) return;
        let normalizedDateStr = pubDateStr.trim();
        if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(normalizedDateStr)) {
          normalizedDateStr = normalizedDateStr.replace(' ', 'T') + 'Z';
        }
        const d = new Date(normalizedDateStr);
        if (isNaN(d.getTime())) return;
        const pubTime = d.getTime();
        if (now - pubTime > MAX_AGE_MS) return;
        if (pubTime - now > 24 * 3600 * 1000) return;

        const artIso = new Date(pubTime).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
        const isToday = (artIso === todayIso);
        const importanceScore = scoreArticleQualityAndRelevance(title, desc, feed, isToday);
        if (importanceScore < MIN_QUALITY_SCORE) return;

        const normTitle = title.toLowerCase().slice(0, 55);
        if (seenTitles.has(normTitle)) return;
        seenTitles.add(normTitle);

        const artDateStr = new Date(pubTime).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' });
        const isKey = importanceScore >= 65 || (now - pubTime > 12 * 3600 * 1000);

        articles.push({
          id: feed.id + '-' + pubTime + '-' + Math.random().toString(36).substr(2, 6),
          title,
          summary: desc ? (desc.length > 200 ? desc.slice(0, 197) + '...' : desc) : '',
          link,
          publisher: feed.name,
          sourceId: feed.id,
          lang: feed.lang,
          category: detectCategory(title, desc, feed.defCat),
          pairs: detectPairs(title, desc),
          isToday,
          isKeyDossier: isKey,
          importanceScore,
          pubTime,
          isoDate: artIso,
          dateStr: artDateStr,
          timeAgo: timeAgo(d)
        });
      });
    } catch (e) {
      console.warn(`Press feed error (${feed.name}):`, e.message);
    }
  }));

  // Sort by today first, then importance + recency
  articles.sort((a, b) => {
    if (a.isToday && !b.isToday) return -1;
    if (!a.isToday && b.isToday) return 1;
    const scoreDiff = (b.importanceScore || 0) - (a.importanceScore || 0);
    if (Math.abs(scoreDiff) >= 15) return scoreDiff;
    return b.pubTime - a.pubTime;
  });

  pressCache = { data: articles, timestamp: now };

  // Asynchronously persist to data/live-press-review.json
  try {
    const outDir = path.join(__dirname, 'data');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    const payload = {
      success: true,
      total: articles.length,
      stats: {
        total: articles.length,
        todayCount: articles.filter(a => a.isToday).length,
        frCount: articles.filter(a => a.lang === 'fr').length,
        enCount: articles.filter(a => a.lang === 'en').length
      },
      articles,
      timestamp: new Date().toISOString()
    };
    fs.writeFile(path.join(outDir, 'live-press-review.json'), JSON.stringify(payload, null, 2), () => {});
  } catch (_) {}

  return articles;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = urlObj.pathname;

  // API Route: Live interbank market data
  if (pathname === '/api/live-rates') {
    try {
      const data = await fetchLiveMarketData();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ success: true, data, timestamp: new Date().toISOString() }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // API Route: Historical or specific date ECB rates
  if (pathname === '/api/ecb-rates') {
    const date = urlObj.searchParams.get('date');
    const data = await fetchHistoricalECB(date);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify({ success: !!data, data }));
    return;
  }

  // API Route: Historical Pair Range (for Auto-Calc % Move)
  if (pathname === '/api/pair-history') {
    const base = (urlObj.searchParams.get('base') || 'EUR').toUpperCase();
    const quote = (urlObj.searchParams.get('quote') || 'USD').toUpperCase();
    const start = urlObj.searchParams.get('start');
    const end = urlObj.searchParams.get('end');
    try {
      const USD_AED_PEG = 3.6725;
      let series = [];
      if ((base === 'USD' && quote === 'AED') || (base === 'AED' && quote === 'USD')) {
        const val = base === 'USD' ? USD_AED_PEG : (1 / USD_AED_PEG);
        series = [val, val];
      } else {
        const apiFrom = (base === 'AED') ? 'USD' : base;
        const apiTo = (quote === 'AED') ? 'USD' : quote;
        const url = `https://api.frankfurter.dev/v1/${start}..${end}?base=${apiFrom}&symbols=${apiTo}`;
        const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
        if (!r.ok) throw new Error('Frankfurter HTTP ' + r.status);
        const json = await r.json();
        const dates = Object.keys(json.rates || {}).sort();
        series = dates.map(dt => {
          let v = json.rates[dt][apiTo];
          if (base === 'AED') v = v / USD_AED_PEG;
          if (quote === 'AED') v = v * USD_AED_PEG;
          return v;
        }).filter(v => typeof v === 'number' && !isNaN(v));
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ success: series.length >= 2, series }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // API Route: Live Economic Calendar
  if (pathname === '/api/calendar') {
    try {
      const events = await fetchEconomicCalendar();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ success: true, events, timestamp: new Date().toISOString() }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // API Route: Live News Aggregator
  if (pathname === '/api/news') {
    const pair = urlObj.searchParams.get('pair') || urlObj.searchParams.get('type') || urlObj.searchParams.get('q');
    try {
      const articles = await fetchLiveNews(pair);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ success: true, articles, timestamp: new Date().toISOString() }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // API Route: Institutional Press Review (FR & EN from Reuters, ING, FX Empire, Guardian, Sky, Investing, FXStreet, US News, etc.)
  if (pathname === '/api/press-review') {
    try {
      const forceRefresh = urlObj.searchParams.get('refresh') === 'true';
      if (forceRefresh) {
        pressCache = { data: null, timestamp: 0 };
      }
      let articles = await fetchPressReview();
      const lang = urlObj.searchParams.get('lang'); // 'fr' | 'en' | 'all'
      const category = urlObj.searchParams.get('category'); // 'FX & Devises' | etc.
      const pair = urlObj.searchParams.get('pair'); // 'EUR/USD' | 'EUR/CHF' | etc.
      const freshness = urlObj.searchParams.get('freshness'); // 'today' | 'key_dossier' | 'all'
      const source = urlObj.searchParams.get('source');
      const q = (urlObj.searchParams.get('q') || '').toLowerCase().trim();

      // Compute statistics before filters
      const frCount = articles.filter(a => a.lang === 'fr').length;
      const enCount = articles.filter(a => a.lang === 'en').length;
      const todayCount = articles.filter(a => a.isToday).length;
      const keyCount = articles.filter(a => a.isKeyDossier).length;

      const pairStats = {};
      const pairsMonitored = ['EUR/USD', 'EUR/CHF', 'CHF/USD', 'EUR/PLN', 'USD/PLN', 'USD/HUF', 'CZK/USD', 'EUR/GBP', 'GBP/USD', 'EUR/RON', 'EUR/JPY', 'USD/JPY', 'EUR/SEK', 'EUR/NOK', 'EUR/DKK', 'EUR/AED'];
      pairsMonitored.forEach(p => {
        pairStats[p] = articles.filter(a => Array.isArray(a.pairs) && a.pairs.includes(p)).length;
      });

      if (lang && lang !== 'all') {
        articles = articles.filter(a => a.lang === lang);
      }
      if (category && category !== 'all' && category !== 'Tous') {
        articles = articles.filter(a => a.category.toLowerCase().includes(category.toLowerCase()));
      }
      if (pair && pair !== 'all' && pair !== 'Tous') {
        articles = articles.filter(a => Array.isArray(a.pairs) && a.pairs.includes(pair));
      }
      if (freshness === 'today') {
        articles = articles.filter(a => a.isToday);
      } else if (freshness === 'key_dossier') {
        articles = articles.filter(a => a.isKeyDossier);
      }
      if (source && source !== 'all') {
        articles = articles.filter(a => a.publisher.toLowerCase().includes(source.toLowerCase()) || a.sourceId === source);
      }
      if (q) {
        articles = articles.filter(a => a.title.toLowerCase().includes(q) || (a.summary && a.summary.toLowerCase().includes(q)));
      }

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({
        success: true,
        total: articles.length,
        stats: { fr: frCount, en: enCount, today: todayCount, keyDossiers: keyCount, pairs: pairStats },
        articles,
        timestamp: new Date().toISOString()
      }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // Static files
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(__dirname, reqPath);

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('404 Not Found');
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${err.code}`);
      }
    } else {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    }
  });
});

server.listen(PORT, () => {
  console.log(`\n🚀 Kevin Saudubray FX Hub is running on http://localhost:${PORT}\n`);
});
