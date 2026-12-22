// =====================================================================
//  BINGO — versão Google Sheets (Apps Script)
//  Jogadores:     URL-DO-APP
//  Apresentador:  URL-DO-APP?p=host
//  Cartaz QR:     URL-DO-APP?p=qr
// =====================================================================

const PIN = '1234';                               // <<< TROQUE a senha do apresentador
const TITULO_PADRAO = 'Cartela cheia';
const PREMIOS_PADRAO = { lines: 0, full: 1 };     // só cartela cheia (mude no painel: mais lugares, linhas/colunas)

// ---------------- páginas ----------------
function doGet(e) {
  const p = String((e && e.parameter && e.parameter.p) || '').toLowerCase();
  const file = p === 'host' ? 'Apresentador' : p === 'qr' ? 'Cartaz' : 'Jogador';
  const t = HtmlService.createTemplateFromFile(file);
  t.appUrl = ScriptApp.getService().getUrl();
  return t.evaluate()
    .setTitle('Bingo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setFaviconUrl('https://fonts.gstatic.com/s/e/notoemoji/latest/1f3b1/512.png');
}
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

// ---------------- armazenamento (cache + planilha) ----------------
const CACHE_KEY = 'bingo_estado';
const CHUNK = 45000;

function ss_() {
  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
  if (ss) return ss;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  ss = SpreadsheetApp.create('Bingo — dados');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}
function aba_(ss, nome) { return ss.getSheetByName(nome) || ss.insertSheet(nome); }

function load_() {
  const c = CacheService.getScriptCache().get(CACHE_KEY);
  if (c) return JSON.parse(c);
  const sh = ss_().getSheetByName('_estado');
  if (sh && sh.getLastRow() > 0) {
    const txt = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => r[0]).join('');
    if (txt) { CacheService.getScriptCache().put(CACHE_KEY, txt, 21600); return JSON.parse(txt); }
  }
  return freshGame_(null, false);
}

function save_(G, planilha) {
  G.v = (G.v || 0) + 1;
  const txt = JSON.stringify(G);
  CacheService.getScriptCache().put(CACHE_KEY, txt, 21600);
  const ss = ss_();
  const sh = aba_(ss, '_estado');
  const rows = [];
  for (let i = 0; i < txt.length; i += CHUNK) rows.push([txt.slice(i, i + CHUNK)]);
  sh.clear();
  sh.getRange(1, 1, rows.length, 1).setNumberFormat('@').setValues(rows);
  if (!sh.isSheetHidden()) sh.hideSheet();
  if (planilha) writeSheets_(G, ss);
}

// abas legíveis para acompanhar o jogo pela planilha
function writeSheets_(G, ss) {
  const pl = Object.values(G.players);
  const j = aba_(ss, 'Jogadores');
  j.clear();
  const rows = [['Nome', 'Prêmios', 'Cartela (linhas B / I / N / G / O)']].concat(
    pl.map((p) => [p.name, heldOf_(G, p.id).join(' + '), p.card.map((r) => r.join(' ')).join('  |  ')]));
  j.getRange(1, 1, rows.length, 3).setValues(rows);
  j.getRange(1, 1, 1, 3).setFontWeight('bold');

  const pz = aba_(ss, 'Prêmios');
  pz.clear();
  const prow = [['Prêmio', 'Ganhador', 'Obs.']].concat(
    G.prizes.map((p) => [p.label, p.winners.map((id) => nameOf_(G, id)).join(', '), p.transferred ? 'presente foi para a cartela cheia' : '']));
  pz.getRange(1, 1, prow.length, 3).setValues(prow);
  pz.getRange(1, 1, 1, 3).setFontWeight('bold');

  const sb = aba_(ss, 'Sorteio');
  sb.clear();
  const brow = [['Ordem', 'Bola']].concat(G.balls.map((n, i) => [i + 1, 'BINGO'[Math.min(4, Math.floor((n - 1) / 15))] + n]));
  sb.getRange(1, 1, brow.length, 2).setValues(brow);
  sb.getRange(1, 1, 1, 2).setFontWeight('bold');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---------------- jogo ----------------
function newId_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function rnd_(n) { return Math.floor(Math.random() * n); }

function fullPrize_(k) { return { id: 'F' + k, kind: 'full', label: k ? 'Cartela cheia (' + (k + 1) + 'º)' : 'Cartela cheia', winners: [] }; }
function newPrizes_(cfg) {
  const p = [];
  for (let k = 0; k < cfg.lines; k++) p.push({ id: 'L' + k, kind: 'line', label: 'Linha ou coluna (' + (k + 1) + 'º)', winners: [] });
  for (let k = 0; k < Math.max(1, cfg.full); k++) p.push(fullPrize_(k));
  return p;
}
function newCard_(used) {
  for (;;) {
    const cols = [0, 1, 2, 3, 4].map((c) => {
      const nums = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
      for (let i = nums.length - 1; i > 0; i--) { const j = rnd_(i + 1); const t = nums[i]; nums[i] = nums[j]; nums[j] = t; }
      return nums.slice(0, 5).sort((a, b) => a - b);
    });
    const card = [0, 1, 2, 3, 4].map((r) => cols.map((col) => col[r]));
    const key = card.join(';');
    if (!used.has(key)) { used.add(key); return card; }
  }
}
function freshGame_(old, keepPlayers) {
  const G = {
    v: old ? old.v : 0,
    title: old ? old.title : TITULO_PADRAO,
    cfg: old ? old.cfg : PREMIOS_PADRAO,
    gameId: newId_(), phase: 'lobby', balls: [], events: [], pending: null, tieDraws: {}, players: {},
  };
  G.prizes = newPrizes_(G.cfg);
  if (keepPlayers && old) {
    const used = new Set();
    Object.values(old.players).forEach((p) => { G.players[p.id] = { id: p.id, name: p.name, card: newCard_(used), lineDone: false, declinedFull: false }; });
  }
  return G;
}

const R5 = [0, 1, 2, 3, 4];
const LINES = R5.map((r) => R5.map((c) => [r, c])).concat(R5.map((c) => R5.map((r) => [r, c])));
const ALL = Array.from({ length: 25 }, (_, k) => [Math.floor(k / 5), k % 5]);
function filled_(pl, cells, set) { return cells.every((rc) => set.has(pl.card[rc[0]][rc[1]])); }
function complete_(pl, pr, set) { return pr.kind === 'full' ? filled_(pl, ALL, set) : LINES.some((l) => filled_(pl, l, set)); }

function prizeById_(G, id) { return G.prizes.find((p) => p.id === id); }
function nameOf_(G, id) { return G.players[id] ? G.players[id].name : '?'; }
function holdsFull_(G, pl) { return G.prizes.some((p) => p.kind === 'full' && p.winners.indexOf(pl.id) >= 0); }
function lineHeld_(G, pl) { return G.prizes.find((p) => p.kind !== 'full' && p.winners.indexOf(pl.id) >= 0 && !p.transferred); }
function heldOf_(G, id) { return G.prizes.filter((p) => p.winners.indexOf(id) >= 0 && !p.transferred).map((p) => p.label); }
function eligible_(G, pl, pr) {
  if (holdsFull_(G, pl)) return false;
  if (pr.kind === 'full') return !pl.declinedFull;
  return !pl.lineDone; // cada pessoa leva no máximo uma linha/coluna
}

function give_(G, pr, pl) {
  pr.winners = [pl.id];
  if (pr.kind !== 'full') pl.lineDone = true;
  G.events.push({ kind: 'win', label: pr.label, names: [pl.name], ids: [pl.id] });
  G.phase = 'win';
}
function award_(G, pr, pl) {
  if (pr.kind === 'full' && lineHeld_(G, pl)) { G.pending = { type: 'choice', prize: pr.id, id: pl.id }; return true; }
  give_(G, pr, pl);
  return false;
}
function evaluate_(G) {
  if (G.pending) return;
  const set = new Set(G.balls);
  for (const pr of G.prizes) {
    if (pr.winners.length) continue;
    const c = Object.values(G.players).filter((pl) => eligible_(G, pl, pr) && complete_(pl, pr, set));
    if (!c.length) continue;
    let w = c[0];
    if (c.length > 1) {
      if (!c.every((x) => G.tieDraws[x.id] != null)) { G.pending = { type: 'tie', prize: pr.id, ids: c.map((x) => x.id) }; return; }
      w = c.reduce((a, b) => (G.tieDraws[b.id] > G.tieDraws[a.id] ? b : a));
      G.events.push({ kind: 'info', text: '⚖️ ' + pr.label + ': pelo desempate anterior, ' + w.name + ' (' + G.tieDraws[w.id] + ') fica com este prêmio.' });
    }
    if (award_(G, pr, w)) return;
  }
  if (G.prizes.every((p) => p.winners.length) || G.balls.length >= 75) G.phase = 'ended';
}
function resolveTie_(G, winnerId) {
  const P = G.pending;
  if (!P || P.type !== 'tie') throw new Error('Não há empate pendente');
  const ids = P.ids.filter((id) => G.players[id]);
  const pr = prizeById_(G, P.prize);
  let id;
  if (winnerId && ids.indexOf(winnerId) >= 0) {
    id = winnerId;
    G.events.push({ kind: 'info', text: '⚖️ Desempate em ' + pr.label + ': ' + nameOf_(G, id) + ' venceu!' });
  } else {
    const used = new Set(Object.values(G.tieDraws));
    ids.forEach((x) => { if (G.tieDraws[x] == null) { let n; do n = 1 + rnd_(75); while (used.has(n)); used.add(n); G.tieDraws[x] = n; } });
    id = ids.reduce((a, b) => (G.tieDraws[b] > G.tieDraws[a] ? b : a));
    const list = ids.slice().sort((a, b) => G.tieDraws[b] - G.tieDraws[a]).map((x) => nameOf_(G, x) + ' tirou ' + G.tieDraws[x]).join(', ');
    G.events.push({ kind: 'info', text: '⚖️ Desempate em ' + pr.label + ' — ' + list + '. ' + nameOf_(G, id) + ' venceu!' });
  }
  G.pending = null;
  if (!award_(G, pr, G.players[id])) evaluate_(G);
}
function resolveChoice_(G, id, keep) {
  const P = G.pending;
  if (!P || P.type !== 'choice' || P.id !== id) throw new Error('Nenhuma escolha pendente');
  const pr = prizeById_(G, P.prize), pl = G.players[id], lp = lineHeld_(G, pl);
  G.pending = null;
  if (keep === 'new') {
    give_(G, pr, pl);
    if (lp) {
      lp.transferred = true;
      const np = fullPrize_(G.prizes.filter((p) => p.kind === 'full').length);
      G.prizes.push(np);
      G.events.push({ kind: 'info', text: pl.name + ' ficou com ' + pr.label + '. O presente de ' + lp.label + ' passa a valer ' + np.label + '!' });
    }
  } else {
    pl.declinedFull = true;
    G.events.push({ kind: 'info', text: pl.name + ' manteve ' + (lp ? lp.label : 'o prêmio anterior') + '. ' + pr.label + ' continua valendo!' });
  }
  evaluate_(G);
}
function draw_(G) {
  if (G.pending) throw new Error('Resolva a pendência antes de sortear');
  if (G.phase === 'ended') throw new Error('Jogo encerrado');
  const left = [];
  for (let n = 1; n <= 75; n++) if (G.balls.indexOf(n) < 0) left.push(n);
  if (!left.length) throw new Error('Acabaram as bolas');
  G.phase = 'playing';
  G.balls.push(left[rnd_(left.length)]);
  G.tieDraws = {};
  evaluate_(G);
}

// ---------------- visões ----------------
function publicState_(G) {
  const P = G.pending;
  let pending = null;
  if (P && P.type === 'tie') pending = { type: 'tie', label: prizeById_(G, P.prize).label, names: P.ids.map((id) => nameOf_(G, id)) };
  if (P && P.type === 'choice') pending = { type: 'choice', name: nameOf_(G, P.id) };
  return {
    v: G.v, title: G.title, gameId: G.gameId, phase: G.phase, balls: G.balls, drawing: false, pending: pending,
    prizes: G.prizes.map((p) => ({ id: p.id, kind: p.kind, label: p.label, winners: p.winners.map((id) => nameOf_(G, id)), transferred: !!p.transferred })),
    events: G.events.map((e) => (e.kind === 'win' ? { kind: 'win', label: e.label, names: e.names } : e)),
    players: Object.keys(G.players).length,
  };
}
function meState_(G, id) {
  const pl = G.players[id];
  if (!pl) return null;
  const P = G.pending;
  let choose = null;
  if (P && P.type === 'choice' && P.id === id) { const lp = lineHeld_(G, pl); choose = { newLabel: prizeById_(G, P.prize).label, oldLabel: lp ? lp.label : '' }; }
  return {
    id: id, name: pl.name, card: pl.card,
    wins: G.events.map((e, i) => (e.kind === 'win' && e.ids.indexOf(id) >= 0 ? i : -1)).filter((i) => i >= 0),
    held: heldOf_(G, id), lineDone: pl.lineDone, declinedFull: pl.declinedFull, holdsFull: holdsFull_(G, pl),
    choose: choose, tie: !!(P && P.type === 'tie' && P.ids.indexOf(id) >= 0),
  };
}
function hostState_(G) {
  const P = G.pending;
  let pending = null;
  if (P && P.type === 'tie') pending = { type: 'tie', label: prizeById_(G, P.prize).label, players: P.ids.map((id) => ({ id: id, name: nameOf_(G, id) })) };
  if (P && P.type === 'choice') { const pl = G.players[P.id], lp = lineHeld_(G, pl); pending = { type: 'choice', id: P.id, name: pl.name, newLabel: prizeById_(G, P.prize).label, oldLabel: lp ? lp.label : '' }; }
  return {
    cfg: G.cfg, pending: pending,
    players: Object.values(G.players).map((p) => ({ id: p.id, name: p.name, held: heldOf_(G, p.id) })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  };
}

// ---------------- chamadas das páginas ----------------
// jogador: devolve null se nada mudou desde a versão v
function apiEstado(id, v) {
  const G = load_();
  if (v != null && v === G.v) return null;
  return { state: publicState_(G), me: meState_(G, id) };
}
function apiEntrar(nome) {
  const name = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!name) return { erro: 'Digite seu nome' };
  return withLock_(() => {
    const G = load_();
    const pl = Object.values(G.players);
    if (pl.some((x) => x.name.toLowerCase() === name.toLowerCase())) return { erro: 'Já tem alguém com esse nome. Acrescente o sobrenome.' };
    if (pl.length >= 500) return { erro: 'Sala cheia' };
    const used = new Set(pl.map((x) => x.card.join(';')));
    const id = newId_();
    G.players[id] = { id: id, name: name, card: newCard_(used), lineDone: false, declinedFull: false };
    save_(G, true);
    return { id: id, name: name };
  });
}
function apiEscolher(id, keep) {
  return withLock_(() => {
    const G = load_();
    try { resolveChoice_(G, String(id || ''), keep === 'old' ? 'old' : 'new'); } catch (e) { return { erro: e.message }; }
    save_(G, true);
    return { ok: true };
  });
}

// apresentador
function apiHost(pin, v) {
  if (pin !== PIN) return { erro: 'PIN incorreto' };
  const G = load_();
  if (v != null && v === G.v) return null;
  return { state: publicState_(G), host: hostState_(G) };
}
function apiAcao(pin, acao, b) {
  if (pin !== PIN) return { erro: 'PIN incorreto' };
  b = b || {};
  return withLock_(() => {
    let G = load_();
    try {
      if (acao === 'draw') draw_(G);
      else if (acao === 'tie') resolveTie_(G, b.id);
      else if (acao === 'choose') resolveChoice_(G, b.id, b.keep === 'old' ? 'old' : 'new');
      else if (acao === 'newgame') G = freshGame_(G, true);
      else if (acao === 'reset') G = freshGame_(G, false);
      else if (acao === 'end') { G.phase = 'ended'; G.pending = null; }
      else if (acao === 'kick') {
        if (G.pending) throw new Error('Resolva a pendência antes de remover alguém');
        if (G.prizes.some((p) => p.winners.indexOf(b.id) >= 0)) throw new Error('Essa pessoa já ganhou prêmio');
        delete G.players[b.id];
      } else if (acao === 'config') {
        if (typeof b.title === 'string') G.title = b.title.trim().slice(0, 40) || 'Bingo';
        if (b.cfg) {
          if (G.balls.length) throw new Error('Os prêmios só mudam antes da primeira bola (ou em um novo jogo)');
          const n = (x, lo, hi, d) => { const k = Math.round(Number(x)); return isNaN(k) ? d : Math.min(hi, Math.max(lo, k)); };
          G.cfg = { lines: n(b.cfg.lines, 0, 20, 8), full: n(b.cfg.full, 1, 20, 6) };
          G.prizes = newPrizes_(G.cfg);
        }
      } else throw new Error('Ação desconhecida');
    } catch (e) { return { erro: e.message }; }
    save_(G, true);
    return { ok: true };
  });
}
