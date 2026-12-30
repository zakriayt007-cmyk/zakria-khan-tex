// Day Book aur Banks / Cheque Book
const bankName = id => find('banks', id)?.name || '?';
const usedCheques = bankId => new Set(data.payments.filter(p => p.method === 'cheque' && p.kind === 'suppliers' && p.bankId === bankId).map(p => String(+p.chequeNo)));
// Cheque book ka pehla khali cheque number
function nextCheque(bankId) {
  const used = usedCheques(bankId);
  for (const b of find('banks', bankId)?.books || [])
    for (let n = +b.from; n <= +b.to; n++) if (!used.has(String(n))) return String(n).padStart(b.from.length, '0');
  return '';
}
// Customer ke cheque jo abhi na bank mein jama hue na kisi ko diye
const chequesInHand = () => data.payments.filter(p => p.kind === 'customers' && p.method === 'cheque' && !data.payments.some(x => x.sourceId === p.id));
const chequeLabel = p => `#${p.chequeNo} · ${find('customers', p.partyId)?.name || '?'} · ${rs(p.amount)} · tareekh ${p.chequeDate}`;

const methodNames = { cash: 'Cash', bank: 'Bank transfer', cheque: 'Cheque', custcheque: 'Customer ka cheque' };
const bankOptions = () => [['', 'Chunein'], ...data.banks.map(b => [b.id, [b.name, b.account].filter(Boolean).join(' - ')])];
const show = (keys, html) => `<div data-when="${keys}">${html}</div>`;

function daybook() {
  const date = bookDate || today();
  const kind = payFor && find('suppliers', payFor) ? 'suppliers' : 'customers';
  const pays = data.payments.filter(p => p.date === date);
  const bills = Logic.bills(data).filter(b => b.date === date);
  const buys = Logic.purchases(data).filter(b => b.date === date);
  const del = p => `<button class="ghost" data-act="delpay" data-id="${p.id}">X</button>`;
  const line = (title, detail, amount, extra = '') => `<div class="card row"><div><b>${esc(title)}</b><div class="muted">${detail}</div></div><div><b>${amount}</b> ${extra}</div></div>`;
  const section = (title, total, rows) => `<h2 class="row"><span>${title}</span><span>${rs(total)}</span></h2>${rows.join('') || empty('Is din koi entry nahi')}`;
  const name = (list, id) => find(list, id)?.name || '?';
  const how = p => {
    if (p.method === 'bank') return 'Bank: ' + esc(bankName(p.bankId));
    if (p.method === 'cheque' && p.kind === 'customers') return `Cheque #${esc(p.chequeNo)} (${esc(p.chequeBank)}) · tareekh ${esc(p.chequeDate)}`;
    if (p.method === 'cheque') return `Apna cheque #${esc(p.chequeNo)} (${esc(bankName(p.bankId))}) · tareekh ${esc(p.chequeDate)}`;
    if (p.method === 'custcheque') {
      const s = find('payments', p.sourceId);
      return s ? `${esc(name('customers', s.partyId))} ka cheque #${esc(s.chequeNo)} (${esc(s.chequeBank)}) · tareekh ${esc(s.chequeDate)}` : 'Customer ka cheque';
    }
    return 'Cash';
  };
  const withNote = p => how(p) + (p.note ? ' · ' + esc(p.note) : '');

  const fromCustomers = pays.filter(p => p.kind === 'customers');
  const toSuppliers = pays.filter(p => p.kind === 'suppliers');
  const got = sum(bills, b => b.paid) + sum(fromCustomers, p => p.amount);
  const gave = sum(buys, m => m.paid) + sum(toSuppliers, p => p.amount);
  const gotCheques = fromCustomers.filter(p => p.method === 'cheque');
  const gaveCheques = toSuppliers.filter(p => p.method === 'cheque' || p.method === 'custcheque');
  // Is din har bank mein kitna aaya aur gaya
  const bankIn = p => (p.kind === 'deposit' || p.kind === 'chqdeposit' || (p.kind === 'customers' && p.method === 'bank'));
  const bankOut = p => p.kind === 'suppliers' && (p.method === 'bank' || p.method === 'cheque');
  const banks = data.banks.map(b => ({ b, list: pays.filter(p => p.bankId === b.id && (bankIn(p) || bankOut(p))) })).filter(x => x.list.length);
  const bankTitle = p => p.kind === 'deposit' ? 'Cash jama kiya' : p.kind === 'chqdeposit' ? `Cheque jama: ${esc(find('payments', p.sourceId)?.chequeNo)}`
    : p.kind === 'customers' ? `${esc(name('customers', p.partyId))} ne bheja` : `${esc(name('suppliers', p.partyId))} ko ${p.method === 'cheque' ? 'cheque #' + esc(p.chequeNo) : 'transfer'}`;
  const inHand = chequesInHand();

  return `<h2>Day Book</h2>
  <div class="card">${field('bookDate', 'Kis din ka hisaab', date, 'type="date"')}
    ${row('Bill (total)', rs(sum(bills, b => b.total)))}${row('Customers ne diye', rs(got))}${row('Suppliers ko diye', rs(gave))}</div>
  <form class="card" data-form="payment">
    <b>Nayi entry</b>
    ${select('kind', 'Kya hua', [['customers', 'Customer se paise / cheque aaya'], ['suppliers', 'Supplier ko payment ki'], ['deposit', 'Bank mein cash jama kiya'], ['chqdeposit', 'Customer ka cheque bank mein jama kiya']], kind)}
    ${show('customers suppliers', picker('partyId', 'Naam', kind, payFor))}
    ${show('customers suppliers', select('method', 'Kis tarah', Object.entries(methodNames), 'cash'))}
    ${show('suppliers:custcheque chqdeposit', select('sourceId', 'Kaun sa cheque', [['', 'Chunein'], ...inHand.map(p => [p.id, chequeLabel(p)])]))}
    ${show('customers:bank suppliers:bank suppliers:cheque deposit chqdeposit', select('bankId', 'Hamara bank', bankOptions()))}
    ${show('customers:cheque suppliers:cheque', field('chequeNo', 'Cheque number', '', 'inputmode="numeric" autocomplete="off"'))}
    ${show('customers:cheque', field('chequeBank', 'Cheque kis bank ka hai', ''))}
    ${show('customers:cheque suppliers:cheque', field('chequeDate', 'Cheque par tareekh', date, 'type="date"'))}
    ${show('customers suppliers:cash suppliers:bank suppliers:cheque deposit', field('amount', 'Raqam', '', 'type="number" inputmode="numeric" min="1" step="1"'))}
    ${field('note', 'Note (zaroori nahi)')}
    ${field('date', 'Entry ki tareekh', date, 'type="date" required')}
    ${data.banks.length ? '' : '<p class="muted">Bank entry ke liye pehle neeche "Banks" mein bank add karein.</p>'}
    <button class="full">Entry save karein</button>
    <button type="button" class="ghost full" data-act="go" data-id="banks" style="margin-top:8px">Banks / Cheque Book</button>
  </form>

  ${section('1. Aaj ke bill', sum(bills, b => b.total), bills.map(b => line(name('customers', b.partyId), `Bill ${billNo(b)} · paid ${rs(b.paid)}`, rs(b.total), `<button class="ghost" data-act="showbill" data-id="${b.id}">Dekhein</button>`)))}
  ${section('Supplier ke bill', sum(buys, b => b.total), buys.map(b => line(name('suppliers', b.partyId), `${b.no ? 'Bill #' + esc(b.no) + ' · ' : ''}paid ${rs(b.paid)}`, rs(b.total))))}
  ${section('2. Customers ne diye', got, [
    ...bills.filter(b => b.paid > 0).map(b => line(name('customers', b.partyId), `Bill ${billNo(b)} ke saath · Cash`, rs(b.paid))),
    ...fromCustomers.map(p => line(name('customers', p.partyId), withNote(p), rs(p.amount), del(p)))])}
  ${section('3. Suppliers ko diye', gave, [
    ...buys.filter(b => b.paid > 0).map(b => line(name('suppliers', b.partyId), 'Supplier bill ke saath · Cash', rs(b.paid))),
    ...toSuppliers.map(p => line(name('suppliers', p.partyId), withNote(p), rs(p.amount), del(p)))])}
  ${section('4. Customers se cheque', sum(gotCheques, p => p.amount), gotCheques.map(p => line(name('customers', p.partyId), how(p), rs(p.amount))))}
  ${section('5. Suppliers ko cheque', sum(gaveCheques, p => p.amount), gaveCheques.map(p => line(name('suppliers', p.partyId), how(p), rs(p.amount))))}
  <h2>6. Bank wise hisaab</h2>
  ${banks.map(({ b, list }) => `<div class="card"><b>${esc(b.name)}</b> <small class="muted">${esc(b.account)}</small>
    ${row('Aaya / jama', rs(sum(list.filter(bankIn), p => p.amount)))}${row('Gaya', rs(sum(list.filter(bankOut), p => p.amount)))}
    ${list.map(p => `<div class="row entry"><span class="muted">${bankTitle(p)}</span><span>${bankIn(p) ? '+' : '-'} ${rs(p.amount)} ${p.kind === 'deposit' || p.kind === 'chqdeposit' ? del(p) : ''}</span></div>`).join('')}</div>`).join('') || empty('Is din koi bank entry nahi')}
  <h2 class="row"><span>Cheque hath mein (sab dinon ke)</span><span>${rs(sum(inHand, p => p.amount))}</span></h2>
  ${inHand.map(p => line(name('customers', p.partyId), how(p), rs(p.amount))).join('') || empty('Koi nahi')}`;
}

function updatePayment(form) {
  const f = form.elements, kind = f.kind.value;
  const allowed = kind === 'customers' ? ['cash', 'bank', 'cheque'] : ['cash', 'bank', 'cheque', 'custcheque'];
  for (const o of f.method.options) o.hidden = o.disabled = !allowed.includes(o.value);
  if (!allowed.includes(f.method.value)) f.method.value = 'cash';
  const now = [kind, `${kind}:${f.method.value}`];
  form.querySelectorAll('[data-when]').forEach(d => d.hidden = !d.dataset.when.split(' ').some(k => now.includes(k)));
  // apna cheque: cheque book se agla number khud aa jaye
  const own = kind === 'suppliers' && f.method.value === 'cheque';
  const auto = own && f.bankId.value ? nextCheque(f.bankId.value) : '';
  if (!f.chequeNo.value || f.chequeNo.value === f.chequeNo.dataset.auto) { f.chequeNo.value = auto; f.chequeNo.dataset.auto = auto; }
}

// Ghalti ho to alert de kar false
function savePayment(v) {
  const kind = v.kind, party = kind === 'customers' || kind === 'suppliers';
  const method = party ? v.method : '';
  const p = { id: uid(), kind, date: v.date, note: v.note };
  const fail = text => (alert(text), false);
  if (party) {
    if (!v.partyId || !find(kind, v.partyId)) return fail('Naam likh kar list mein se chunein.');
    Object.assign(p, { partyId: v.partyId, method });
  }
  if (kind === 'chqdeposit' || method === 'custcheque') {
    const source = chequesInHand().find(x => x.id === v.sourceId);
    if (!source) return fail('Cheque chunein. (Hath mein cheque hona zaroori hai.)');
    p.sourceId = source.id; p.amount = source.amount;
  } else {
    p.amount = +v.amount;
    if (!(p.amount > 0)) return fail('Raqam likhein.');
  }
  if (kind === 'deposit' || kind === 'chqdeposit' || method === 'bank' || (method === 'cheque' && kind === 'suppliers')) {
    if (!v.bankId) return fail('Bank chunein.');
    p.bankId = v.bankId;
  }
  if (method === 'cheque') {
    if (!v.chequeNo || !v.chequeDate) return fail('Cheque number aur cheque ki tareekh likhein.');
    Object.assign(p, { chequeNo: v.chequeNo, chequeDate: v.chequeDate });
    if (kind === 'customers') {
      if (!v.chequeBank) return fail('Cheque kis bank ka hai, likhein.');
      p.chequeBank = v.chequeBank;
    } else {
      if (usedCheques(p.bankId).has(String(+v.chequeNo))) return fail('Yeh cheque number is bank se pehle diya ja chuka hai.');
      const books = find('banks', p.bankId).books;
      if (books.length && !books.some(b => +v.chequeNo >= +b.from && +v.chequeNo <= +b.to) && !confirm('Yeh number cheque book mein nahi. Phir bhi save karein?')) return false;
    }
  }
  if (party) {
    const owed = Logic.balance(data, v.partyId);
    if (p.amount > owed && !confirm(`Baqi ${rs(owed)} hai. Zyada raqam advance likhi jayegi. Theek hai?`)) return false;
  }
  data.payments.push(p);
  return true;
}

function banks() {
  return `<h2>Naya bank</h2>
  <form class="card" data-form="bank">
    ${field('name', 'Bank ka naam', '', 'required')}
    ${field('account', 'Account number (zaroori nahi)')}
    <button class="full">Bank add karein</button>
  </form>
  <h2>Hamare banks</h2>
  ${data.banks.map(b => {
    const used = usedCheques(b.id);
    return `<div class="card"><div class="row"><div><b>${esc(b.name)}</b><div class="muted">${esc(b.account)}</div></div><button class="ghost" data-act="delbank" data-id="${b.id}">X</button></div>
    ${b.books.map((k, n) => {
      let spent = 0;
      for (const u of used) if (+u >= +k.from && +u <= +k.to) spent++;
      return `<div class="row entry"><span>Cheque book ${esc(k.from)} - ${esc(k.to)}<br><small class="muted">${+k.to - +k.from + 1 - spent} cheque baqi</small></span><button class="ghost" data-act="delbook" data-id="${b.id}" data-n="${n}">X</button></div>`;
    }).join('')}
    <form data-form="book" data-id="${b.id}"><div class="pair">
      ${field('from', 'Pehla cheque no.', '', 'inputmode="numeric" required')}${field('to', 'Aakhri cheque no.', '', 'inputmode="numeric" required')}</div>
      <button class="ghost full">+ Cheque book add karein</button></form></div>`;
  }).join('') || empty('Abhi koi bank nahi')}`;
}
