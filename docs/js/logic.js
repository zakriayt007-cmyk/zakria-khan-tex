// Stock aur udhaar ka hisaab (screen se alag).
// qty = meter, price = 1 meter ka rate, than = than ki ginti (optional)
const Logic = {
  round(n) { return Math.round(n * 100) / 100; },
  amount(m) { return Math.round(m.qty * m.price); },
  net(m) { return Logic.amount(m) - (m.disc || 0); }, // discount ke baad
  // "22+25.5+23" -> { meter: 70.5, parts: 3 }; ghalat likha ho to null
  parseMeters(text) {
    const parts = String(text).split(/[+,\s]+/).filter(Boolean);
    if (!parts.length || !parts.every(p => /^(\d+(\.\d*)?|\.\d+)$/.test(p) && +p > 0)) return null;
    return { meter: Logic.round(parts.reduce((n, p) => n + +p, 0)), parts: parts.length };
  },
  // Form se than aur meter. mode 'std': har than barabar; 'ns': meter khud likhein
  quantity({ mode, perThan, than, meters }) {
    const t = +than || 0;
    if (!Number.isInteger(t) || t < 0) return null;
    if (mode === 'std') {
      const per = +perThan || 0;
      return per > 0 ? { than: t, qty: Logic.round(t * per), perThan: per, pieces: '' } : null;
    }
    if (!String(meters || '').trim()) return t ? null : { than: 0, qty: 0, perThan: 0, pieces: '' };
    const p = Logic.parseMeters(meters);
    if (!p || (t && p.parts > 1 && t !== p.parts)) return null;
    return { than: t || (p.parts > 1 ? p.parts : 0), qty: p.meter, perThan: 0, pieces: p.parts > 1 ? String(meters).split(/[+,\s]+/).filter(Boolean).join('+') : '' };
  },
  // Stock: poore than aur khula meter
  thanStock(data, item) {
    const meter = Logic.stock(data, item.id);
    const recorded = Math.max(0, Logic.stock(data, item.id, 'than'));
    let than = meter > 0 ? recorded : 0, loose = 0;
    if (item.perThan > 0) {
      than = Math.max(0, Math.min(recorded, Math.floor(meter / item.perThan + 1e-9)));
      if (than < recorded) loose = Logic.round(meter - than * item.perThan);
    }
    return { meter, than, loose };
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
