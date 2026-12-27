// Stock aur udhaar ka hisaab (screen se alag).
const Logic = {
  stock(data, itemId) {
    return data.moves.filter(m => m.itemId === itemId)
      .reduce((n, m) => n + (m.type === 'in' ? m.qty : -m.qty), 0);
  },
  // Kisi customer/supplier ka baqi paisa
  balance(data, partyId) {
    return data.moves.filter(m => m.partyId === partyId)
      .reduce((n, m) => n + m.qty * m.price - m.paid, 0);
  },
  canRemoveMove(data, move) {
    return move.type === 'out' || Logic.stock(data, move.itemId) - move.qty >= 0;
  },
  validBackup(d) {
    return !!d && ['items', 'customers', 'suppliers', 'moves'].every(k => Array.isArray(d[k]));
  }
};
if (typeof module !== 'undefined') module.exports = Logic;
