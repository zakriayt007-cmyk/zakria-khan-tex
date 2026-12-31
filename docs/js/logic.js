// Stock aur udhaar ka hisaab (screen se alag).
// qty = meter, price = 1 meter ka rate, than = than ki ginti (optional)
const Logic = {
  round(n) { return Math.round(n * 100) / 100; },
  amount(m) { return Math.round(m.qty * m.price); },
  net(m) { return Logic.amount(m) - (m.disc || 0) + (m.fee || 0); }, // discount ke baad, delivery samet
  // "22+25.5+23" -> { meter: 70.5, parts: 3 }; ghalat likha ho to null
  parseMeters(text) {
    const parts = String(text).split(/[+,\s]+/).filter(Boolean);
    if (!parts.length || !parts.every(p => /^(\d+(\.\d*)?|\.\d+)$/.test(p) && +p > 0)) return null;
    return { meter: Logic.round(parts.reduce((n, p) => n + +p, 0)), parts: parts.length };
  },
  // Form se than aur meter: standard than + non-standard than + khula meter, teeno ek saath
  quantity({ perThan, std, pieces, loose }) {
    const count = +std || 0, per = +perThan || 0, extra = +loose || 0;
    if (!Number.isInteger(count) || count < 0 || extra < 0 || (count && !(per > 0))) return null;
    const list = String(pieces || '').split(/[+,\s]+/).filter(Boolean);
    const ns = list.length ? Logic.parseMeters(pieces) : { meter: 0, parts: 0 };
    if (!ns) return null;
    return { than: count + ns.parts, qty: Logic.round(count * per + ns.meter + extra), std: count,
      perThan: count ? per : 0, pieces: list.join('+'), loose: extra };
  },
  // Ek hi kapre ki do entries ko ek line bana dein
  merge(a, b) {
    const x = Logic.parts(a), y = Logic.parts(b);
    return { ...a, than: a.than + b.than, qty: Logic.round(a.qty + b.qty), std: x.std + y.std, perThan: a.perThan || b.perThan,
      pieces: [x.pieces, y.pieces].filter(Boolean).join('+'), loose: Logic.round(x.loose + y.loose) };
  },
  // Entry ke hisse (purani entries mein std/loose alag nahi likhe hote the)
  parts(m) {
    const std = m.std ?? (m.perThan && !m.pieces ? m.than || 0 : 0);
    return { std, pieces: m.pieces || '', loose: m.loose ?? (m.than ? 0 : m.qty) };
  },
  // Stock: poore than aur khula meter
  thanStock(data, item) {
    const moves = data.moves.filter(m => m.itemId === item.id);
    const meter = Logic.stock(data, item.id);
    if (!(meter > 0)) return { meter, than: 0, loose: 0 };
    let than = Math.max(0, Logic.stock(data, item.id, 'than'));
    let loose = Logic.round(moves.reduce((n, m) => n + (m.type === 'in' ? 1 : -1) * Logic.parts(m).loose, 0));
    if (loose < 0 && item.perThan > 0) { // khula meter than kaat kar becha gaya
      const cut = Math.min(than, Math.ceil(-loose / item.perThan - 1e-9));
      than -= cut;
      loose = Logic.round(loose + cut * item.perThan);
    }
    return { meter, than, loose: Math.max(0, Math.min(loose, meter)) };
  },
  stock(data, itemId, key = 'qty') {
    return Logic.round(data.moves.filter(m => m.itemId === itemId)
      .reduce((n, m) => n + (m.type === 'in' ? 1 : -1) * (m[key] || 0), 0));
  },
  // Sale ki entries ko bill ke hisaab se jorta hai (purani sale = 1 line ka bill)
  bills(data) {
    const map = new Map();
    for (const m of data.moves.filter(m => m.type === 'out')) {
      // discount bhi total se ghat chuka hota hai
      const id = m.billId || m.id;
      if (!map.has(id)) map.set(id, { id, no: m.billNo, date: m.date, partyId: m.partyId, lines: [], total: 0, paid: 0 });
      const b = map.get(id);
      b.lines.push(m); b.total += Logic.net(m); b.paid += m.paid;
    }
    return [...map.values()];
  },
  // Supplier ke bill (purani "Maal Aaya" entry = 1 line ka bill). Shuru ka stock shamil nahi.
  purchases(data) {
    const map = new Map();
    for (const m of data.moves.filter(m => m.type === 'in' && !m.opening)) {
      const id = m.billId || m.id;
      if (!map.has(id)) map.set(id, { id, no: m.supplierNo || '', date: m.date, partyId: m.partyId, lines: [], total: 0, paid: 0 });
      const b = map.get(id);
      b.lines.push(m); b.total += Logic.net(m); b.paid += m.paid;
    }
    return [...map.values()];
  },
  // Naya rate lagao; purani sale ki lagat waisi hi rahe
  setRates(data, item, cost, price) {
    for (const m of data.moves) if (m.type === 'out' && m.itemId === item.id && m.cost === undefined) m.cost = item.cost;
    item.cost = cost;
    item.price = price;
  },
  // Poora supplier bill hatane se kisi product ka stock minus to nahi hoga?
  canRemovePurchase(data, lines) {
    return lines.every(l => Logic.round(Logic.stock(data, l.itemId) - lines.filter(x => x.itemId === l.itemId).reduce((n, x) => n + x.qty, 0)) >= 0);
  },
  // Bill ka discount aur paid raqam lines mein baant deta hai
  split(lines, discount, paid) {
    for (const l of lines) { l.disc = Math.min(discount, Logic.amount(l)); discount -= l.disc; }
    for (const l of lines) { l.paid = Math.min(paid, Logic.net(l)); paid -= l.paid; }
    return lines;
  },
  // Lines ka total: than, meter, raqam
  totals(lines) {
    return {
      than: lines.reduce((n, l) => n + (l.than || 0), 0),
      meter: Logic.round(lines.reduce((n, l) => n + l.qty, 0)),
      amount: lines.reduce((n, l) => n + Logic.amount(l), 0)
    };
  },
  // Kisi customer/supplier ka baqi paisa
  balance(data, partyId) {
    const moves = data.moves.filter(m => m.partyId === partyId)
      .reduce((n, m) => n + Logic.net(m) - m.paid, 0);
    return (data.payments || []).filter(p => p.partyId === partyId)
      .reduce((n, p) => n - p.amount, moves);
  },
  canRemoveMove(data, move) {
    return move.type === 'out' || Logic.round(Logic.stock(data, move.itemId) - move.qty) >= 0;
  },
  validBackup(d) {
    return !!d && ['items', 'customers', 'suppliers', 'moves'].every(k => Array.isArray(d[k]));
  }
};
if (typeof module !== 'undefined') module.exports = Logic;
