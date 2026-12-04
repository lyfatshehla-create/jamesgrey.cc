// James Grey trading-team dashboard — sidebar command-center build (2026-11-26).
// Every figure is real (broker / store) or explicitly labelled derived/SIMULATED
// or UNAVAILABLE. Nothing here fabricates a number.
'use strict';

// --- API base (no auth gate) -------------------------------------------------
const LOOPBACK_API_BASE = 'http://127.0.0.1:8000';
function _defaultApiBase() {
  const h = window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return LOOPBACK_API_BASE;
  // Served from the desk API's own host (a Render service) -> same-origin API,
  // so the dashboard always talks to the API that is actually serving it.
  if (/(^|\.)onrender\.com$/i.test(h)) return window.location.origin;
  return 'https://api.jamesgrey.cc';
}
const DEFAULT_API_BASE = _defaultApiBase();
let API_BASE = window.DASHBOARD_API_BASE || localStorage.getItem('jamesGreyApiBase') || DEFAULT_API_BASE;
let headers = {};

const FOCUS = ['NAS100.pro', 'US30.pro', 'DE30.pro', 'XAUUSD'];
let activeSymbol = FOCUS[3]; // default chart symbol

function isLoopbackHost() { return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'; }
function isValidApiBase(raw) {
  if (typeof raw !== 'string' || raw.length > 200) return false;
  let url; try { url = new URL(raw.trim()); } catch (e) { return false; }
  if (url.protocol === 'https:') return true;
  if (url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost')) return true;
  return false;
}
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&#34;' }[c]));
function money(v) { const n = Number(v || 0); const sign = n < 0 ? '-' : ''; return sign + '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function signMoney(v) { const n = Number(v || 0); return (n >= 0 ? '+' : '-') + '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `Request failed (${response.status})`);
  return body.data ?? body;
}
function setHealth(ok, msg) {
  const dot = $('healthDot'), txt = $('healthText');
  if (dot) dot.className = 'health-dot ' + (ok ? 'ok' : 'err');
  if (txt) { txt.textContent = msg; txt.className = 'status-text ' + (ok ? '' : 'check-fail'); }
  $('lastUpdated').textContent = ok ? `Live · ${new Date().toLocaleTimeString()}` : 'Desk unreachable';
}

// --- API config row -------------------------------------------------------
(function initApiConfig() {
  const input = $('apiToken'), save = $('saveApiConfig');
  if (!input || !save) return;
  const stored = localStorage.getItem('jamesGreyApiBase') || '';
  input.value = stored;
  save.addEventListener('click', () => {
    const raw = input.value.trim();
    if (!isValidApiBase(raw)) { input.setCustomValidity('API base must be https:// (or http:// for 127.0.0.1/localhost only)'); input.reportValidity(); return; }
    localStorage.setItem('jamesGreyApiBase', raw.trim());
    API_BASE = raw.trim();
    location.reload();
  });
})();

// --- View switching (top nav with dropdowns, 2026-12-02) -----------------
const views = Array.from(document.querySelectorAll('.view'));
const navTriggers = Array.from(document.querySelectorAll('.topnav [data-view]'));
const navMenu = $('navMenu');
const navToggle = $('navToggle');
function closeMobileNav() {
  if (navMenu) navMenu.classList.remove('open');
  if (navToggle) { navToggle.classList.remove('active'); navToggle.setAttribute('aria-expanded', 'false'); }
}
function showView(name, scrollToId) {
  views.forEach((v) => v.classList.toggle('is-active', v.id === `view-${name}`));
  navTriggers.forEach((l) => l.classList.toggle('is-active', l.dataset.view === name));
  if (name === 'home') refreshHome();
  if (name === 'agents') refreshAgents();
  if (name === 'accounts') { refreshLiveControl(); refreshAccounts(); }
  if (name === 'loop') refreshLoop();
  if (name === 'discipline') refreshPsych();
  if (name === 'calendar') refreshTradeCalendar();
  if (name === 'news') { refreshNews(); refreshNewsLive(); }
  if (name === 'intel') refreshIntel();
  if (scrollToId && $(scrollToId)) setTimeout(() => $(scrollToId).scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  else window.scrollTo({ top: 0 });
  closeMobileNav();
}
navTriggers.forEach((l) => l.addEventListener('click', () => showView(l.dataset.view, l.dataset.scrollto)));
// Dropdown menus: tap toggles .open (mobile + tap); CSS :hover opens on desktop.
Array.from(document.querySelectorAll('.nav-item.has-drop > .nav-link')).forEach((btn) => {
  btn.addEventListener('click', (e) => { e.stopPropagation(); btn.parentElement.classList.toggle('open'); });
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav-item.has-drop')) document.querySelectorAll('.nav-item.open').forEach((i) => i.classList.remove('open'));
});
if (navToggle) navToggle.addEventListener('click', () => {
  const open = navMenu.classList.toggle('open');
  navToggle.classList.toggle('active', open);
  navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
});

// --- Agent status (Agents view) -----------------------------------------
function agentCard(a) {
  return `<div class="agent-card"><strong>${esc(a.name || a.id)}</strong><div class="meta">${esc(a.role || '')}</div><div class="note">${esc(a.note || '')}</div></div>`;
}
async function refreshAgents() {
  try {
    const data = await api('/api/agents');
    const trading = (data.agents || []).filter((a) => a.status === 'trading');
    const free = (data.agents || []).filter((a) => a.status === 'free' || a.status === 'idle' || a.status === 'working');
    $('agentsTrading').innerHTML = trading.map(agentCard).join('') || '<div class="empty">No agent is trading now.</div>';
    $('agentsFree').innerHTML = free.map(agentCard).join('') || '<div class="empty">—</div>';
  } catch (e) {
    $('agentsTrading').innerHTML = `<div class="empty">Agent status unavailable: ${esc(e.message)}</div>`;
    $('agentsFree').innerHTML = '<div class="empty">—</div>';
  }
}

// --- KPI tiles ------------------------------------------------------------
function renderKpis(calSummary, today, openCount, limitPct) {
  const totalPnl = Number(calSummary?.realized_pnl || 0);
  $('kpiPnl').textContent = signMoney(totalPnl);
  $('kpiPnl').className = totalPnl >= 0 ? 'pos' : 'neg';
  $('kpiPnlSub').textContent = `${calSummary?.total_trades ?? 0} closed · ${calSummary?.win_rate_percent ?? 0}% win`;
  const daily = Number(today?.realized_pnl || 0);
  $('kpiDailyLoss').textContent = signMoney(daily);
  $('kpiDailyLoss').className = daily >= 0 ? 'pos' : 'neg';
  $('kpiDailyLossSub').textContent = limitPct != null ? `vs ${limitPct}% limit` : 'vs desk limit';
  $('kpiOpen').textContent = openCount;
  $('kpiOpenSub').textContent = 'across live accounts';
  $('kpiWinRate').textContent = `${calSummary?.win_rate_percent ?? 0}%`;
  $('kpiWinRateSub').textContent = `${calSummary?.wins ?? 0}W / ${calSummary?.losses ?? 0}L closed`;
}

// --- Live chart (SVG) + trade markers ----------------------------------
function drawChart(data) {
  const host = $('chartHost');
  const candles = data.candles || [];
  if (!data.available || !candles.length) {
    $('chartMeta').innerHTML = `<span class="tag">${esc(data.label || 'UNAVAILABLE')}</span><span>source: ${esc(data.source || '—')}</span><span>no candle data — chart not drawn</span>`;
    host.innerHTML = '<div class="empty">No candle data — nothing fabricated.</div>';
    return;
  }
  const W = 900, H = 320, padT = 18, padB = 30, padL = 8, padR = 56;
  const closes = candles.map((c) => c.close);
  const hi = Math.max(...candles.map((c) => c.high ?? c.close)), lo = Math.min(...candles.map((c) => c.low ?? c.close));
  const span = (hi - lo) || 1;
  const x = (i) => padL + (i / Math.max(1, candles.length - 1)) * (W - padL - padR);
  const y = (p) => padT + (1 - (p - lo) / span) * (H - padT - padB);

  // price line + area
  const line = closes.map((c, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(c).toFixed(1)}`).join(' ');
  const area = `${line} L${x(closes.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`;
  // gridlines
  const grid = [0.15, 0.5, 0.85].map((f) => { const gy = padT + f * (H - padT - padB); const gp = lo + f * span;
    return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="var(--line)" stroke-width="1"/>
            <text x="${W - padR + 6}" y="${gy + 4}" fill="var(--grey)" font-size="11" font-family="monospace">${gp.toFixed(2)}</text>`; }).join('');
  // time labels
  const timeLabels = [0, Math.floor(candles.length / 2), candles.length - 1].map((i) =>
    `<text x="${x(i)}" y="${H - 8}" fill="var(--grey)" font-size="10" font-family="monospace" text-anchor="middle">${new Date(candles[i].time * 1000).toLocaleTimeString()}</text>`).join('');

  // trade markers
  const markers = (data.markers || []).filter((m) => m.entry_price != null);
  const timeToIndex = (ts) => {
    if (!ts) return null;
    const t = Date.parse(ts); if (isNaN(t)) return null;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < candles.length; i++) { const d = Math.abs(candles[i].time * 1000 - t); if (d < bestD) { bestD = d; best = i; } }
    return bestD < 1000 * 60 * 60 * 12 ? best : null; // only mark within the chart window
  };
  const marks = [];
  for (const m of markers) {
    const xi = timeToIndex(m.opened_at || m.closed_at); if (xi == null) continue;
    const px = x(xi);
    const up = (m.pnl ?? 0) >= 0;
    if (m.status === 'CLOSED' && m.exit_price != null) {
      marks.push(`<line x1="${px}" y1="${y(m.entry_price)}" x2="${px}" y2="${y(m.exit_price)}" stroke="${up ? 'var(--good)' : 'var(--bad)'}" stroke-width="1.5" stroke-dasharray="3 3" opacity=".7"/>`);
      marks.push(`<circle cx="${px}" cy="${y(m.exit_price)}" r="4.5" fill="${up ? 'var(--good)' : 'var(--bad)'}"/>`);
    }
    marks.push(`<circle cx="${px}" cy="${y(m.entry_price)}" r="4.5" fill="var(--cream)" stroke="var(--bg)" stroke-width="1.5"/>`);
  }
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(data.symbol)} price with trades">
    ${grid}
    <path d="${area}" fill="rgba(201,169,106,.12)"/>
    <path d="${line}" fill="none" stroke="var(--gold)" stroke-width="1.75"/>
    ${marks.join('')}
    ${timeLabels}
  </svg>`;
  $('chartMeta').innerHTML =
    `<span class="tag">${esc(data.label || 'REAL')}</span><strong>${esc(data.symbol)}</strong>` +
    `<span>last ${Number.isFinite(closes[closes.length - 1]) ? closes[closes.length - 1].toFixed(2) : '—'}</span>` +
    `<span>source: ${esc(data.source || '—')}</span><span>${(data.markers || []).length} trade marker(s)</span>`;
}
async function refreshChart() {
  const tabs = $('symbolTabs');
  if (!tabs.dataset.built) {
    tabs.innerHTML = FOCUS.map((s) => `<button class="symbol-tab ${s === activeSymbol ? 'is-active' : ''}" data-sym="${esc(s)}">${esc(s.replace('.pro', ''))}</button>`).join('');
    tabs.addEventListener('click', (e) => { const b = e.target.closest('.symbol-tab'); if (!b) return; activeSymbol = b.dataset.sym; Array.from(tabs.children).forEach((c) => c.classList.toggle('is-active', c === b)); refreshChart(); });
    tabs.dataset.built = '1';
  }
  try {
    drawChart(await api(`/api/chart?symbol=${encodeURIComponent(activeSymbol)}&bars=120`));
  } catch (e) {
    $('chartMeta').textContent = `chart unavailable: ${e.message}`; $('chartHost').innerHTML = '<div class="empty">Chart unavailable.</div>';
  }
}

// --- P&L calendar (day → green/red) --------------------------------------
function renderPnlCalendar(days) {
  const el = $('pnlCalendar');
  if (!days || !days.length) { el.innerHTML = '<div class="empty">No closed trades yet.</div>'; $('pnlCalLabel').textContent = ''; return; }
  const shown = days.slice(0, 14);
  $('pnlCalLabel').textContent = `last ${shown.length}`;
  el.innerHTML = shown.map((d) => {
    const cls = d.realized_pnl > 0 ? 'win' : (d.realized_pnl < 0 ? 'loss' : 'flat');
    return `<div class="pnl-day ${cls}"><span class="d">${esc(d.day)}</span><span class="m">${d.wins}W/${d.losses}L · ${d.trades} trades</span><span class="v">${signMoney(d.realized_pnl)}</span></div>`;
  }).join('');
}

// --- Win rate by session --------------------------------------------------
async function refreshSessionStats() {
  try {
    const d = await api('/api/session-stats');
    const rows = d.sessions || [];
    if (!d.available || !rows.length) { $('sessionWinRate').innerHTML = '<div class="empty">UNAVAILABLE — no closed trades by session yet.</div>'; return; }
    $('sessionWinRate').innerHTML = rows.map((s) =>
      `<div class="session-bar"><div class="row"><strong>${esc(s.session)}</strong><span>${s.win_rate_percent}% · ${s.trades} trades · ${signMoney(s.pnl)}</span></div><div class="track"><i style="width:${Math.max(0, Math.min(100, s.win_rate_percent))}%"></i></div></div>`
    ).join('');
  } catch (e) { $('sessionWinRate').innerHTML = `<div class="empty">Session stats unavailable: ${esc(e.message)}</div>`; }
}

// --- Market bias ---------------------------------------------------------
async function refreshMarketBias() {
  try {
    const d = await api('/api/market-bias?symbols=' + encodeURIComponent(FOCUS.join(',')));
    const el = $('marketBias');
    el.innerHTML = FOCUS.map((sym) => {
      const b = d[sym] || {};
      const cls = !b.available ? 'unavail' : (b.bias === 'BULLISH' ? 'bull' : b.bias === 'BEARISH' ? 'bear' : 'neutral');
      return `<div class="bias-row ${cls}"><span class="sym">${esc(sym.replace('.pro', ''))}</span><span class="bias-tag">${esc(b.available ? b.bias : 'UNAVAILABLE')}</span><span class="bias-sub">${b.available ? `RSI ${b.rsi ?? '—'}${b.caution ? ' · ' + esc(b.caution) : ''}` : ''}</span></div>`;
    }).join('') + (el.dataset.hint !== '1' ? `<div class="side-note" style="margin-top:8px">Momentum read (SMA10/30 + RSI14) of recent price structure — derived/SIMULATED, not a forecast or a call.</div>` : '');
    el.dataset.hint = '1';
  } catch (e) { $('marketBias').innerHTML = `<div class="empty">Market bias unavailable: ${esc(e.message)}</div>`; }
}

// --- Macro & fundamentals window ----------------------------------------
async function refreshMacro() {
  try {
    const d = await api('/api/macro');
    const el = $('macroWindow');
    if (!d.available || !d.note) { el.innerHTML = '<div class="empty">UNAVAILABLE — agent has not published yet. The hourly auto-updater writes focus-instrument snapshots here.</div>'; $('macroUpdated').textContent = ''; return; }
    const sum = d.note.summary || {};
    $('macroUpdated').textContent = d.updated_at ? `updated ${new Date(d.updated_at).toLocaleString()}` : '';
    el.innerHTML = Object.entries(sum).map(([sym, v]) =>
      `<div class="macro-row"><span>${esc(sym)}</span>${v.last_close != null ? `<strong>${Number(v.last_close).toFixed(2)}</strong>` : `<strong class="unavail">UNAVAILABLE</strong>`}</div>`
    ).join('') + (d.note.note ? `<div class="side-note">${esc(d.note.note)}</div>` : '');
  } catch (e) { $('macroWindow').innerHTML = `<div class="empty">Macro window unavailable: ${esc(e.message)}</div>`; }
}

// --- News feed -----------------------------------------------------------
// /api/news = live RSS (Bloomberg/CNBC) merged with desk-published items,
// newest first. Item shape: {headline, source, url, timestamp}.
function renderNews(d, host, labelEl) {
  const items = d.items || [];
  if (!d.available || !items.length) {
    host.innerHTML = '<div class="empty">UNAVAILABLE — no live RSS or desk-published items yet.</div>';
    if (labelEl) labelEl.textContent = 'UNAVAILABLE';
    return;
  }
  host.innerHTML = items.map((n) => `<div class="news-item"><strong>${esc(n.headline || '—')}</strong><div class="meta">${esc(n.source || 'no source')}${n.url ? ' · ' + esc(n.url) : ''} · ${n.timestamp ? new Date(n.timestamp).toLocaleString() : ''}</div></div>`).join('');
  if (labelEl) labelEl.textContent = `${items.length} item(s) · live RSS + desk-published`;
}
async function refreshNews() {
  try {
    const d = await api('/api/news');
    renderNews(d, $('newsFeed'), $('newsLabel'));
    renderNews(d, $('newsFeedFull'), $('newsLabelFull'));
  } catch (e) {
    $('newsFeed').innerHTML = `<div class="empty">News unavailable: ${esc(e.message)}</div>`;
    $('newsFeedFull').innerHTML = `<div class="empty">News unavailable: ${esc(e.message)}</div>`;
  }
}

// --- Live loop decision table (home; auto-refreshes) --------------------
// Per instrument: direction + directional bias + confluence meter + result +
// the gate that decides it. Reads the latest GEX cycle; a fail-closed read,
// not a forecast or a call.
async function refreshLoopTable() {
  const host = $('loopTable'); if (!host) return;
  try {
    const s = await api('/api/loop/status');
    const lc = s.last_cycle;
    const meta = $('loopTableMeta');
    if (meta) { const on = !!s.running; meta.textContent = on ? 'RUNNING' : 'IDLE'; meta.className = 'badge ' + (on ? 'badge-live' : 'badge-safe'); }
    if (!lc) { host.innerHTML = '<div class="empty">No loop cycle yet.</div>'; return; }
    const ideas = (lc.ideas || []);
    if (!ideas.length) { host.innerHTML = '<div class="empty">No confluence data in this cycle.</div>'; return; }
    const rows = ideas.map((i) => {
      const c = i.confluence || {};
      const thr = c.threshold_pct != null ? c.threshold_pct : 75;
      const biasGate = (i.gates || []).find((g) => /bias/i.test(g.name || ''));
      const bias = i.directional_bias || (biasGate ? biasGate.detail : '—');
      const isTrade = i.status === 'TRADE' || !!i.executed;
      let why;
      if (i.executed) why = 'order sent' + (i.brackets ? ` · entry ${i.brackets.entry} / stop ${i.brackets.stop} / tp ${i.brackets.tp_3r}` : '');
      else if (isTrade && c.pct >= thr) why = `class-trade aligned (${c.pct}% ≥ ${thr}%)`;
      else why = i.no_trade_reason || ((i.gates || []).find((g) => !g.passed) || {}).detail || 'below confluence threshold';
      const conf = c.pct != null ? `${c.pct} / ${thr}% (${c.passed}/${c.stages})` : '—';
      const title = (i.gates || []).map((g) => `${g.name} ${g.passed ? 'pass' : 'fail'} — ${g.detail}`).join(' | ');
      return `<tr class="${c.pct >= thr ? 'at' : ''} ${i.executed ? 'sent' : ''}">
        <td class="sym">${esc(i.symbol)}</td>
        <td>${esc(i.direction || '—')}${i.mode ? `<span class="tag" style="margin-left:6px">M${esc(i.mode)}</span>` : ''}</td>
        <td class="bias">${esc(bias)}</td>
        <td class="conf">${esc(conf)}</td>
        <td><span class="res ${isTrade ? 'trade' : 'notrade'}">${esc(i.status || 'NO_TRADE')}</span></td>
        <td class="why" title="${esc(title)}">${esc(why)}</td>
      </tr>`;
    }).join('');
    host.innerHTML = `<table class="data-table loop-table"><thead><tr>
        <th>Instrument</th><th>Direction</th><th>Directional bias</th><th>Confluence</th><th>Result</th><th>Why</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
    host.dataset.cycle = lc.cycle_id;
  } catch (e) { host.innerHTML = `<div class="empty">Loop table unavailable: ${esc(e.message)}</div>`; }
}

// --- GM macro AI desk (home; auto-refreshes) ----------------------------
// Per instrument: real price + the macro factors that matter to it + a
// bullish/bearish/neutral macro verdict. A derived read, not a forecast.
const MD_NAMES = { NDX100: 'NAS100', US30: 'US30 (Dow)', GER30: 'DAX', XAUUSD: 'XAUUSD (Gold)' };
async function refreshMacroDesk() {
  const host = $('macroDesk'); if (!host) return;
  try {
    const d = await api('/api/macro/desk');
    const inst = d.instruments || {};
    const keys = Object.keys(inst);
    const meta = $('macroDeskMeta');
    if (meta) meta.textContent = d.as_of ? `as of ${new Date(d.as_of * 1000).toLocaleString()}` : 'no macro signal file';
    if (!keys.length) { host.innerHTML = '<div class="empty">UNAVAILABLE — no focus instruments.</div>'; return; }
    host.innerHTML = keys.map((sym) => {
      const v = inst[sym];
      const verdictCls = v.verdict === 'BULLISH' ? 'bull' : (v.verdict === 'BEARISH' ? 'bear' : 'neutral');
      const price = v.price != null ? Number(v.price).toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';
      const macroRows = (v.macro || []).map((r) =>
        `<div class="md-macro"><span class="md-sig">${esc(r.meaning)}</span><span class="md-val ${r.value === 'neutral' ? 'neutral' : (r.contributes === 'bullish' ? 'bull' : r.contributes === 'bearish' ? 'bear' : 'neutral')}" title="${esc(r.signal)}">${esc(r.value)}${r.contributes !== 'neutral' ? ` · ${esc(r.contributes)}` : ''}</span></div>`).join('');
      return `<div class="md-card">
        <div class="md-top"><div class="md-price"><strong>${esc(sym)} · ${esc(MD_NAMES[sym] || sym)}</strong><span class="md-src">price: ${esc(price)}</span></div>
        <span class="md-verdict ${verdictCls}">${esc(v.verdict)}</span></div>
        <div class="md-macro-list">${macroRows}</div>
        <div class="md-note">${esc(v.note)}</div>
      </div>`;
    }).join('');
  } catch (e) { host.innerHTML = `<div class="empty">Macro desk unavailable: ${esc(e.message)}</div>`; }
}

// --- Fresh news (live external market moves; /api/news/live) ------------
async function refreshNewsLive() {
  const host = $('newsLive'); if (!host) return;
  try {
    const d = await api('/api/news/live?limit=30');
    const items = d.items || [];
    const src = d.sources || {};
    const lab = $('newsLiveLabel');
    if (lab) lab.textContent = src.macroradar === 'real' ? 'live · MacroRadar' : 'UNAVAILABLE';
    if (!d.available || !items.length) { host.innerHTML = '<div class="empty">UNAVAILABLE — MacroRadar not reachable.</div>'; return; }
    host.innerHTML = items.map((n) =>
      `<div class="news-item"><strong>${esc(n.headline)}</strong>` +
      (n.sentence ? `<div class="news-sentence">${esc(n.sentence)}</div>` : '') +
      `<div class="meta">${esc(n.source || '—')}${n.url ? ' · <a href="' + esc(n.url) + '" target="_blank" rel="noopener">source</a>' : ''} · ${n.date ? new Date(n.date).toLocaleString() : ''}</div></div>`
    ).join('');
  } catch (e) { host.innerHTML = `<div class="empty">Fresh news unavailable: ${esc(e.message)}</div>`; }
}

// --- Active accounts -----------------------------------------------------
async function refreshActiveAccounts() {
  try {
    const data = await api('/api/accounts');
    const accounts = data.data || data || {};
    const entries = Object.entries(accounts).filter(([, a]) => (a.broker_status || {}).available);
    const el = $('activeAccounts');
    if (!entries.length) { el.innerHTML = '<div class="empty">No connected live accounts.</div>'; $('activeAccountsCount').textContent = '0 active'; return; }
    el.innerHTML = entries.map(([id, a]) =>
      `<div class="active-account"><div><div class="aid">${esc(id)}</div><div class="sub">${esc(a.broker || '')} · ${esc(a.server || '—')}</div></div><span class="badge ${a.account_type === 'live' ? 'badge-live' : 'badge-safe'}">${a.account_type === 'live' ? 'LIVE' : 'DEMO'}</span></div>`
    ).join('');
    $('activeAccountsCount').textContent = `${entries.length} active`;
  } catch (e) { $('activeAccounts').innerHTML = `<div class="empty">Accounts unavailable: ${esc(e.message)}</div>`; }
}

// --- Home aggregate ------------------------------------------------------
async function refreshHome() {
  let summary = {}, today = null, openCount = 0, limitPct = null;
  try {
    const cal = await api('/api/calendar/trades?days=30');
    summary = cal.summary || {};
    const days = cal.days || [];
    today = days.find((d) => d.day === new Date().toISOString().slice(0, 10)) || null;
    renderPnlCalendar(days);
  } catch (e) { renderPnlCalendar([]); }
  try {
    const accts = await api('/api/accounts');
    const accounts = accts.data || accts || {};
    let cap = null;
    for (const [id, a] of Object.entries(accounts)) {
      openCount += ((a.broker_status && a.broker_status.open_positions) || 0);
      cap = a.max_concurrent_positions != null ? cap ?? a.daily_loss_limit_percent : cap;
      if (a.daily_loss_limit_percent != null && cap == null) cap = a.daily_loss_limit_percent;
    }
    limitPct = cap;
    refreshActiveAccounts();
  } catch (e) { /* accounts unavailable */ }
  try {
    const status = await api('/api/status');
    $('modeBadge').textContent = status.execution_mode === 'simulation' ? 'SIMULATION ONLY' : String(status.execution_mode).toUpperCase();
  } catch (e) { /* keep badge */ }
  renderKpis(summary, today, openCount, limitPct);
  await refreshChart();
  await refreshSessionStats();
  await refreshMarketBias();
  await refreshMacro();
  await refreshNews();
  await refreshAgents();
  // New (2026-12-02): live loop table + GM macro desk + fresh news.
  refreshLoopTable();
  refreshMacroDesk();
  refreshNewsLive();
  setHealth(true, 'Desk healthy');
}

// --- Loop ----------------------------------------------------------------
async function refreshLoop() {
  try {
    const s = await api('/api/loop/status');
    const running = s.running;
    $('loopStatus').textContent = running ? 'RUNNING' : 'Idle';
    $('loopStatus').className = `badge ${running ? 'badge-live' : 'badge-safe'}`;
    const lc = s.last_cycle;
    if (lc) {
      const execs = (lc.executions || []).map((e) => `${e.account_id}:${e.sent ? 'sent' : 'blocked'}`).join(' · ');
      const rounds = (lc.improvements || []).map((r) => `<div class="line"><strong>${esc(r.baseline_idea_id)}</strong> — ${r.candidate_count} candidates, ${r.post_mortem_count} stop-outs · promoted ${ (r.promoted || []).length }, rejected ${ (r.rejected || []).length }</div>`).join('');
      $('loopLastCycle').innerHTML = `<div class="line"><strong>Cycle</strong> ${esc(lc.cycle_id)} — ${esc(new Date(lc.timestamp).toLocaleTimeString())}</div>` +
        `${execs ? `<div class="line"><strong>Executions</strong> ${esc(execs)}</div>` : ''}` +
        `${rounds ? `<div class="line" style="margin-top:6px"><strong>Improvement rounds</strong></div>${rounds}` : ''}` +
        `${(lc.errors || []).length ? `<div class="line" style="color:var(--bad)">Errors: ${esc(lc.errors.join(' · '))}</div>` : ''}`;
      $('loopLastCycle').className = '';
      renderConfluence(lc);
    } else { $('loopLastCycle').innerHTML = 'No loop cycle yet.'; $('loopLastCycle').className = 'empty'; renderConfluence(null); }
  } catch (e) { $('loopStatus').textContent = 'API not reachable'; $('loopStatus').className = 'badge'; }
}

// --- Confluence meter ------------------------------------------------------
function renderConfluence(lc) {
  const host = $('confluenceMeters');
  const meta = $('confluenceMeta');
  if (!host) return;
  if (!lc) { host.innerHTML = '<div class="empty">No loop cycle yet.</div>'; if (meta) meta.textContent = '—'; return; }
  const ideas = (lc.ideas || []).filter((i) => i && i.confluence);
  if (!ideas.length) { host.innerHTML = '<div class="empty">No confluence data in this cycle (pre-meter cycle).</div>'; if (meta) meta.textContent = '—'; return; }
  const thr = ideas[0].confluence.threshold_pct != null ? ideas[0].confluence.threshold_pct : 75;
  if (meta) meta.textContent = `class-trade ≥ ${thr}%`;
  const fx = (v) => (v == null ? '—' : Number(v).toFixed(2));
  host.innerHTML = ideas.map((i) => {
    const c = i.confluence;
    const at = c.pct >= c.threshold_pct;
    const executed = !!i.executed;
    const detail = (i.gates || []).map((g) => `${g.name} ${g.passed ? 'pass' : 'fail'} — ${g.detail}`).join(' | ');
    const brackets = i.brackets ? ` · entry ${fx(i.brackets.entry)} / stop ${fx(i.brackets.stop)} / tp ${fx(i.brackets.tp_3r)}` : '';
    let sub, badge = '';
    if (executed) { sub = `order sent${brackets}`; badge = 'SENT'; }
    else if (c.class_trade) { sub = i.execution_reason ? `class-trade blocked: ${i.execution_reason}${brackets}` : `class-trade eligible — guarded send pending${brackets}`; badge = 'CLASS'; }
    else { sub = i.no_trade_reason || i.status || 'NO_TRADE'; }
    const cls = ['conf-row', at ? 'at' : '', executed ? 'executed' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}" title="${esc(detail)}">
      <div class="row"><span><span class="sym">${esc(i.symbol)}</span>${i.direction ? `<span class="dir">${esc(i.direction)}</span>` : ''}</span>
      <span class="pct">${c.pct}%</span></div>
      <div class="conf-track" aria-hidden="true"><i style="width:${c.pct}%"></i><span class="tick" style="left:${c.threshold_pct}%"></span></div>
      <div class="conf-sub"><span class="conf-reason">${esc(sub)}</span>${badge ? `<span class="conf-badge">${badge}</span>` : ''}</div>
    </div>`;
  }).join('');
}
const jsonHeaders = { headers: { 'Content-Type': 'application/json' } };
const capField = (id) => { const v = $(id)?.value?.trim(); return v === '' ? null : Number(v); };
$('loopStart').addEventListener('click', async () => {
  const symbols = $('loopSymbols').value.split(',').map((s) => s.trim()).filter(Boolean);
  const liveAccounts = ($('loopLiveAccounts')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
  const payload = { ideas: [], symbols, live_accounts: liveAccounts, auto_improve: !!$('loopAutoImprove').checked, interval_seconds: Number($('loopInterval').value) || 60, execute: !!$('loopExecute').checked };
  try {
    await api('/api/loop/start', { method: 'POST', ...jsonHeaders, body: JSON.stringify(payload) });
    $('loopReport').textContent = 'Loop started.'; $('loopReport').style.color = 'var(--muted)';
    if ($('loopWatch').checked) setWatch(true);
    refreshLoop();
  } catch (e) { $('loopReport').textContent = `Loop start failed: ${e.message}`; $('loopReport').style.color = 'var(--bad)'; }
});
$('loopStop').addEventListener('click', async () => {
  try { await api('/api/loop/stop', { method: 'POST', ...jsonHeaders }); } catch (e) { /* may already be stopped */ }
  refreshLoop();
});
let watchTimer = null;
function setWatch(on) {
  if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
  if (!on) return;
  const seconds = Math.max(5, Number($('loopInterval').value) || 30);
  watchTimer = setInterval(() => { refreshLoop(); refreshHome(); }, seconds * 1000);
}
$('loopWatch').addEventListener('change', () => setWatch($('loopWatch').checked));

// --- Live control / accounts --------------------------------------------
function accountRowHTML(id, info, data) {
  const kill = (data.kill_switch || {})[id];
  const armed = !kill || kill.status === 'armed';
  const caps = [
    info.caps?.max_risk_per_trade_percent != null ? `risk ≤${info.caps.max_risk_per_trade_percent}%` : null,
    info.caps?.daily_loss_limit_percent != null ? `daily ≤${info.caps.daily_loss_limit_percent}%` : null,
    info.caps?.max_concurrent_positions != null ? `≤${info.caps.max_concurrent_positions} pos` : null,
  ].filter(Boolean).join(' · ') || 'caps: desk floors apply';
  const isLive = info.badge !== 'DEMO';
  return `<div class="live-account" data-account="${esc(id)}">
    <div class="live-account-top"><span class="badge ${isLive ? 'badge-live' : 'badge-safe'}">${esc(info.badge)}</span><strong>${esc(id)}</strong>
      ${!armed ? `<span class="kill-reason">KILLED — ${esc((kill && kill.reason) || 'unknown')}</span>` : ''}</div>
    <div class="live-account-line">${caps}</div>
    <div class="live-account-line muted">${esc((info.roles || []).join(', ') || 'no role grants')}</div>
    ${info.reasons && !info.live_capable ? `<div class="live-account-line muted not-capable">${esc(info.reasons.join(' · '))}</div>` : ''}
    <div class="live-account-actions">
      ${armed ? `<button class="btn btn-small btn-danger" data-action="kill" data-account="${esc(id)}" type="button">Kill</button>` : `<button class="btn btn-small" data-action="rearm" data-account="${esc(id)}" type="button">Re-arm</button>`}
      <button class="btn btn-small btn-ghost" data-action="${isLive ? 'demote' : 'promote'}" data-account="${esc(id)}" type="button">${isLive ? 'Demote to demo' : 'Promote to live'}</button>
    </div></div>`;
}
async function refreshLiveControl() {
  try {
    const data = await api('/api/live-control');
    const capable = Object.values(data.accounts).filter((a) => a.live_capable).length;
    $('liveControlStatus').textContent = capable ? `${capable} LIVE-CAPABLE` : 'LIVE EXECUTION OFF';
    $('liveControlStatus').className = `badge ${capable ? 'badge-live' : 'badge-safe'}`;
    $('liveAccounts').innerHTML = Object.entries(data.accounts).map(([id, info]) => accountRowHTML(id, info, data)).join('');
    $('liveControlError').hidden = true;
  } catch (e) { $('liveControlStatus').textContent = 'ENDPOINTS NOT DEPLOYED'; $('liveControlStatus').className = 'badge'; $('liveAccounts').innerHTML = `<div class="empty">Live control unreachable: ${esc(e.message)}</div>`; }
}
let killArm = { account: null, timer: null };
$('liveAccounts').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]'); if (!btn) return;
  const id = btn.dataset.account, action = btn.dataset.action;
  try {
    if (action === 'kill') {
      if (killArm.account === id) { clearTimeout(killArm.timer); killArm = { account: null, timer: null }; await api('/api/live-control/kill-switch/trip', { method: 'POST', ...jsonHeaders, body: JSON.stringify({ account_id: id, actor: 'dashboard', reason: 'manual_dashboard' }) }); refreshLiveControl(); }
      else { clearTimeout(killArm.timer); killArm = { account: id, timer: setTimeout(() => { killArm = { account: null, timer: null }; refreshLiveControl(); }, 4000) }; btn.textContent = 'Click again to KILL'; btn.classList.add('confirming'); }
      return;
    }
    if (action === 'rearm') { if (!window.confirm(`Re-arm the kill switch for ${id}? Orders may be sent again, still subject to every cap.`)) return; await api('/api/live-control/kill-switch/arm', { method: 'POST', ...jsonHeaders, body: JSON.stringify({ account_id: id, actor: 'dashboard' }) }); refreshLiveControl(); return; }
    if (action === 'promote' || action === 'demote') {
      const type = action === 'promote' ? 'live' : 'demo';
      if (action === 'promote' && !window.confirm(`Promote ${id} to LIVE? Requires all three hard caps.`)) return;
      await api(`/api/live-control/accounts/${encodeURIComponent(id)}/type`, { method: 'POST', ...jsonHeaders, body: JSON.stringify({ account_type: type }) });
      refreshLiveControl();
    }
  } catch (err) { $('liveControlError').textContent = `Live control: ${err.message}`; $('liveControlError').hidden = false; }
});
function renderAccounts(accounts) {
  const ids = Object.keys(accounts);
  $('brkAccounts').innerHTML = ids.map((id) => {
    const a = accounts[id]; const bs = a.broker_status || {};
    const liveCapable = bs.available && a.account_type === 'live';
    return `<div class="brk-account"><div><span class="badge ${a.account_type === 'live' ? (liveCapable ? 'badge-live' : 'badge-safe') : 'badge-safe'}">${esc(a.account_type.toUpperCase())}</span><span class="badge">${esc(bs.available ? 'connected' : (bs.reason || 'disconnected'))}</span></div><div><strong>${esc(id)}</strong><div class="meta">${esc(a.broker)} · ${esc(a.server || '—')}</div></div><div class="sub" style="flex-basis:100%;font-size:11px;color:var(--grey)">${liveCapable ? 'LIVE-CAPABLE' : 'not live-capable'}</div></div>`;
  }).join('') || '<div class="empty">No accounts yet.</div>';
}
async function refreshAccounts() {
  try { renderAccounts((await api('/api/accounts')).data || {}); } catch (e) { $('brkAccounts').innerHTML = `<div class="empty">Accounts unavailable: ${esc(e.message)}</div>`; }
}
$('brkLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('brkAccountId').value.trim(); if (!id) return;
  try {
    await api('/api/accounts/login', { method: 'POST', ...jsonHeaders, body: JSON.stringify({
      account_id: id, account_type: $('brkType').value, broker: $('brkBroker').value,
      server: $('brkServer').value.trim() || $('brkBroker').value, currency: 'USD',
      login: $('brkLogin').value.trim(), password: $('brkPassword').value.trim(),
      max_risk_per_trade_percent: capField('brkMaxRisk'), daily_loss_limit_percent: capField('brkDailyLoss'),
      max_concurrent_positions: capField('brkMaxPos'), max_position_value: capField('brkMaxPosValue'),
    }) });
    $('brkError').hidden = true; await refreshAccounts();
  } catch (err) { $('brkError').textContent = err.message; $('brkError').hidden = false; }
});

// --- Psych / discipline --------------------------------------------------
function psychScoreClass(s) { return s >= 85 ? 'good' : s >= 60 ? 'warn' : 'bad'; }
async function refreshPsych() {
  try {
    const data = await api('/api/psych/trades');
    const reports = data.reports || [];
    const team = data.team || {};
    $('psychTrades').textContent = reports.length;
    $('psychScore').textContent = (team.avg_discipline_score ?? 0).toFixed(0);
    $('psychTilt').textContent = team.tilt_state === 'elevated' ? 'Elevated' : 'Stable';
    $('psychTilt').className = team.tilt_state === 'elevated' ? 'value-bad' : 'value-safe';
    const freq = team.flag_frequency || {};
    $('psychFlags').innerHTML = Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([n, c]) =>
      `<span class="psych-flag ${['revenge', 'rule_violation'].includes(n) ? 'critical' : ['tilt', 'overtrading', 'size_creep', 'stop_moved_wide', 'chasing'].includes(n) ? 'warning' : 'info'}">${esc(n.replaceAll('_', ' '))} ×${c}</span>`
    ).join('') || '<span class="muted">No flags across the desk</span>';
    $('psychTradesList').innerHTML = reports.slice().reverse().map((r) =>
      `<div class="psych-trade"><div><strong>${esc(r.trade_id)}</strong><div class="meta">${esc(r.symbol)} · ${esc(r.side || '—')}</div></div><div class="score ${psychScoreClass(r.discipline_score)}">${r.discipline_score.toFixed(0)}</div><div class="flags">${(r.flags || []).map((f) => `<span class="${f.severity}">${esc(f.name.replaceAll('_', ' '))}</span>`).join('') || '<span class="muted">clean</span>'}</div></div>`
    ).join('');
    $('psychStatus').textContent = reports.length ? `${reports.length} trades` : 'No closed trades';
  } catch (e) { $('psychStatus').textContent = 'API not reachable'; $('psychStatus').className = 'badge'; }
}
$('psychAgentRun').addEventListener('click', async () => {
  try {
    const data = await api('/api/psych/trades');
    const trades = (data.reports || []).map((r) => ({ trade_id: r.trade_id, symbol: r.symbol, side: r.side, entry_ts: r.entry_ts, exit_ts: r.exit_ts, entry_price: r.entry_price, exit_price: r.exit_price, volume: r.volume, pnl: r.pnl, stop_loss: r.stop_loss, take_profit: r.take_profit }));
    const res = await api('/api/psych/agent', { method: 'POST', ...jsonHeaders, body: JSON.stringify({ trades, use_llm: false }) });
    const plan = (res.improvement_plan || []).map((p) => `<li>${esc(p.recommendation || p.issue || p)}</li>`).join('');
    $('psychPlan').innerHTML = plan ? `<h3>Improvement plan</h3><ul class="evidence-list">${plan}</ul>` : '<div class="empty">No improvement plan generated.</div>';
  } catch (e) { $('psychPlan').innerHTML = `<div class="empty">Psych agent unavailable: ${esc(e.message)}</div>`; }
});

// --- Research idea → rule ------------------------------------------------
$('ideaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('ideaResult'); out.innerHTML = '<div class="empty">Compiling…</div>';
  try {
    const data = await api('/api/research/ideas', { method: 'POST', ...jsonHeaders, body: JSON.stringify({ text: $('ideaText').value.trim(), source_ids: [] }) });
    const spec = data.spec, val = data.validation;
    out.innerHTML = `<div class="idea-spec">
      <div class="idea-chips">${[spec.symbol ? `symbol ${spec.symbol}` : 'no symbol', `direction ${spec.direction}`, spec.risk_percent != null ? `risk ${spec.risk_percent}%` : 'risk unset', spec.target_rr != null ? `target ${spec.target_rr}R` : 'target unset'].map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
      <div class="idea-status ${val.valid ? 'ok' : 'fail'}">${val.valid ? 'Valid against desk floors' : `Rejected — ${val.reasons.map(esc).join(' · ')}`}</div>
      ${spec.missing?.length ? `<div class="idea-status fail">Incomplete: ${spec.missing.map(esc).join(', ')}</div>` : ''}
    </div>`;
  } catch (err) { out.innerHTML = `<div class="error-line" style="margin:0">${esc(err.message)}</div>`; }
});

// --- Trade calendar ------------------------------------------------------
async function refreshTradeCalendar() {
  try {
    const d = await api('/api/calendar/trades?days=30');
    const days = d.days || [], sum = d.summary || {};
    $('calendarTradeDays').innerHTML = days.map((dd) => {
      const cls = dd.wins >= dd.losses ? 'win' : 'loss';
      return `<div class="trade-day"><div class="day">${esc(dd.day)}</div><div class="line"><strong>P&amp;L:</strong> <span class="${cls}">${signMoney(dd.realized_pnl)}</span></div><div class="line"><strong>Win rate:</strong> ${dd.win_rate_percent}% (${dd.wins}W/${dd.losses}L)</div><div class="line"><strong>Symbols:</strong> ${(dd.symbols || []).join(', ') || '—'}</div></div>`;
    }).join('') || '<div class="empty">No closed trades yet.</div>';
    $('calendarTradeSummary').innerHTML = `<strong>Desk:</strong> ${sum.total_trades || 0} trades · ${signMoney(sum.realized_pnl || 0)} · win rate ${sum.win_rate_percent || 0}%`;
  } catch (e) { $('calendarTradeDays').innerHTML = `<div class="empty">Trade calendar unavailable: ${esc(e.message)}</div>`; }
}

// --- Header actions ------------------------------------------------------
$('runAnalysis').addEventListener('click', async () => {
  $('runAnalysis').disabled = true;
  try { await api('/api/analysis/run', { method: 'POST', ...jsonHeaders, body: JSON.stringify({ symbol: 'XAUUSD' }) }); refreshHome(); } catch (e) { setHealth(false, `analysis failed: ${e.message}`); } finally { $('runAnalysis').disabled = false; }
});
$('pauseDesk').addEventListener('click', async () => {
  try { await api('/api/controls/pause', { method: 'POST' }); $('pauseDesk').textContent = 'Paused'; } catch (e) { setHealth(false, e.message); }
});

// --- Init + background poller ------------------------------------------
(function init() {
  showView('home');
  const homeActive = () => $('view-home').classList.contains('is-active');
  // Fast poll (30s): the loop table + live chart, so the home
  // page tracks the GEX loop as it refreshes.
  setInterval(() => { if (!homeActive()) return; refreshLoopTable(); refreshChart(); }, 30000);
  // Slower poll (2min): the external GM macro desk + fresh news (throttled so
  // we don't hammer MacroRadar / Yahoo while the tab sits open).
  setInterval(() => { if (!homeActive()) return; refreshMacroDesk(); refreshNewsLive(); }, 120000);
})();

// --- Intelligence desk ---------------------------------------------------
const _intelBlock = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
function _empty(msg) { return `<div class="empty">${esc(msg)}</div>`; }

async function refreshIntel() {
  await Promise.allSettled([
    _intelBriefing(), _intelBias(), _intelFocus(), _intelHeadlines(),
    _intelCalendar(), _intelScenario(), _intelCot(),
  ]);
}
async function _intelBriefing() {
  try {
    const d = await api('/api/macro/briefing');
    const r = d.regime || {};
    _intelBlock('macroBriefingWhen', `· ${new Date().toLocaleTimeString()}`);
    const moving = (d.whats_moving || []).slice(0, 5).map((m) =>
      `<div class="item"><span>${esc(m.name || m.slug || m.title || m.series)}</span><span class="muted">${esc(m.sentence || m.description || '')}</span></div>`).join('');
    _intelBlock('macroBriefing', `<div class="regime-row">
        <span>Growth <b>${esc(r.growth || '—')}</b></span>
        <span>Market <b>${esc(r.market || '—')}</b></span>
        <span>Inflation <b>${esc(r.inflation || '—')}</b></span>
        <span>Sentiment <b>${esc(d.sentiment?.label || '—')}</b></span>
        <span>Recession6m <b>${d.recession_6m != null ? (d.recession_6m * 100).toFixed(1) + '%' : '—'}</b></span>
      </div>${moving ? '<div class="subhead">Moving now</div>' + moving : ''}
      ${d.available ? '' : _empty('UNAVAILABLE — MacroRadar unreachable')}`);
  } catch (e) { _intelBlock('macroBriefing', _empty(`unavailable (${e.message})`)); }
}
async function _intelBias() {
  try {
    const d = await api('/api/bias/tracker');
    const rows = (d.symbols || []).map((s) =>
      `<div class="item"><span><b>${esc(s.symbol)}</b> ${esc(s.status)}</span><span class="muted">${esc(s.blocking_gate || s.note || '')}</span></div>`).join('');
    _intelBlock('biasTracker', rows || _empty('no cycle data yet'));
  } catch (e) { _intelBlock('biasTracker', _empty(`unavailable (${e.message})`)); }
}
async function _intelFocus() {
  try {
    const d = await api('/api/focus');
    _intelBlock('focusList', (d.symbols || []).map((s) =>
      `<button class="chip" data-sym="${esc(s)}" title="click to remove">${esc(s)} ✕</button>`).join(' '));
  } catch (e) { _intelBlock('focusList', _empty(`unavailable (${e.message})`)); }
}
async function _intelHeadlines() {
  try {
    const d = await api('/api/headlines');
    const items = (d.items || []).slice(0, 12).map((m) =>
      `<div class="item"><span><b>${esc(m.name || m.slug || m.title)}</b> ${esc(m.change != null ? m.change : '')}</span><span class="muted">${esc(m.sentence || m.description || '')}</span></div>`).join('');
    _intelBlock('headlines', (d.available && items) ? items : _empty(d.note || 'UNAVAILABLE'));
  } catch (e) { _intelBlock('headlines', _empty(`unavailable (${e.message})`)); }
}
async function _intelCalendar() {
  try {
    const d = await api('/api/calendar/economic');
    const cal = d.calendar || {};
    const row = (x) => `<div class="item"><span>${esc(x.event_date || '')}</span><span class="muted">${esc(x.title || '')}${x.source ? ' · ' + esc(x.source) : ''}</span></div>`;
    const upcoming = (cal.upcoming || []).slice(0, 12).map(row).join('');
    const recent = (cal.recent || []).slice(0, 12).map(row).join('');
    if (!upcoming && !recent) {
      _intelBlock('econCalendar', _empty(d.available === false ? 'UNAVAILABLE — calendar source unreachable' : 'No economic events'));
      return;
    }
    _intelBlock('econCalendar',
      (upcoming ? '<div class="subhead">Upcoming</div>' + upcoming : '') +
      (recent ? '<div class="subhead">Recent</div>' + recent : ''));
  } catch (e) { _intelBlock('econCalendar', _empty(`unavailable (${e.message})`)); }
}
async function _intelScenario() {
  try {
    const d = await api('/api/scenario');
    const items = (d.studies || []).map((s) =>
      `<div class="item"><span><b>${esc(s.title || s.slug)}</b></span><span class="muted">${esc(s.question || '')}</span></div>`).join('');
    _intelBlock('scenarioDesk', items || _empty('UNAVAILABLE — no scenario studies'));
  } catch (e) { _intelBlock('scenarioDesk', _empty(`unavailable (${e.message})`)); }
}
async function _intelCot() {
  // COT stays fail-closed: UNAVAILABLE unless the desk has a live COT source
  // configured (JG_COT_FEED) — /api/cot returns real data in that case.
  let cotBlock = '<div class="subhead">COT / DMX</div>';
  try {
    const cot = await api('/api/cot');
    if (cot.available) {
      cotBlock += `<div class="item"><span class="muted">${esc(cot.label || 'REAL')} — ${esc(cot.note || '')}</span></div>`;
      const payload = cot.data || {};
      const rows = Array.isArray(payload.rows) ? payload.rows : (Array.isArray(payload.data) ? payload.data : null);
      if (rows && rows.length) {
        const fmt = (x) => (x == null ? '—' : Number(x).toLocaleString());
        const rw = (rows[0].report_date_as_yyyy_mm_dd || '').slice(0, 10);
        cotBlock += `<div class="item"><span class="muted">${esc(cot.label || 'REAL')}: ${rows.length} row(s)${rw ? ' · report week ' + rw : ''}</span></div>`;
        cotBlock += rows.slice(0, 8).map((r) => {
          if (r.market_and_exchange_names != null) {
            return `<div class="item" style="gap:4px;flex-direction:column;align-items:flex-start"><span><b>${esc(r.market_and_exchange_names)}</b> <span class="muted">· OI ${fmt(r.open_interest_all)}</span></span>` +
              `<span class="muted" style="font-size:11px">comm ${fmt(r.comm_positions_long_all)}/${fmt(r.comm_positions_short_all)} · noncomm ${fmt(r.noncomm_positions_long_all)}/${fmt(r.noncomm_positions_short_all)}</span></div>`;
          }
          return `<div class="item"><span>${esc(Object.entries(r).map(([k, val]) => `${k}=${val}`).join(', '))}</span></div>`;
        }).join('');
        if (rows.length > 8) cotBlock += `<div class="item"><span class="muted">… +${rows.length - 8} more rows</span></div>`;
      } else if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
        cotBlock += `<div class="item"><span class="muted">${esc(payload.format || 'json')} payload</span></div>` +
          `<pre class="analyst-out" style="max-height:220px;overflow:auto">${esc(JSON.stringify(payload.data, null, 1))}</pre>`;
      } else {
        cotBlock += `<div class="item"><span class="muted">source: ${esc(cot.source || '')}</span></div>`;
      }
    } else {
      cotBlock += `<div class="item"><span class="muted">UNAVAILABLE — ${esc(cot.note || 'no source')}</span></div>`;
    }
  } catch (e) {
    cotBlock += `<div class="item"><span class="muted">UNAVAILABLE — ${esc(e.message)}</span></div>`;
  }
  // Seasonality: live Yahoo month/weekday averages, always rendered in its own
  // sub-block so the card is not dominated by an unavailable COT read.
  let seaBlock = '<div class="subhead">Seasonality · live Yahoo</div>';
  try {
    const sea = await api('/api/seasonality?symbol=' + encodeURIComponent(activeSymbol));
    if (sea.available) {
      const byMonth = Object.entries(sea.avg_monthly_return_pct || {})
        .map(([m, v]) => (v != null ? `M${m}:${v}%` : '')).filter(Boolean).join(' · ');
      const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const byWeekday = Object.entries(sea.avg_daily_return_pct_by_weekday || {})
        .map(([w, v]) => (v != null ? `${dayNames[Number(w)] || 'W' + w}:${v}%` : '')).filter(Boolean).join(' · ');
      seaBlock += `<div class="item"><span><b>${esc(sea.symbol)}</b> · ${esc(sea.proxy)} · ${sea.sample_days} days</span></div>` +
        (byMonth ? `<div class="item"><span>avg monthly return</span><span class="muted">${esc(byMonth)}</span></div>` : '') +
        (byWeekday ? `<div class="item"><span>avg by weekday</span><span class="muted">${esc(byWeekday)}</span></div>` : '') +
        `<div class="item"><span class="muted">${esc(sea.note || '')}</span></div>`;
    } else {
      seaBlock += `<div class="item"><span class="muted">${esc(sea.note || 'no seasonality data')}</span></div>`;
    }
  } catch (e) {
    seaBlock += `<div class="item"><span class="muted">UNAVAILABLE — ${esc(e.message)}</span></div>`;
  }
  _intelBlock('cotSeasonal', cotBlock + seaBlock);
}

// Focus list add/remove.
function _intelFocusAdd() {
  const v = ($('focusInput')?.value || '').trim().toUpperCase();
  if (!v) return;
  api('/api/focus').then(async (d) => { await api('/api/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: [...(d.symbols || []), v] }) }); _intelFocus(); }).catch(() => {});
}
async function _intelFocusRemove(sym) {
  const d = await api('/api/focus').catch(() => ({ symbols: [] }));
  await api('/api/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: (d.symbols || []).filter((x) => x !== sym) }) }).catch(() => {});
  _intelFocus();
}
// Analyst ask.
async function _analystAsk() {
  const q = ($('analystQ')?.value || '').trim();
  if (!q) return;
  _intelBlock('analystA', '<div class="empty">Thinking…</div>');
  try {
    const d = await api('/api/analyst/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) });
    _intelBlock('analystA', `<pre class="analyst-out">${esc(d.answer || d.error)}</pre>`);
  } catch (e) { _intelBlock('analystA', _empty(`error: ${e.message}`)); }
}
// Monthly report.
async function _intelMonthly() {
  try {
    const d = await api('/api/reports/monthly');
    const fills = (d.fills || []).slice(0, 5).map((f) =>
      `<div class="item"><span>${esc(f.symbol || f.ticker || '?')}</span><span class="muted">${esc(f.side || f.action || '')} ${esc(f.quantity || '')}</span></div>`).join('');
    _intelBlock('monthlyReport', `
      <div class="regime-row">
        <span>${esc(d.month)}</span><span>fills <b>${d.total_fills}</b></span>
        <span>P&amp;L <b>${d.realized_pnl_sum != null ? money(d.realized_pnl_sum) : '—'}</b></span>
        <span>win rate <b>${d.win_rate != null ? d.win_rate + '%' : '—'}</b></span>
      </div>
      ${d.accounts?.length ? `<div class="subhead">Accounts</div><div class="item"><span>${esc(d.accounts.join(', '))}</span></div>` : ''}
      ${fills || '<div class="item"><span class="muted">no fills this month yet</span></div>'}`);
  } catch (e) { _intelBlock('monthlyReport', _empty(`unavailable (${e.message})`)); }
}

// --- Login gate removed (2026-11-28): all /api/* routes are public. ----------

(function initIntel() {
  const ir = $('intelRefresh'); if (ir) ir.addEventListener('click', () => refreshIntel());
  const fa = $('focusAdd'); if (fa) fa.addEventListener('click', _intelFocusAdd);
  const fi = $('focusInput'); if (fi) fi.addEventListener('keydown', (e) => { if (e.key === 'Enter') _intelFocusAdd(); });
  const aa = $('analystAsk'); if (aa) aa.addEventListener('click', _analystAsk);
  document.addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) _intelFocusRemove(c.dataset.sym); });
})();
