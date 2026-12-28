// Stock aur udhaar ka hisaab (screen se alag).
// qty = meter, price = 1 meter ka rate, than = than ki ginti (optional)
const Logic = {
  round(n) { return Math.round(n * 100) / 100; },
  amount(m) { return Math.round(m.qty * m.price); },
  stock(data, itemId, key = 'qty') {
    return Logic.round(data.moves.filter(m => m.itemId === itemId)
      .reduce((n, m) => n + (m.type === 'in' ? 1 : -1) * (m[key] || 0), 0));
  },
  // Sale ki entries ko bill ke hisaab se jorta hai (purani sale = 1 line ka bill)
  bills(data) {
    const map = new Map();
    for (const m of data.moves.filter(m => m.type === 'out')) {
      const id = m.billId || m.id;
      if (!map.has(id)) map.set(id, { id, no: m.billNo, date: m.date, partyId: m.partyId, lines: [], total: 0, paid: 0 });
      const b = map.get(id);
      b.lines.push(m); b.total += Logic.amount(m); b.paid += m.paid;
    }
    return [...map.values()];
  },
  // Bill ki paid raqam lines mein baant deta hai
  splitPaid(lines, paid) {
    for (const l of lines) { l.paid = Math.min(paid, Logic.amount(l)); paid -= l.paid; }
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
    return data.moves.filter(m => m.partyId === partyId)
      .reduce((n, m) => n + Logic.amount(m) - m.paid, 0);
  },
  canRemoveMove(data, move) {
    return move.type === 'out' || Logic.round(Logic.stock(data, move.itemId) - move.qty) >= 0;
  },
  validBackup(d) {
    return !!d && ['items', 'customers', 'suppliers', 'moves'].every(k => Array.isArray(d[k]));
  }
};
if (typeof module !== 'undefined') module.exports = Logic;
