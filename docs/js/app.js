const VERSION = 'v16'; // header mein dikhta hai, taake pata chale naya version chal raha hai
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
window.addEventListener('popstate', e => { page = e.state?.page || 'home'; webItem = e.state?.web || ''; editing = null; openBill = null; openBuy = null; payFor = ''; render(); });

function go(next) {
  remember(next);
  page = next; webItem = ''; editing = null; openBill = null; openBuy = null; payFor = '';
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
    + (input.form.dataset.form === 'sline' && list === 'items' && name && !exists ? `<button type="button" class="hit" data-act="newprod">+ "${esc(name)}" naya product</button>` : '')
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
    if (form.sell) form.sell.value = x.price;
  }
  if (form.dataset.form === 'bill') draft.partyId = id;
  if (form.dataset.form === 'sbill') buy.partyId = id;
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
  if (l.note) return l.note; // online order: colour aur suit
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
    ${btn('newcustomer', 'New Customer')}${btn('newsupplier', 'New Supplier')}${btn('purchase', 'Supplier Bill')}${btn('customers', 'Customer List')}${btn('suppliers', 'Supplier List')}
    ${btn('balance', 'Balance Sheet')}${btn('banks', 'Banks / Cheque Book')}${btn('online', 'Online Shop')}${btn('orders', 'Online Orders')}</div>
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
  <div class="card"><table class="bt stock"><thead><tr><th>Product</th><th>Than</th><th>Meter</th><th>Sell</th></tr></thead>
    <tbody>${all.map(s => `<tr><td>${esc(itemLabel(s.i))}<div class="muted">${s.i.perThan ? `1 than = ${s.i.perThan} m` : 'Non-standard'}${s.loose ? ` · khula ${s.loose} m` : ''}</div></td><td>${s.than}</td><td class="${s.meter <= 20 ? 'low' : ''}">${s.meter}</td><td>${fmt(s.i.price)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td>${sum(all, s => s.than)}</td><td>${Logic.round(sum(all, s => s.meter))}</td><td></td></tr></tfoot></table></div>
  <h2>Product badlein</h2>
  ${data.items.map(i => `<div class="card"><div class="row"><div><b>${esc(itemLabel(i))}</b><div class="muted">Khareed rate ${rs(i.cost)}</div></div>
    <div><button class="ghost" data-act="edititem" data-id="${i.id}">Edit</button> <button class="ghost" data-act="del" data-list="items" data-id="${i.id}">X</button></div></div>
    <form class="price" data-form="price" data-id="${i.id}">${field('price', 'Sell rate (1 meter)', i.price, num)}<button>Save</button></form></div>`).join('')}`;
}

const newBuy = () => ({ partyId: '', supplierNo: '', date: '', paid: '', lines: [] });
let buy = newBuy(); // supplier ka bill jo abhi ban raha hai
let openBuy = null; // khula hua purana supplier bill

const buyHead = '<th>Than</th><th>Name</th><th>Meter</th><th>Rate</th><th>Total</th>';
const buyName = l => l.itemId ? itemLabel(find('items', l.itemId)) : `${l.name} (naya)`;
const buyCells = l => `<td>${l.than || '-'}</td><td>${esc(buyName(l))}<div class="muted">${[detail(l), l.sell !== undefined ? 'sale ' + fmt(l.sell) : ''].filter(Boolean).map(esc).join(' · ')}</div></td><td>${Logic.round(l.qty)}</td><td>${Logic.round(l.price)}</td><td>${fmt(Logic.amount(l))}</td>`;

function purchase() {
  const all = Logic.purchases(data);
  const shown = openBuy && all.find(b => b.id === openBuy);
  if (shown) return `<button class="ghost" data-act="backbuy">← Wapas</button>
    <div class="card"><h2>Supplier Bill ${esc(shown.no && '#' + shown.no)}</h2>
    <div class="row"><b>${esc(find('suppliers', shown.partyId)?.name)}</b><span>${esc(shown.date)}</span></div>
    <table class="bt"><thead><tr>${buyHead}</tr></thead><tbody>${shown.lines.map(l => `<tr>${buyCells(l)}</tr>`).join('')}</tbody></table>
    ${row('Bill total', rs(shown.total))}${row('Bill ke saath diye', rs(shown.paid))}${row('Supplier ka kul baqi (abhi)', rs(Logic.balance(data, shown.partyId)))}</div>`;
  return `<h2>Supplier Bill</h2>
  <form class="card" data-form="sline">
    ${itemSelect()}
    ${thanFields()}
    ${field('price', 'Khareed rate (1 meter)', '', num)}
    ${field('sell', 'Sell rate (1 meter)', '', num)}
    <button class="full">+ Bill mein daalein</button>
  </form>
  ${buy.lines.length ? `<div class="card"><table class="bt"><thead><tr>${buyHead}<th></th></tr></thead><tbody>
    ${buy.lines.map((l, n) => `<tr>${buyCells(l)}<td><button class="ghost" data-act="delbuyline" data-id="${n}">X</button></td></tr>`).join('')}
  </tbody></table></div>` : ''}
  <form class="card" data-form="sbill">
    ${row('Total', rs(Logic.totals(buy.lines).amount))}
    ${partySelect('suppliers', 'Supplier', buy.partyId)}
    ${field('supplierNo', 'Supplier ka bill number (zaroori nahi)', buy.supplierNo)}
    ${field('paid', 'Abhi kitne paise diye (cash)', buy.paid, 'type="number" inputmode="decimal" min="0" step="any" placeholder="0"')}
    ${field('date', 'Tareekh', buy.date || today(), 'type="date" required')}
    <button class="full">Supplier bill save karein</button>
  </form>
  <h2>Purane supplier bill</h2>
  ${all.slice().reverse().map(b => `<div class="card row"><div><b>${esc(find('suppliers', b.partyId)?.name)} ${esc(b.no && '#' + b.no)}</b><div class="muted">${esc(b.date)} · ${rs(b.total)} · Paid ${rs(b.paid)}</div></div>
    <div><button class="ghost" data-act="showbuy" data-id="${b.id}">Dekhein</button> <button class="ghost" data-act="delbuy" data-id="${b.id}">X</button></div></div>`).join('') || empty('Abhi koi bill nahi')}`;
}

// Supplier bill save: naye product stock mein bante hain, rate update hote hain
function saveBuy(v) {
  const made = new Map(); // ek hi naya product do lines mein ho to ek hi bane
  const billId = uid();
  const lines = buy.lines.map(l => {
    const key = (l.name || '').toLowerCase();
    let item = l.itemId ? find('items', l.itemId) : made.get(key) || data.items.find(i => itemLabel(i).toLowerCase() === key);
    if (!item) {
      item = { id: uid(), name: l.name, color: '', size: '', cost: l.price, price: l.sell, perThan: l.perThan || 0 };
      data.items.push(item);
      made.set(key, item);
    }
    Logic.setRates(data, item, l.price, l.sell);
    if (l.perThan) item.perThan = l.perThan;
    const { name, ...rest } = l;
    return { ...rest, itemId: item.id, id: uid(), type: 'in', partyId: v.partyId, date: v.date, billId, supplierNo: v.supplierNo };
  });
  data.moves.push(...Logic.split(lines, 0, +v.paid));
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
  const fee = sum(b.lines, l => l.fee || 0), gross = Logic.totals(b.lines).amount + fee;
  return `<button class="ghost noprint" data-act="back">← Wapas</button>
  <div class="card bill">
    <div class="bill-top"><div class="brand">Zakria Khan Tex</div><div class="bill-no">Bill ${billNo(b)}</div></div>
    <div class="bill-body">
      <div class="row bill-meta"><div><b>${esc(c.name)}</b><div class="muted">${[c.city, c.phone].filter(Boolean).map(esc).join(' · ')}</div></div><span>${esc(b.date)}</span></div>
      <table class="bt"><thead><tr>${billHead}</tr></thead><tbody>${b.lines.map(l => `<tr>${lineCells(l)}</tr>`).join('')}</tbody>${lineTotal(b.lines)}</table>
      ${fee ? row('Delivery fee', rs(fee)) : ''}
      ${gross !== b.total ? row('Discount', '- ' + rs(gross - b.total)) : ''}
      ${row('Bill total', rs(b.total))}
      ${row('Paid', rs(b.paid))}
      ${row('Is bill ka baqi', rs(b.total - b.paid))}
      ${row('Customer ka kul baqi (abhi)', rs(Logic.balance(data, b.partyId)))}
    </div>
    <div class="bill-foot">★ Guaranteed Colour ★</div>
  </div>
  <div class="noprint"><button data-act="print">Print / PDF</button> <button data-act="whatsapp">WhatsApp par bhejein</button></div>`;
}

function billText(b) {
  const c = find('customers', b.partyId) || {};
  const t = Logic.totals(b.lines), fee = sum(b.lines, l => l.fee || 0);
  return [`*Zakria Khan Tex* - Bill ${billNo(b)}`, `${b.date} - ${[c.name, c.city].filter(Boolean).join(', ')}`, '',
    'Than | Name | Meter x Rate = Total',
    ...b.lines.map(l => `${l.than || '-'} | ${itemLabel(find('items', l.itemId))}${detail(l) ? ` (${detail(l)})` : ''} | ${Logic.round(l.qty)} x ${Logic.round(l.price)} = ${fmt(Logic.amount(l))}`),
    '', `Total: ${t.than ? t.than + ' than, ' : ''}${t.meter} m = ${rs(t.amount)}`,
    ...(fee ? [`Delivery fee: ${rs(fee)}`] : []),
    ...(t.amount + fee !== b.total ? [`Discount: ${rs(t.amount + fee - b.total)}`] : []),
    ...(t.amount !== b.total ? [`Bill total: ${rs(b.total)}`] : []),
    `Paid: ${rs(b.paid)}`, `Is bill ka baqi: ${rs(b.total - b.paid)}`, `Kul baqi: ${rs(Logic.balance(data, b.partyId))}`, '', 'Guaranteed Colour'].join('\n');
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

// Customer ya supplier ki list, har naam ka total aur sab ka total
function partyList(list, title) {
  const rows = data[list].map(p => {
    const total = sum(data.moves.filter(m => m.partyId === p.id), Logic.net);
    const baqi = Logic.balance(data, p.id);
    return { p, total, paid: total - baqi, baqi };
  });
  const totals = r => `${row('Total bill', rs(r.total))}${row('Paid', rs(r.paid))}${row('Baqi', rs(r.baqi))}`;
  return `<h2>${title} List (${rows.length})</h2>
  <div class="card total"><b>Sab ${title.toLowerCase()}s ka total</b>${totals({ total: sum(rows, r => r.total), paid: sum(rows, r => r.paid), baqi: sum(rows, r => r.baqi) })}</div>
  ${rows.map(r => `<div class="card"><div class="row"><div><b>${esc(r.p.name)}</b><div class="muted">${[r.p.phone, r.p.city, r.p.address].filter(Boolean).map(esc).join(' · ')}</div></div>
    <div><button class="ghost" data-act="editparty" data-list="${list}" data-id="${r.p.id}">Edit</button> <button class="ghost" data-act="del" data-list="${list}" data-id="${r.p.id}">X</button></div></div>
    ${totals(r)}<button class="ghost" data-act="pay" data-id="${r.p.id}">Payment likhein</button></div>`).join('') || empty('Abhi koi nahi')}`;
}

function balance() {
  const stockValue = sum(data.items, i => Math.round(Logic.stock(data, i.id) * i.cost));
  const parties = list => data[list].map(p => ({ name: p.name, n: Logic.balance(data, p.id) })).filter(p => p.n);
  const cust = parties('customers'), supp = parties('suppliers');
  const pos = l => sum(l.filter(p => p.n > 0), p => p.n), neg = l => -sum(l.filter(p => p.n < 0), p => p.n);
  const assets = stockValue + pos(cust) + neg(supp), dues = pos(supp) + neg(cust);
  const sales = data.moves.filter(m => m.type === 'out');
  const sold = sum(sales, Logic.net);
  const soldCost = sum(sales, m => Math.round(m.qty * (m.cost ?? find('items', m.itemId)?.cost ?? 0)));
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
  <div class="card"><b>Paise (app ki entries se)</b>${row('Aaye', rs(cashIn))}${row('Gaye', rs(cashOut))}${row('Farq', rs(cashIn - cashOut))}${row('Cheque hath mein', rs(sum(chequesInHand(), p => p.amount)))}
    <div class="muted">Dukaan ke kharche aur pehle se mojood cash is mein shamil nahi.</div></div>
  <div class="card"><b>Customers</b>${list(cust, 'advance')}</div>
  <div class="card"><b>Suppliers</b>${list(supp, 'advance')}</div>`;
}

const pages = {
  online, orders,
  home, product, stock, purchase, bill, daybook, banks, balance,
  customers: () => partyList('customers', 'Customer'),
  suppliers: () => partyList('suppliers', 'Supplier'),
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
  if (form.dataset.form === 'payment') updatePayment(form);
  if (form.dataset.form === 'bill') {
    form.querySelector('[data-calc=net]').textContent = rs(Math.max(0, Logic.totals(draft.lines).amount - discountOf(draft)));
  }
}

function render() {
  view.innerHTML = (page === 'home' || openBill ? '' : '<button class="ghost noprint" data-act="go" data-id="home">← Home</button>') + pages[page]();
  view.querySelectorAll('form').forEach(updateForm);
  showPhotos();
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
  for (const k in v) if (typeof v[k] === 'string') v[k] = v[k].trim(); // file khane string nahi hote
  const kind = form.dataset.form;
  if (kind === 'web') return saveWeb(form);
  if (['token', 'sql', 'ordersetup', 'login'].includes(kind)) return onlineForm(kind, v, form);
  // Day Book apne khane khud check karta hai
  if ('itemId' in v && !v.itemId) return alert('Product ka naam likh kar list mein se chunein.');
  if (kind !== 'payment' && 'partyId' in v && !v.partyId) return alert('Naam likh kar list mein se chunein.');

  if (kind === 'purchase') {
    const q = Logic.quantity(v);
    if (!q || !(q.qty > 0)) return alert(meterError);
    const m = { id: uid(), type: 'in', itemId: v.itemId, partyId: v.partyId, date: v.date, ...q, price: +v.price, paid: +v.paid };
    if (m.paid > Logic.amount(m)) return alert('Paid raqam total se zyada hai.');
    data.moves.push(m);
  } else if (kind === 'shop') {
    data.shop = { ...data.shop, whatsapp: v.whatsapp, address: v.address, note: v.note, delivery: Number(v.delivery) || 0, payBank: v.payBank, payName: v.payName, payNumber: v.payNumber };
    alert('Tafseel save ho gayi.');
  } else if (kind === 'sline') {
    const q = Logic.quantity(v);
    if (!q || !(q.qty > 0)) return alert(meterError);
    const line = { itemId: v.itemId === 'new' ? '' : v.itemId, ...q, price: +v.price, sell: +v.sell };
    if (!line.itemId) line.name = form.querySelector('[data-pick]').value.trim();
    const n = buy.lines.findIndex(l => l.itemId === line.itemId && (l.name || '').toLowerCase() === (line.name || '').toLowerCase()
      && l.price === line.price && l.sell === line.sell && (!l.perThan || !line.perThan || l.perThan === line.perThan));
    if (n < 0) buy.lines.push(line); else buy.lines[n] = Logic.merge(buy.lines[n], line);
    return render();
  } else if (kind === 'sbill') {
    const pending = view.querySelector('[data-form=sline]');
    if (pending.itemId.value && hasQty(pending)) return alert('Pehle "+ Bill mein daalein" dabayein.');
    if (!buy.lines.length) return alert('Bill mein pehle product daalein.');
    if (buy.lines.some(l => l.itemId && !find('items', l.itemId))) return alert('Koi product delete ho chuka hai. Woh line hata dein.');
    if (+v.paid > Logic.totals(buy.lines).amount) return alert('Paid raqam bill total se zyada hai.');
    saveBuy(v);
    buy = newBuy();
    alert('Supplier bill save ho gaya. Stock aur rate update ho gaye.');
    scrollTo(0, 0);
  } else if (kind === 'price') {
    const item = find('items', form.dataset.id);
    Logic.setRates(data, item, item.cost, +v.price);
    alert('Sell rate update ho gaya.');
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
    data.moves.push(...Logic.split(draft.lines.map(l => ({ ...l, cost: find('items', l.itemId).cost, id: uid(), type: 'out', partyId: v.partyId, date: v.date, billId, billNo: no })), discount, paid));
    data.lastBill = no;
    draft = newDraft();
    openBill = billId;
    scrollTo(0, 0);
  } else if (kind === 'payment') {
    if (!savePayment(v)) return;
    bookDate = v.date; payFor = '';
  } else if (kind === 'bank') {
    data.banks.push({ id: uid(), name: v.name, account: v.account, books: [] });
  } else if (kind === 'book') {
    const digits = /^\d+$/;
    if (!digits.test(v.from) || !digits.test(v.to) || +v.to < +v.from || +v.to - +v.from > 999) return alert('Cheque number sahi likhein (sirf hindse).');
    const bank = find('banks', form.dataset.id);
    if (bank.books.some(b => +v.from <= +b.to && +v.to >= +b.from)) return alert('Yeh number pehle wali cheque book mein hain.');
    bank.books.push({ from: v.from, to: v.to });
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
    if (item) { Logic.setRates(data, item, fields.cost, fields.price); Object.assign(item, fields); } else data.items.push({ id, ...fields });
    const entry = { ...q, price: cost, paid: Math.round(q.qty * cost) };
    if (open && q.qty > 0) Object.assign(open, entry);
    else if (open) data.moves = data.moves.filter(m => m !== open);
    else if (q.qty > 0) data.moves.push({ id: uid(), type: 'in', opening: true, itemId: id, partyId: '', date: today(), ...entry });
    alert('Product save ho gaya.');
    if (item) { editing = null; page = 'stock'; }
  } else {
    const list = form.dataset.list;
    const old = editing && find(list, editing);
    if (old) { Object.assign(old, v); editing = null; page = list; }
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
  if (act === 'delpay') {
    if (data.payments.some(p => p.sourceId === id)) return alert('Yeh cheque jama ho chuka hai ya kisi ko diya ja chuka hai. Pehle woh entry hatayein.');
    if (confirm('Payment entry delete karein?')) { data.payments = data.payments.filter(p => p.id !== id); commit(); }
  }
  if (act === 'delbank') {
    if (data.payments.some(p => p.bankId === id)) return alert('Is bank ki entries mojood hain, pehle woh hatayein.');
    if (confirm('Bank delete karein?')) { data.banks = data.banks.filter(b => b.id !== id); commit(); }
  }
  if (act === 'delbook' && confirm('Cheque book hatayein?')) { find('banks', id).books.splice(+button.dataset.n, 1); commit(); }
  if (act === 'newprod') {
    const box = button.closest('.pick'), f = box.closest('form');
    box.querySelector('[type=hidden]').value = 'new';
    box.querySelector('.hits').innerHTML = '<div class="muted">Naya product. Bill save hote hi stock mein aa jayega.</div>';
    f.price.value = f.sell.value = f.perThan.value = '';
  }
  if (act === 'delbuyline') { buy.lines.splice(+id, 1); render(); }
  if (act === 'showbuy') { openBuy = id; render(); scrollTo(0, 0); }
  if (act === 'backbuy') { openBuy = null; render(); }
  if (act === 'delbuy') {
    const b = Logic.purchases(data).find(b => b.id === id);
    if (!Logic.canRemovePurchase(data, b.lines)) return alert('Is bill ka maal bik chuka hai, pehle sale bill hatayein.');
    if (confirm('Supplier bill delete karein? Maal stock se nikal jayega.')) { data.moves = data.moves.filter(m => !b.lines.includes(m)); commit(); }
  }
  if (act === 'delline') { draft.lines.splice(+id, 1); render(); }
  if (act === 'showbill') { remember('bill'); page = 'bill'; openBill = id; render(); scrollTo(0, 0); }
  if (act === 'back') { openBill = null; render(); }
  if (act === 'delbill' && confirm('Poora bill delete karein? Maal stock mein wapas aa jayega.')) {
    data.moves = data.moves.filter(m => m.type !== 'out' || (m.billId || m.id) !== id); commit();
  }
  if (act === 'print') window.print();
  if (act === 'catalog') downloadCatalog();
  if (act === 'publish') publishShop();
  if (act === 'webopen') { history.pushState({ page: 'online', web: id }, ''); webItem = id; render(); scrollTo(0, 0); }
  if (act === 'webclose') history.back();
  if (act.startsWith('order')) orderAction(act, id);
  if (act === 'delcolour') deleteColour(id, button.dataset.colour);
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
    if (form.dataset.form === 'sbill') buy.partyId = '';
    return showHits(e.target);
  }
  if (form?.dataset.form === 'bill') draft[e.target.name] = e.target.value;
  if (form?.dataset.form === 'sbill') buy[e.target.name] = e.target.value;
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
    if (confirm('Maujooda data is backup se badal jayega. Theek hai?')) { data = Object.assign(Storage.empty(), d); draft = newDraft(); buy = newBuy(); await commit(); }
  } catch { alert('Yeh Khan Tex ki backup file nahi.'); }
});

Storage.load()
  .then(d => { data = d; render(); })
  .catch(() => { view.innerHTML = '<div class="card">Data parha nahi ja saka. Browser ka data clear na karein.</div>'; document.getElementById('nav').hidden = true; });

document.querySelector('header small').textContent += ' · ' + VERSION;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
