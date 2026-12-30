const VERSION = 'v5'; // header mein dikhta hai, taake pata chale naya version chal raha hai
let data = Storage.empty();
let page = 'home';
let editing = null; // jis record ko badal rahe hain
let openBill = null; // jo bill screen par khula hai
let bookDate = '';  // Day Book ki tareekh
let payFor = '';    // Day Book mein pehle se chuna hua customer/supplier
const newDraft = () => ({ partyId: '', date: '', paid: '', discount: '', discType: 'rs', lines: [] });
let draft = newDraft(); // jo bill abhi ban raha hai

const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Math.round(n) || 0).toLocaleString('en-PK'); // -0 ko 0
const rs = n => 'Rs ' + fmt(n);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const find = (list, id) => data[list].find(x => x.id === id);
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const itemLabel = i => i ? [i.name, i.color, i.size].filter(Boolean).join(' · ') : '?';
const mtr = n => `${Logic.round(n)} m`;
const stockText = id => {
  const s = Logic.thanStock(data, find('items', id));
  return (s.than ? `${s.than} than · ` : '') + mtr(s.meter) + (s.loose ? ` (khula ${s.loose} m)` : '');
};
const empty = text => `<div class="card muted">${text}</div>`;
const row = (left, right) => `<div class="row"><span>${left}</span><b>${right}</b></div>`;

async function commit() {
  try { await Storage.save(data); }
  catch (e) { alert('Data save nahi hua: ' + e.message); data = await Storage.load(); }
  render();
}

// Phone ka back button pichle page par le jaye
function remember(next) { if (next !== page) history.pushState({ page: next }, ''); }
window.addEventListener('popstate', e => { page = e.state?.page || 'home'; editing = null; openBill = null; payFor = ''; render(); });

function go(next) {
  remember(next);
  page = next; editing = null; openBill = null; payFor = '';
  render(); scrollTo(0, 0);
}

function field(name, label, value = '', attrs = '') {
  return `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
}
const num = 'type="number" inputmode="decimal" min="0" step="any" required';
const dec = 'type="number" inputmode="decimal" min="0" step="0.01"';
const select = (name, label, options, chosen = '') => `<label>${label}<select name="${name}">${options.map(([v, t]) => `<option value="${esc(v)}" ${v === chosen ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
// ---------- Naam likh kar search (scroll ki zaroorat nahi) ----------
const partyLabel = p => [p.name, p.city].filter(Boolean).join(' - ');
const pickLabel = (list, x) => !x ? '' : list === 'items' ? itemLabel(x) : partyLabel(x);
function picker(name, label, list, chosen = '') {
  return `<div class="pick"><label>${label}<input type="search" data-pick="${list}" value="${esc(pickLabel(list, find(list, chosen)))}" placeholder="Naam likh kar search karein" autocomplete="off"></label>
    <input type="hidden" name="${name}" value="${esc(chosen)}"><div class="hits"></div></div>`;
}
const itemSelect = () => picker('itemId', 'Product', 'items');
const partySelect = (list, label, chosen = '') => picker('partyId', label, list, chosen);

function showHits(input) {
  const list = input.dataset.pick, box = input.closest('.pick').querySelector('.hits');
  const words = input.value.toLowerCase().split(/[\s·-]+/).filter(Boolean);
  const found = data[list].filter(x => {
    const text = [x.name, x.color, x.size, x.city, x.phone].join(' ').toLowerCase();
    return words.every(w => text.includes(w));
  }).slice(0, 8);
  const extra = x => list === 'items' ? stockText(x.id) : 'baqi ' + rs(Logic.balance(data, x.id));
  const name = input.value.trim();
  const exists = data[list].some(x => x.name.toLowerCase() === name.toLowerCase());
  box.innerHTML = found.map(x => `<button type="button" class="hit" data-act="hit" data-id="${x.id}">${esc(pickLabel(list, x))} <small class="muted">${esc(extra(x))}</small></button>`).join('')
    + (list !== 'items' && name && !exists ? `<button type="button" class="hit" data-act="quickadd">+ "${esc(name)}" naya ${list === 'customers' ? 'customer' : 'supplier'} banayein</button>` : '')
    || '<div class="muted">Koi nahi mila</div>';
}

function choose(box, id) {
  const input = box.querySelector('[data-pick]'), list = input.dataset.pick, form = input.form, x = find(list, id);
  input.value = pickLabel(list, x);
  box.querySelector('[type=hidden]').value = id;
  box.querySelector('.hits').innerHTML = '';
  if (list === 'items') { // product chunte hi rate aur than ka standard bhar dein
    form.price.value = form.dataset.form === 'line' ? x.price : x.cost;
    form.perThan.value = x.perThan || '';
  }
  if (form.dataset.form === 'bill') draft.partyId = id;
  updateForm(form);
}

// Standard than, non-standard than aur khula meter: ek saath likh sakte hain
function thanFields({ perThan = 0, std = '', pieces = '', loose = '' } = {}) {
  return `<fieldset><legend>Standard than</legend>
    ${field('std', 'Than (ginti)', std || '', 'type="number" inputmode="numeric" min="0" step="1"')}
    ${field('perThan', '1 than mein meter', perThan || '', dec)}</fieldset>
    <fieldset><legend>Non-standard</legend>
    ${field('pieces', 'Har than ke meter (22+25.5+23)', pieces, 'autocomplete="off"')}
    ${field('loose', 'Khula meter (kata hua kapra)', loose || '', dec)}</fieldset>
    <div class="calc row"><span>Total</span><b data-calc="meter">0 m</b></div>`;
}
const hasQty = f => !!(f.std.value || f.pieces.value || f.loose.value);
// Entry ki tafseel: 3 × 24 + 22+25.5 + khula 4
function detail(l) {
  const p = Logic.parts(l);
  const bits = [p.std && l.perThan ? `${p.std} × ${l.perThan}` : '', p.pieces, l.loose ? `khula ${l.loose}` : ''].filter(Boolean);
  return bits.join(' + ');
}

// ---------- Screens ----------
function home() {
  const stock = data.items.map(i => Logic.thanStock(data, i));
  const bal = list => data[list].map(p => Logic.balance(data, p.id)).filter(n => n > 0).reduce((a, b) => a + b, 0);
  const btn = (to, label) => `<button class="tile" data-act="go" data-id="${to}">${label}</button>`;
  return `<div class="grid">
    ${btn('bill', 'New Bill')}${btn('product', 'New Product')}${btn('stock', 'Stock List')}${btn('daybook', 'Day Book')}
    ${btn('newcustomer', 'New Customer')}${btn('newsupplier', 'New Supplier')}${btn('purchase', 'Maal Aaya')}${btn('khata', 'Customer / Supplier List')}
    ${btn('balance', 'Balance Sheet')}</div>
    <div class="card" style="margin-top:12px">
      ${row('Total stock', `${sum(stock, s => s.than)} than · ${mtr(sum(stock, s => s.meter))}`)}
      ${row('Customers se lena', rs(bal('customers')))}${row('Suppliers ko dena', rs(bal('suppliers')))}</div>
    <h2>Backup</h2>
    <div class="card"><p class="muted">Data sirf isi phone ke browser mein hai. Har hafte backup zaroor lein.</p>
    <button data-act="export">Backup download</button>
    <label style="margin-top:12px">Backup wapas laayein<input type="file" id="import" accept=".json"></label></div>`;
}

function product() {
  const e = editing ? find('items', editing) || {} : {};
  const open = editing && data.moves.find(m => m.opening && m.itemId === editing);
  return `<h2>${editing ? 'Product badlein' : 'New Product'}</h2>
  <form class="card" data-form="item">
    ${field('name', 'Name', e.name, 'required')}
    ${thanFields({ perThan: e.perThan, ...(open ? Logic.parts(open) : {}), ...(open && open.std === undefined && !open.pieces && !e.perThan ? { loose: open.qty } : {}) })}
    ${field('cost', 'Product rate (1 meter)', e.cost, num)}
    ${field('price', 'Sell rate (1 meter)', e.price, num)}
    <div class="calc">
      ${row('Product price', '<span data-calc="cost">Rs 0</span>')}
      ${row('Sell price', '<span data-calc="sell">Rs 0</span>')}
      ${row('Munafa (profit)', '<span data-calc="profit">Rs 0</span>')}
    </div>
    ${field('color', 'Rang (zaroori nahi)', e.color)}
    ${field('size', 'Size / arz (zaroori nahi)', e.size)}
    <button class="full">Save</button>
  </form>`;
}

function stock() {
  if (!data.items.length) return '<h2>Stock List</h2>' + empty('Abhi koi product nahi');
  const all = data.items.map(i => ({ i, ...Logic.thanStock(data, i) }));
  return `<h2>Stock List</h2>
  <div class="card"><table class="bt stock"><thead><tr><th>Product</th><th>Than</th><th>Meter</th></tr></thead>
    <tbody>${all.map(s => `<tr><td>${esc(itemLabel(s.i))}<div class="muted">${s.i.perThan ? `1 than = ${s.i.perThan} m` : 'Non-standard'}${s.loose ? ` · khula ${s.loose} m` : ''}</div></td><td>${s.than}</td><td class="${s.meter <= 20 ? 'low' : ''}">${s.meter}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td>${sum(all, s => s.than)}</td><td>${Logic.round(sum(all, s => s.meter))}</td></tr></tfoot></table></div>
  <h2>Product badlein</h2>
  ${data.items.map(i => `<div class="card row"><div><b>${esc(itemLabel(i))}</b><div class="muted">Product rate ${rs(i.cost)} · Sell rate ${rs(i.price)}</div></div>
    <div><button class="ghost" data-act="edititem" data-id="${i.id}">Edit</button> <button class="ghost" data-act="del" data-list="items" data-id="${i.id}">X</button></div></div>`).join('')}`;
}

function purchase() {
  const history = data.moves.filter(m => m.type === 'in').slice().reverse();
  const form = data.items.length && data.suppliers.length ? `<form class="card" data-form="purchase">
      ${itemSelect()}${partySelect('suppliers', 'Supplier')}
      ${thanFields()}
      ${field('price', 'Product rate (1 meter)', '', num)}
      ${field('paid', 'Abhi kitne paise diye', 0, num)}
      ${field('date', 'Tareekh', today(), 'type="date" required')}
      <button class="full">Save</button></form>`
    : empty('Pehle New Product aur New Supplier add karein.');
  return `<h2>Maal aaya</h2>${form}<h2>History</h2>
  ${history.map(m => `<div class="card row"><div><b>${esc(itemLabel(find('items', m.itemId)))}</b>
    <div class="muted">${esc(m.date)} · ${m.opening ? 'Shuru ka stock' : esc(find('suppliers', m.partyId)?.name)}<br>${m.than ? m.than + ' than · ' : ''}${mtr(m.qty)} × ${rs(m.price)} = ${rs(Logic.amount(m))}${m.opening ? '' : ' · Paid ' + rs(m.paid)}</div></div>
    <button class="ghost" data-act="delmove" data-id="${m.id}">X</button></div>`).join('') || empty('Abhi kuch nahi')}`;
}

const billNo = b => b.no ? `#${b.no}` : '';
const billHead = '<th>Than</th><th>Name</th><th>Meter</th><th>Rate</th><th>Total</th>';
const lineCells = l => `<td>${l.than || '-'}</td><td>${esc(itemLabel(find('items', l.itemId)))}${detail(l) ? `<div class="muted">${esc(detail(l))}</div>` : ''}</td><td>${Logic.round(l.qty)}</td><td>${Logic.round(l.price)}</td><td>${fmt(Logic.amount(l))}</td>`;
const lineTotal = lines => `<tfoot><tr><td>${Logic.totals(lines).than || '-'}</td><td>Total</td><td>${Logic.totals(lines).meter}</td><td></td><td>${fmt(Logic.totals(lines).amount)}</td></tr></tfoot>`;

function discountOf(d) {
  const gross = Logic.totals(d.lines).amount, v = Number(d.discount) || 0;
  return Math.round(d.discType === 'pct' ? gross * v / 100 : v);
}

function billScreen(b) {
  const c = find('customers', b.partyId) || {};
  const gross = Logic.totals(b.lines).amount;
  return `<button class="ghost noprint" data-act="back">← Wapas</button>
  <div class="card bill">
    <div class="bill-top"><b>Khan Tex</b><span>Bill ${billNo(b)}</span></div>
    <div class="bill-body">
      <div class="row bill-meta"><div><b>${esc(c.name)}</b><div class="muted">${[c.city, c.phone].filter(Boolean).map(esc).join(' · ')}</div></div><span>${esc(b.date)}</span></div>
      <table class="bt"><thead><tr>${billHead}</tr></thead><tbody>${b.lines.map(l => `<tr>${lineCells(l)}</tr>`).join('')}</tbody>${lineTotal(b.lines)}</table>
      ${gross !== b.total ? row('Discount', '- ' + rs(gross - b.total)) : ''}
      ${row('Bill total', rs(b.total))}
      ${row('Paid', rs(b.paid))}
      ${row('Is bill ka baqi', rs(b.total - b.paid))}
      ${row('Customer ka kul baqi (abhi)', rs(Logic.balance(data, b.partyId)))}
    </div>
  </div>
  <div class="noprint"><button data-act="print">Print / PDF</button> <button data-act="whatsapp">WhatsApp par bhejein</button></div>`;
}

function billText(b) {
  const c = find('customers', b.partyId) || {};
  const t = Logic.totals(b.lines);
  return [`Khan Tex - Bill ${billNo(b)}`, `${b.date} - ${[c.name, c.city].filter(Boolean).join(', ')}`, '',
    'Than | Name | Meter x Rate = Total',
    ...b.lines.map(l => `${l.than || '-'} | ${itemLabel(find('items', l.itemId))}${detail(l) ? ` (${detail(l)})` : ''} | ${Logic.round(l.qty)} x ${Logic.round(l.price)} = ${fmt(Logic.amount(l))}`),
    '', `Total: ${t.than ? t.than + ' than, ' : ''}${t.meter} m = ${rs(t.amount)}`,
    ...(t.amount !== b.total ? [`Discount: ${rs(t.amount - b.total)}`, `Bill total: ${rs(b.total)}`] : []),
    `Paid: ${rs(b.paid)}`, `Is bill ka baqi: ${rs(b.total - b.paid)}`, `Kul baqi: ${rs(Logic.balance(data, b.partyId))}`].join('\n');
}

function bill() {
  const all = Logic.bills(data);
  const shown = openBill && all.find(b => b.id === openBill);
  if (shown) return billScreen(shown);
  if (!data.items.length || !data.customers.length) return '<h2>New Bill</h2>' + empty('Pehle New Product aur New Customer add karein.');
  return `<h2>New Bill</h2>
  <form class="card" data-form="line">
    ${itemSelect()}
    ${thanFields()}
    ${field('price', 'Sell rate (1 meter)', '', num)}
    <button class="full">+ Bill mein daalein</button>
  </form>
  ${draft.lines.length ? `<div class="card"><table class="bt"><thead><tr>${billHead}<th></th></tr></thead><tbody>
    ${draft.lines.map((l, n) => `<tr>${lineCells(l)}<td><button class="ghost" data-act="delline" data-id="${n}">X</button></td></tr>`).join('')}
  </tbody></table></div>` : ''}
  <form class="card" data-form="bill">
    ${row('Total', rs(Logic.totals(draft.lines).amount))}
    ${partySelect('customers', 'Customer', draft.partyId)}
    ${select('discType', 'Discount ki qisam', [['rs', 'Rupay (Rs)'], ['pct', 'Feesad (%)']], draft.discType)}
    ${field('discount', 'Discount', draft.discount, 'type="number" inputmode="decimal" min="0" step="any" placeholder="0"')}
    <div class="calc row"><span>Discount ke baad</span><b data-calc="net">Rs 0</b></div>
    ${field('paid', 'Abhi kitne paise liye', draft.paid, 'type="number" inputmode="decimal" min="0" step="any" placeholder="0"')}
    ${field('date', 'Tareekh', draft.date || today(), 'type="date" required')}
    <button class="full">Bill banayein</button>
  </form>
  <h2>Purane bill</h2>
  ${all.slice().reverse().map(b => `<div class="card row"><div><b>${billNo(b)} ${esc(find('customers', b.partyId)?.name)}</b><div class="muted">${esc(b.date)} · ${rs(b.total)} · Paid ${rs(b.paid)}</div></div>
    <div><button class="ghost" data-act="showbill" data-id="${b.id}">Dekhein</button> <button class="ghost" data-act="delbill" data-id="${b.id}">X</button></div></div>`).join('') || empty('Abhi koi bill nahi')}`;
}

function daybook() {
  const date = bookDate || today();
  const kind = payFor && find('suppliers', payFor) ? 'suppliers' : 'customers';
  const pays = data.payments.filter(p => p.date === date);
  const bills = Logic.bills(data).filter(b => b.date === date);
  const buys = data.moves.filter(m => m.type === 'in' && !m.opening && m.date === date);
  const cashIn = sum(bills, b => b.paid) + sum(pays.filter(p => p.kind === 'customers'), p => p.amount);
  const cashOut = sum(buys, m => m.paid) + sum(pays.filter(p => p.kind === 'suppliers'), p => p.amount);
  const line = (title, detail, amount, extra = '') => `<div class="card row"><div><b>${esc(title)}</b><div class="muted">${detail}</div></div><div><b>${amount}</b> ${extra}</div></div>`;
  return `<h2>Day Book</h2>
  <form class="card" data-form="payment">
    ${select('kind', 'Entry', [['customers', 'Customer ne paise diye'], ['suppliers', 'Supplier ko payment ki']], kind)}
    ${picker('partyId', 'Naam', kind, payFor)}
    ${field('amount', 'Raqam', '', 'type="number" inputmode="numeric" min="1" step="1" required')}
    ${field('note', 'Note (cash, bank, ...)')}
    ${field('date', 'Tareekh', date, 'type="date" required')}
    <button class="full">Entry save karein</button>
  </form>
  <div class="card">${field('bookDate', 'Kis din ka hisaab dekhna hai', date, 'type="date"')}
    ${row('Paise aaye', rs(cashIn))}${row('Paise gaye', rs(cashOut))}${row('Baqi (aaye - gaye)', rs(cashIn - cashOut))}</div>
  ${pays.map(p => line(find(p.kind, p.partyId)?.name || '?', (p.kind === 'customers' ? 'Customer se aaye' : 'Supplier ko diye') + (p.note ? ' · ' + esc(p.note) : ''), rs(p.amount), `<button class="ghost" data-act="delpay" data-id="${p.id}">X</button>`)).join('')}
  ${bills.map(b => line(find('customers', b.partyId)?.name || '?', `Bill ${billNo(b)} · total ${rs(b.total)}`, rs(b.paid))).join('')}
  ${buys.map(m => line(find('suppliers', m.partyId)?.name || '?', `Maal aaya · total ${rs(Logic.amount(m))}`, rs(m.paid))).join('')}
  ${pays.length || bills.length || buys.length ? '' : empty('Is din koi entry nahi')}`;
}

function partyForm(list, title) {
  const e = editing ? find(list, editing) || {} : {};
  return `<h2>${editing ? title + ' badlein' : 'New ' + title}</h2>
  <form class="card" data-form="person" data-list="${list}">
    ${field('name', 'Naam', e.name, 'required')}
    ${field('phone', 'Phone', e.phone, 'type="tel"')}
    ${field('city', 'City (shehar)', e.city)}
    ${field('address', 'Pata', e.address)}
    <button class="full">Save</button>
  </form>`;
}

function khata() {
  const section = (list, title) => `<h2>${title} (${data[list].length})</h2>
    ${data[list].map(p => `<div class="card"><div class="row"><div><b>${esc(p.name)}</b><div class="muted">${[p.phone, p.city, p.address].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div><button class="ghost" data-act="editparty" data-list="${list}" data-id="${p.id}">Edit</button> <button class="ghost" data-act="del" data-list="${list}" data-id="${p.id}">X</button></div></div>
      <div class="row"><span>Baqi: <b>${rs(Logic.balance(data, p.id))}</b></span><button class="ghost" data-act="pay" data-id="${p.id}">Payment likhein</button></div></div>`).join('') || empty('Abhi koi nahi')}`;
  return section('customers', 'Customers') + section('suppliers', 'Suppliers');
}

function balance() {
  const stockValue = sum(data.items, i => Math.round(Logic.stock(data, i.id) * i.cost));
  const parties = list => data[list].map(p => ({ name: p.name, n: Logic.balance(data, p.id) })).filter(p => p.n);
  const cust = parties('customers'), supp = parties('suppliers');
  const pos = l => sum(l.filter(p => p.n > 0), p => p.n), neg = l => -sum(l.filter(p => p.n < 0), p => p.n);
  const assets = stockValue + pos(cust) + neg(supp), dues = pos(supp) + neg(cust);
  const sales = data.moves.filter(m => m.type === 'out');
  const sold = sum(sales, Logic.net);
  const soldCost = sum(sales, m => Math.round(m.qty * (find('items', m.itemId)?.cost || 0)));
  const cashIn = sum(sales, m => m.paid) + sum(data.payments.filter(p => p.kind === 'customers'), p => p.amount);
  const cashOut = sum(data.moves.filter(m => m.type === 'in' && !m.opening), m => m.paid) + sum(data.payments.filter(p => p.kind === 'suppliers'), p => p.amount);
  const list = (items, word) => items.map(p => row(esc(p.name) + (p.n < 0 ? ` <small class="muted">(${word})</small>` : ''), rs(Math.abs(p.n)))).join('') || '<div class="muted">Koi nahi</div>';
  return `<h2>Balance Sheet</h2>
  <div class="card"><b>Hamara maal aur lena</b>
    ${row('Stock (product rate par)', rs(stockValue))}${row('Customers se lena', rs(pos(cust)))}${row('Supplier ko advance', rs(neg(supp)))}${row('Total', rs(assets))}</div>
  <div class="card"><b>Hamara dena</b>
    ${row('Suppliers ko dena', rs(pos(supp)))}${row('Customer ka advance', rs(neg(cust)))}${row('Total', rs(dues))}</div>
  <div class="card big row"><span>Net (lena - dena)</span><span>${rs(assets - dues)}</span></div>
  <div class="card"><b>Sale aur munafa</b>${row('Total sale', rs(sold))}${row('Us maal ki lagat', rs(soldCost))}${row('Munafa', rs(sold - soldCost))}</div>
  <div class="card"><b>Paise (app ki entries se)</b>${row('Aaye', rs(cashIn))}${row('Gaye', rs(cashOut))}${row('Farq', rs(cashIn - cashOut))}
    <div class="muted">Dukaan ke kharche aur pehle se mojood cash is mein shamil nahi.</div></div>
  <div class="card"><b>Customers</b>${list(cust, 'advance')}</div>
  <div class="card"><b>Suppliers</b>${list(supp, 'advance')}</div>`;
}

const pages = {
  home, product, stock, purchase, bill, daybook, khata, balance,
  newcustomer: () => partyForm('customers', 'Customer'),
  newsupplier: () => partyForm('suppliers', 'Supplier')
};

// ---------- Form ke andar khud hisaab ----------
function updateForm(form) {
  const f = form.elements;
  if (f.std) {
    const q = Logic.quantity(Object.fromEntries(new FormData(form)));
    form.querySelector('[data-calc=meter]').textContent = q ? (q.than ? `${q.than} than · ` : '') + mtr(q.qty) : '-';
    if (form.dataset.form === 'item') {
      const meter = q ? q.qty : 0;
      const cost = Math.round(meter * (+f.cost.value || 0)), sell = Math.round(meter * (+f.price.value || 0));
      const put = (k, v) => form.querySelector(`[data-calc=${k}]`).textContent = rs(v);
      put('cost', cost); put('sell', sell); put('profit', sell - cost);
    }
  }
  if (form.dataset.form === 'bill') {
    form.querySelector('[data-calc=net]').textContent = rs(Math.max(0, Logic.totals(draft.lines).amount - discountOf(draft)));
  }
}

function render() {
  view.innerHTML = (page === 'home' || openBill ? '' : '<button class="ghost noprint" data-act="go" data-id="home">← Home</button>') + pages[page]();
  view.querySelectorAll('form').forEach(updateForm);
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === page));
}

document.getElementById('nav').onclick = e => { if (e.target.dataset.tab) go(e.target.dataset.tab); };

// ---------- Save ----------
const meterError = 'Than aur meter sahi likhein. Standard than ke saath "1 than mein meter" zaroori hai. Non-standard meter aise likhein: 22+25.5';
const usedMeters = id => sum(draft.lines.filter(l => l.itemId === id), l => l.qty);

view.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  const v = Object.fromEntries(new FormData(form));
  for (const k in v) v[k] = v[k].trim();
  const kind = form.dataset.form;
  if ('itemId' in v && !v.itemId) return alert('Product ka naam likh kar list mein se chunein.');
  if ('partyId' in v && !v.partyId) return alert('Naam likh kar list mein se chunein.');

  if (kind === 'purchase') {
    const q = Logic.quantity(v);
    if (!q || !(q.qty > 0)) return alert(meterError);
    const m = { id: uid(), type: 'in', itemId: v.itemId, partyId: v.partyId, date: v.date, ...q, price: +v.price, paid: +v.paid };
    if (m.paid > Logic.amount(m)) return alert('Paid raqam total se zyada hai.');
    data.moves.push(m);
  } else if (kind === 'line') {
    const q = Logic.quantity(v);
    if (!q || !(q.qty > 0)) return alert(meterError);
    if (Logic.round(usedMeters(v.itemId) + q.qty) > Logic.stock(data, v.itemId)) return alert('Itna stock nahi hai. Mojood: ' + stockText(v.itemId));
    const line = { itemId: v.itemId, ...q, price: +v.price };
    const n = draft.lines.findIndex(l => l.itemId === line.itemId && l.price === line.price && (!l.perThan || !line.perThan || l.perThan === line.perThan));
    if (n < 0) draft.lines.push(line); else draft.lines[n] = Logic.merge(draft.lines[n], line);
    return render();
  } else if (kind === 'bill') {
    const pending = view.querySelector('[data-form=line]');
    if (pending.itemId.value && hasQty(pending)) return alert('Pehle "+ Bill mein daalein" dabayein.');
    if (!draft.lines.length) return alert('Bill mein pehle product daalein.');
    if (draft.lines.some(l => !find('items', l.itemId) || Logic.round(usedMeters(l.itemId)) > Logic.stock(data, l.itemId)))
      return alert('Kisi product ka stock kam hai. Bill ki lines check karein.');
    const gross = Logic.totals(draft.lines).amount, discount = discountOf(draft), paid = +v.paid;
    if (discount < 0 || discount > gross) return alert('Discount total se zyada hai.');
    if (paid > gross - discount) return alert('Paid raqam bill total se zyada hai.');
    const billId = uid(), no = (data.lastBill || 0) + 1;
    data.moves.push(...Logic.split(draft.lines.map(l => ({ ...l, id: uid(), type: 'out', partyId: v.partyId, date: v.date, billId, billNo: no })), discount, paid));
    data.lastBill = no;
    draft = newDraft();
    openBill = billId;
    scrollTo(0, 0);
  } else if (kind === 'payment') {
    const amount = +v.amount, owed = Logic.balance(data, v.partyId);
    if (amount > owed && !confirm(`Baqi ${rs(owed)} hai. Zyada raqam advance likhi jayegi. Theek hai?`)) return;
    data.payments.push({ id: uid(), kind: v.kind, partyId: v.partyId, amount, note: v.note, date: v.date });
    bookDate = v.date; payFor = '';
  } else if (kind === 'item') {
    let q = Logic.quantity(v);
    // quantity ke khane nahi badle to shuru ka stock jaisa tha waisa rahe
    const before = editing && data.moves.find(m => m.opening && m.itemId === editing);
    if (before && ['std', 'perThan', 'pieces', 'loose'].every(k => form.elements[k].value === form.elements[k].defaultValue))
      q = { than: before.than, qty: before.qty, perThan: before.perThan || 0, pieces: before.pieces || '', ...Logic.parts(before) };
    if (!q) return alert(meterError);
    const cost = +v.cost;
    const item = editing && find('items', editing);
    const id = item ? item.id : uid();
    const open = data.moves.find(m => m.opening && m.itemId === id); // shuru ka stock
    if (item && Logic.round(Logic.stock(data, id) - (open ? open.qty : 0) + q.qty) < 0)
      return alert('Shuru ka stock itna kam nahi ho sakta, kyunki maal bik chuka hai.');
    const fields = { name: v.name, color: v.color, size: v.size, cost, price: +v.price, perThan: +v.perThan || 0 };
    if (item) Object.assign(item, fields); else data.items.push({ id, ...fields });
    const entry = { ...q, price: cost, paid: Math.round(q.qty * cost) };
    if (open && q.qty > 0) Object.assign(open, entry);
    else if (open) data.moves = data.moves.filter(m => m !== open);
    else if (q.qty > 0) data.moves.push({ id: uid(), type: 'in', opening: true, itemId: id, partyId: '', date: today(), ...entry });
    alert('Product save ho gaya.');
    if (item) { editing = null; page = 'stock'; }
  } else {
    const list = form.dataset.list;
    const old = editing && find(list, editing);
    if (old) { Object.assign(old, v); editing = null; page = 'khata'; }
    else { data[list].push({ id: uid(), ...v }); alert(v.name + ' add ho gaya.'); }
  }
  commit();
});

view.addEventListener('click', e => {
  if (e.target.dataset.pick) showHits(e.target);
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const { act, id, list } = button.dataset;
  if (act === 'hit') choose(button.closest('.pick'), id);
  if (act === 'quickadd') {
    const box = button.closest('.pick'), input = box.querySelector('[data-pick]');
    const party = { id: uid(), name: input.value.trim(), phone: '', city: '', address: '' };
    data[input.dataset.pick].push(party);
    Storage.save(data).catch(err => alert('Data save nahi hua: ' + err.message));
    choose(box, party.id);
  }
  if (act === 'go') go(id);
  if (act === 'edititem') { remember('product'); page = 'product'; editing = id; render(); scrollTo(0, 0); }
  if (act === 'editparty') { const next = list === 'customers' ? 'newcustomer' : 'newsupplier'; remember(next); page = next; editing = id; render(); scrollTo(0, 0); }
  if (act === 'pay') { go('daybook'); payFor = id; render(); }
  if (act === 'del') {
    const used = data.moves.filter(m => m.itemId === id || m.partyId === id);
    if (used.some(m => !m.opening) || data.payments.some(p => p.partyId === id)) return alert('Is ki history maujood hai, pehle woh entries hatayein.');
    if (confirm('Delete karein?')) {
      data[list] = data[list].filter(x => x.id !== id);
      data.moves = data.moves.filter(m => !used.includes(m)); // sirf shuru ka stock hota hai to woh bhi hat jata hai
      commit();
    }
  }
  if (act === 'delmove') {
    const m = find('moves', id);
    if (!Logic.canRemoveMove(data, m)) return alert('Yeh maal bik chuka hai, pehle sale entry hatayein.');
    if (confirm('Entry delete karein?')) { data.moves = data.moves.filter(x => x.id !== id); commit(); }
  }
  if (act === 'delpay' && confirm('Payment entry delete karein?')) { data.payments = data.payments.filter(p => p.id !== id); commit(); }
  if (act === 'delline') { draft.lines.splice(+id, 1); render(); }
  if (act === 'showbill') { openBill = id; render(); scrollTo(0, 0); }
  if (act === 'back') { openBill = null; render(); }
  if (act === 'delbill' && confirm('Poora bill delete karein? Maal stock mein wapas aa jayega.')) {
    data.moves = data.moves.filter(m => m.type !== 'out' || (m.billId || m.id) !== id); commit();
  }
  if (act === 'print') window.print();
  if (act === 'whatsapp') {
    const b = Logic.bills(data).find(b => b.id === openBill);
    let phone = (find('customers', b.partyId)?.phone || '').replace(/\D/g, '');
    if (phone.startsWith('00')) phone = phone.slice(2);
    else if (phone.startsWith('0')) phone = '92' + phone.slice(1);
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(billText(b))}`, '_blank');
  }
  if (act === 'export') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `khantex-backup-${today()}.json`;
    a.click();
  }
});

function onInput(e) {
  const form = e.target.closest('[data-form]');
  if (e.target.dataset.pick) { // naya likhne par purana chunao khatam
    e.target.closest('.pick').querySelector('[type=hidden]').value = '';
    if (form.dataset.form === 'bill') draft.partyId = '';
    return showHits(e.target);
  }
  if (form?.dataset.form === 'bill') draft[e.target.name] = e.target.value;
  if (form?.dataset.form === 'payment' && e.target.name === 'kind') { // customer/supplier badla to naam dobara chunein
    const input = form.querySelector('[data-pick]');
    input.dataset.pick = e.target.value; input.value = ''; form.partyId.value = '';
    form.querySelector('.hits').innerHTML = '';
  }
  if (form) updateForm(form);
}
view.addEventListener('input', onInput);
view.addEventListener('focusin', e => { if (e.target.dataset.pick) showHits(e.target); });
view.addEventListener('change', async e => {
  if (e.target.name === 'bookDate') { bookDate = e.target.value; return render(); }
  if (e.target.id !== 'import') return e.target.dataset.pick ? undefined : onInput(e);
  if (!e.target.files[0]) return;
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Logic.validBackup(d)) throw new Error();
    if (confirm('Maujooda data is backup se badal jayega. Theek hai?')) { data = Object.assign(Storage.empty(), d); draft = newDraft(); await commit(); }
  } catch { alert('Yeh Khan Tex ki backup file nahi.'); }
});

Storage.load()
  .then(d => { data = d; render(); })
  .catch(() => { view.innerHTML = '<div class="card">Data parha nahi ja saka. Browser ka data clear na karein.</div>'; document.getElementById('nav').hidden = true; });

document.querySelector('header small').textContent += ' · ' + VERSION;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
