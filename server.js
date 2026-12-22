// Bingo multiplayer — servidor sem dependências (Node 18+)
// Jogadores: http://HOST:PORTA/bingo/      Apresentador: http://HOST:PORTA/bingo/host
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 28333;
const PIN = process.env.HOST_PIN || '1234';
const DATA = process.env.DATA_FILE || path.join(__dirname, 'state.json');
const PUB = path.join(__dirname, 'public');
const LET = 'BINGO';
const DRAW_MS = 2200;

// ---------------- estado ----------------
let G = null;

function newId() { return crypto.randomBytes(9).toString('base64url'); }

function newPrizes(cfg) {
  const p = [];
  for (let k = 0; k < cfg.lines; k++) p.push({ id: 'L' + k, kind: 'line', label: `Linha ou coluna (${k + 1}º)`, winners: [] });
  for (let k = 0; k < Math.max(1, cfg.full); k++) p.push(fullPrize(k));
  return p;
}
function fullPrize(k) { return { id: 'F' + k, kind: 'full', label: k ? `Cartela cheia (${k + 1}º)` : 'Cartela cheia', winners: [] }; }

function newCard(used) {
  for (;;) {
    const cols = [0, 1, 2, 3, 4].map((c) => {
      const nums = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
      for (let i = nums.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [nums[i], nums[j]] = [nums[j], nums[i]]; }
      return nums.slice(0, 5).sort((a, b) => a - b);
    });
    const card = [0, 1, 2, 3, 4].map((r) => cols.map((col) => col[r]));
    const key = card.flat().join(',');
    if (!used.has(key)) { used.add(key); return card; }
  }
}

function freshGame(keepPlayers) {
  const old = G;
  G = {
    title: old ? old.title : 'Cartela cheia',
    cfg: old && old.cfg && 'lines' in old.cfg ? old.cfg : { lines: 0, full: 1 }, // só cartela cheia
    gameId: newId(), phase: 'lobby', balls: [], drawing: false, events: [], pending: null, tieDraws: {},
    players: {},
  };
  G.prizes = newPrizes(G.cfg);
  if (keepPlayers && old) {
    const used = new Set();
    for (const p of Object.values(old.players)) G.players[p.id] = { id: p.id, name: p.name, card: newCard(used), lineDone: false, declinedFull: false };
  }
}

function load() {
  try { G = JSON.parse(fs.readFileSync(DATA, 'utf8')); G.drawing = false; } catch { G = null; freshGame(false); }
}
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(DATA, JSON.stringify(G), () => {}), 300); }

// ---------------- regras ----------------
const prizeById = (id) => G.prizes.find((p) => p.id === id);
const holdsFull = (pl) => G.prizes.some((p) => p.kind === 'full' && p.winners.includes(pl.id));
const lineHeld = (pl) => G.prizes.find((p) => p.kind !== 'full' && p.winners.includes(pl.id) && !p.transferred);

const R5 = [0, 1, 2, 3, 4];
// as 10 linhas possíveis da cartela: 5 linhas + 5 colunas
const LINES = [...R5.map((r) => R5.map((c) => [r, c])), ...R5.map((c) => R5.map((r) => [r, c]))];
const ALL = Array.from({ length: 25 }, (_, k) => [Math.floor(k / 5), k % 5]);
const filled = (pl, cells, set) => cells.every(([r, c]) => set.has(pl.card[r][c]));
const complete = (pl, pr, set) => (pr.kind === 'full' ? filled(pl, ALL, set) : LINES.some((l) => filled(pl, l, set)));
function eligible(pl, pr) {
  if (holdsFull(pl)) return false;
  if (pr.kind === 'full') return !pl.declinedFull;
  return !pl.lineDone; // cada pessoa leva no máximo uma linha/coluna
}

function give(pr, pl) {
  pr.winners = [pl.id];
  if (pr.kind !== 'full') pl.lineDone = true;
  G.events.push({ kind: 'win', label: pr.label, names: [pl.name], ids: [pl.id] });
  G.phase = 'win';
}
// devolve true se ficou aguardando escolha do jogador
function award(pr, pl) {
  if (pr.kind === 'full' && lineHeld(pl)) { G.pending = { type: 'choice', prize: pr.id, id: pl.id }; return true; }
  give(pr, pl);
  return false;
}

function evaluate() {
  if (G.pending) return;
  const set = new Set(G.balls);
  for (const pr of G.prizes) {
    if (pr.winners.length) continue;
    const c = Object.values(G.players).filter((pl) => eligible(pl, pr) && complete(pl, pr, set));
    if (!c.length) continue;
    let w = c[0];
    if (c.length > 1) {
      // quem já tirou bola num desempate desta mesma rodada usa o mesmo número
      if (!c.every((x) => G.tieDraws[x.id] != null)) { G.pending = { type: 'tie', prize: pr.id, ids: c.map((x) => x.id) }; return; }
      w = c.reduce((a, b) => (G.tieDraws[b.id] > G.tieDraws[a.id] ? b : a));
      G.events.push({ kind: 'info', text: `⚖️ ${pr.label}: pelo desempate anterior, ${w.name} (${G.tieDraws[w.id]}) fica com este prêmio.` });
    }
    if (award(pr, w)) return;
  }
  if (G.prizes.every((p) => p.winners.length) || G.balls.length >= 75) G.phase = 'ended';
}

function resolveTie(winnerId) {
  const P = G.pending;
  if (!P || P.type !== 'tie') throw new Error('Não há empate pendente');
  const ids = P.ids.filter((id) => G.players[id]);
  const pr = prizeById(P.prize);
  let id;
  if (winnerId && ids.includes(winnerId)) {
    id = winnerId;
    G.events.push({ kind: 'info', text: `⚖️ Desempate em ${pr.label}: ${nameOf(id)} venceu!` });
  } else {
    // cada empatado "tira uma bola" (números diferentes); a maior vence
    const used = new Set(Object.values(G.tieDraws));
    for (const x of ids) if (G.tieDraws[x] == null) { let n; do n = crypto.randomInt(1, 76); while (used.has(n)); used.add(n); G.tieDraws[x] = n; }
    id = ids.reduce((a, b) => (G.tieDraws[b] > G.tieDraws[a] ? b : a));
    const list = [...ids].sort((a, b) => G.tieDraws[b] - G.tieDraws[a]).map((x) => `${nameOf(x)} tirou ${G.tieDraws[x]}`).join(', ');
    G.events.push({ kind: 'info', text: `⚖️ Desempate em ${pr.label} — ${list}. ${nameOf(id)} venceu!` });
  }
  const pl = G.players[id];
  G.pending = null;
  if (!award(pr, pl)) evaluate();
}

function resolveChoice(id, keep) {
  const P = G.pending;
  if (!P || P.type !== 'choice' || P.id !== id) throw new Error('Nenhuma escolha pendente');
  const pr = prizeById(P.prize), pl = G.players[id], lp = lineHeld(pl);
  G.pending = null;
  if (keep === 'new') {
    give(pr, pl);
    if (lp) {
      lp.transferred = true;
      const np = fullPrize(G.prizes.filter((p) => p.kind === 'full').length);
      G.prizes.push(np);
      G.events.push({ kind: 'info', text: `${pl.name} ficou com ${pr.label}. O presente de ${lp.label} passa a valer ${np.label}!` });
    }
  } else {
    pl.declinedFull = true;
    G.events.push({ kind: 'info', text: `${pl.name} manteve ${lp ? lp.label : 'o prêmio anterior'}. ${pr.label} continua valendo!` });
  }
  evaluate();
}

function draw() {
  if (G.drawing) throw new Error('Já está sorteando');
  if (G.pending) throw new Error('Resolva a pendência antes de sortear');
  if (G.phase === 'ended') throw new Error('Jogo encerrado');
  const left = [];
  for (let n = 1; n <= 75; n++) if (!G.balls.includes(n)) left.push(n);
  if (!left.length) throw new Error('Acabaram as bolas');
  G.drawing = true; G.phase = 'playing';
  setTimeout(() => {
    G.balls.push(left[crypto.randomInt(left.length)]);
    G.tieDraws = {};
    G.drawing = false;
    evaluate(); save(); broadcast();
  }, DRAW_MS);
}

// ---------------- visões ----------------
const nameOf = (id) => (G.players[id] ? G.players[id].name : '?');
function publicState() {
  const P = G.pending;
  let pending = null;
  if (P && P.type === 'tie') pending = { type: 'tie', label: prizeById(P.prize).label, names: P.ids.map(nameOf) };
  if (P && P.type === 'choice') pending = { type: 'choice', name: nameOf(P.id) };
  return {
    title: G.title, gameId: G.gameId, phase: G.phase, balls: G.balls, drawing: G.drawing, pending,
    prizes: G.prizes.map((p) => ({ id: p.id, kind: p.kind, label: p.label, winners: p.winners.map(nameOf), transferred: !!p.transferred })),
    events: G.events.map((e) => (e.kind === 'win' ? { kind: 'win', label: e.label, names: e.names } : e)),
    players: Object.keys(G.players).length,
  };
}
function meState(id) {
  const pl = G.players[id];
  if (!pl) return null;
  const P = G.pending;
  let choose = null;
  if (P && P.type === 'choice' && P.id === id) { const lp = lineHeld(pl); choose = { newLabel: prizeById(P.prize).label, oldLabel: lp ? lp.label : '' }; }
  return {
    id, name: pl.name, card: pl.card,
    wins: G.events.map((e, i) => (e.kind === 'win' && e.ids.includes(id) ? i : -1)).filter((i) => i >= 0),
    held: G.prizes.filter((p) => p.winners.includes(id) && !p.transferred).map((p) => p.label),
    lineDone: pl.lineDone, declinedFull: pl.declinedFull, holdsFull: holdsFull(pl),
    choose, tie: !!(P && P.type === 'tie' && P.ids.includes(id)),
  };
}
function hostState() {
  const P = G.pending;
  let pending = null;
  if (P && P.type === 'tie') pending = { type: 'tie', label: prizeById(P.prize).label, players: P.ids.map((id) => ({ id, name: nameOf(id) })) };
  if (P && P.type === 'choice') { const pl = G.players[P.id], lp = lineHeld(pl); pending = { type: 'choice', id: P.id, name: pl.name, newLabel: prizeById(P.prize).label, oldLabel: lp ? lp.label : '' }; }
  return {
    pinOk: true, cfg: G.cfg, pending,
    players: Object.values(G.players).map((p) => ({ id: p.id, name: p.name, held: meState(p.id).held })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  };
}

// ---------------- SSE ----------------
const clients = new Set();
function send(c, ev, data) { c.res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); }
function push(c) {
  send(c, 'state', publicState());
  if (c.host) send(c, 'host', hostState()); else send(c, 'me', meState(c.id));
}
function broadcast() { for (const c of clients) push(c); }
setInterval(() => { for (const c of clients) c.res.write(': ping\n\n'); }, 20000);

// ---------------- HTTP ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok) => {
    let s = '';
    req.on('data', (d) => { s += d; if (s.length > 10000) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok({}); } });
  });
}

const hostActions = {
  draw: () => draw(),
  tie: (b) => resolveTie(b.id),
  choose: (b) => resolveChoice(b.id, b.keep === 'old' ? 'old' : 'new'),
  newgame: () => freshGame(true),
  reset: () => freshGame(false),
  end: () => { G.phase = 'ended'; G.pending = null; },
  kick: (b) => {
    if (G.pending) throw new Error('Resolva a pendência antes de remover alguém');
    if (G.prizes.some((p) => p.winners.includes(b.id))) throw new Error('Essa pessoa já ganhou prêmio');
    delete G.players[b.id];
  },
  config: (b) => {
    if (typeof b.title === 'string') G.title = b.title.trim().slice(0, 40) || 'Bingo';
    if (b.cfg) {
      if (G.balls.length) throw new Error('As regras de prêmios só mudam antes da primeira bola (ou em um novo jogo)');
      const n = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || (v === 0 || v === '0' ? 0 : d)));
      G.cfg = { lines: n(b.cfg.lines, 0, 20, 8), full: n(b.cfg.full, 1, 20, 6) };
      G.prizes = newPrizes(G.cfg);
    }
  },
};

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = u.pathname;
  if (p === '/' || p === '/bingo') { res.writeHead(302, { Location: '/bingo/' }); return res.end(); }
  if (p.startsWith('/bingo/')) p = p.slice(6);

  // eventos (SSE)
  if (p === '/events' || p === '/host/events') {
    const host = p === '/host/events';
    if (host && u.searchParams.get('pin') !== PIN) return json(res, 403, { erro: 'PIN incorreto' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    const c = { res, host, id: u.searchParams.get('id') || '' };
    clients.add(c); push(c);
    req.on('close', () => clients.delete(c));
    return;
  }

  if (req.method === 'POST' && p === '/api/entrar') {
    const b = await body(req);
    const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) return json(res, 400, { erro: 'Digite seu nome' });
    if (Object.values(G.players).some((x) => x.name.toLowerCase() === name.toLowerCase())) return json(res, 409, { erro: 'Já tem alguém com esse nome. Acrescente o sobrenome.' });
    if (Object.keys(G.players).length >= 500) return json(res, 400, { erro: 'Sala cheia' });
    const used = new Set(Object.values(G.players).map((x) => x.card.flat().join(',')));
    const id = newId();
    G.players[id] = { id, name, card: newCard(used), lineDone: false, declinedFull: false };
    save(); broadcast();
    return json(res, 200, { id, name });
  }

  if (req.method === 'POST' && p === '/api/escolher') {
    const b = await body(req);
    try { resolveChoice(String(b.id || ''), b.keep === 'old' ? 'old' : 'new'); } catch (e) { return json(res, 400, { erro: e.message }); }
    save(); broadcast();
    return json(res, 200, { ok: true });
  }

  const m = p.match(/^\/api\/host\/(\w+)$/);
  if (req.method === 'POST' && m) {
    if (req.headers['x-pin'] !== PIN) return json(res, 403, { erro: 'PIN incorreto' });
    const fn = hostActions[m[1]];
    if (!fn) return json(res, 404, { erro: 'Ação desconhecida' });
    const b = await body(req);
    try { fn(b); } catch (e) { return json(res, 400, { erro: e.message }); }
    save(); broadcast();
    return json(res, 200, { ok: true });
  }

  // arquivos estáticos
  if (p === '/' ) p = '/index.html';
  if (p === '/host' || p === '/host/') p = '/host.html';
  if (p === '/qr' || p === '/qr/') p = '/qr.html';
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB + path.sep)) { res.writeHead(404); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

load();
server.listen(PORT, () => {
  console.log(`Bingo rodando na porta ${PORT}`);
  console.log(`  Jogadores:     http://localhost:${PORT}/bingo/`);
  console.log(`  Apresentador:  http://localhost:${PORT}/bingo/host   (PIN: ${PIN === '1234' ? '1234 — troque com HOST_PIN' : 'definido em HOST_PIN'})`);
});
