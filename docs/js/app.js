const VERSION = 'v3'; // header mein dikhta hai, taake pata chale naya version chal raha hai
let data = Storage.empty();
let tab = 'home';
let editing = null; // jis record ko badal rahe hain
let openBill = null; // jo bill screen par khula hai
const newDraft = () => ({ partyId: '', date: '', paid: '', lines: [] });
let draft = newDraft(); // jo bill abhi ban raha hai

const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-PK');
const rs = n => 'Rs ' + fmt(n);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const find = (list, id) => data[list].find(x => x.id === id);
const itemLabel = i => i ? [i.name, i.color, i.size].filter(Boolean).join(' · ') : '?';
const mtr = n => `${Logic.round(n)} m`;
const stockText = id => {
  const than = Logic.stock(data, id, 'than');
  return mtr(Logic.stock(data, id)) + (than > 0 ? ` · ${than} than` : '');
};
const itemOptions = () => data.items.map(i => `<option value="${i.id}">${esc(itemLabel(i))} (${stockText(i.id)})</option>`).join('');
const thanAttr = 'type="number" inputmode="numeric" min="0" step="1"';
const meterFields = rateLabel => field('than', 'Than (ginti, zaroori nahi)', '', thanAttr)
  + field('qty', 'Meter', '', 'type="number" inputmode="decimal" min="0.01" step="0.01" required')
  + field('price', rateLabel, '', num);
// Bill ki ek line, left se: Than | Name | Meter | Rate | Total (meter x rate)
const billHead = '<th>Than</th><th>Name</th><th>Meter</th><th>Rate</th><th>Total</th>';
const lineCells = l => `<td>${l.than || '-'}</td><td>${esc(itemLabel(find('items', l.itemId)))}</td><td>${Logic.round(l.qty)}</td><td>${Logic.round(l.price)}</td><td>${fmt(Logic.amount(l))}</td>`;

async function commit() {
  try { await Storage.save(data); }
  catch (e) { alert('Data save nahi hua: ' + e.message); data = await Storage.load(); }
  render();
}

function field(name, label, value = '', attrs = '') {
  return `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
}
const num = 'type="number" inputmode="decimal" min="0" step="any" required';

function home() {
  const stock = data.items.map(i => ({ i, n: Logic.stock(data, i.id) }));
  const total = Logic.round(stock.reduce((a, s) => a + s.n, 0));
  const value = stock.reduce((a, s) => a + s.n * s.i.cost, 0);
  const owedToUs = data.customers.reduce((a, c) => a + Logic.balance(data, c.id), 0);
  const weOwe = data.suppliers.reduce((a, c) => a + Logic.balance(data, c.id), 0);
  const low = stock.filter(s => s.n <= 20);
  const stat = (label, v) => `<div class="card"><div class="muted">${label}</div><div class="big">${v}</div></div>`;
  return `<div class="grid">
    ${stat('Total stock (meter)', total)}${stat('Stock ki qeemat (khareed)', rs(value))}
    ${stat('Customers se lena', rs(owedToUs))}${stat('Suppliers ko dena', rs(weOwe))}</div>
    <h2>Kam stock (20 meter ya kam)</h2>
    ${low.map(s => `<div class="card row"><span>${esc(itemLabel(s.i))}</span><span class="low">${stockText(s.i.id)}</span></div>`).join('') || '<div class="card muted">Koi nahi</div>'}
    <h2>Backup</h2>
    <div class="card"><p class="muted">Data sirf isi phone ke browser mein hai. Har hafte backup zaroor lein.</p>
    <button data-act="export">Backup download</button>
    <label style="margin-top:12px">Backup wapas laayein<input type="file" id="import" accept=".json"></label></div>`;
}

function items() {
  const e = editing ? find('items', editing) || {} : {};
  const open = editing && data.moves.find(m => m.opening && m.itemId === editing);
  return `<h2>${editing ? 'Product badlein' : 'New Product'}</h2>
  <form class="card" data-form="item">
    ${field('name', 'Name', e.name, 'required')}
    ${field('than', 'Than (ginti)', open?.than || '', thanAttr)}
    ${field('qty', 'Meter', open?.qty || '', 'type="number" inputmode="decimal" min="0" step="0.01"')}
    ${field('cost', 'Product rate (1 meter)', e.cost, num)}
    ${field('price', 'Sell rate (1 meter)', e.price, num)}
    <div class="calc">
      <div class="row"><span>Product price<br><small class="muted">meter × product rate</small></span><b data-calc="cost">Rs 0</b></div>
      <div class="row"><span>Sell price<br><small class="muted">meter × sell rate</small></span><b data-calc="sell">Rs 0</b></div>
      <div class="row"><span>Munafa (profit)</span><b data-calc="profit">Rs 0</b></div>
    </div>
    <p class="muted">Than aur Meter is product ka shuru ka stock ban jayega. Baad mein naya maal "Maal Aaya" mein daalein.</p>
    ${field('color', 'Rang (zaroori nahi)', e.color)}
    ${field('size', 'Size / arz (zaroori nahi)', e.size)}
    <button class="full">Save</button>
  </form>
  <h2>Products (${data.items.length})</h2>
  ${data.items.map(i => {
    const n = Logic.stock(data, i.id);
    return `<div class="card row"><div><b>${esc(itemLabel(i))}</b>
      <div class="muted">Stock ${stockText(i.id)}<br>Product rate ${rs(i.cost)}/m · Sell rate ${rs(i.price)}/m<br>Product price ${rs(n * i.cost)} · Sell price ${rs(n * i.price)}</div></div>
      <div><button class="ghost" data-act="edit" data-id="${i.id}">Edit</button> <button class="ghost" data-act="del" data-list="items" data-id="${i.id}">X</button></div></div>`;
  }).join('')}`;
}

function purchases() {
  const history = data.moves.filter(m => m.type === 'in').slice().reverse();
  const form = data.items.length && data.suppliers.length ? `<form class="card" data-form="purchase">
      <label>Kapra<select name="itemId" required><option value="">Chunein</option>${itemOptions()}</select></label>
      <label>Supplier<select name="partyId" required><option value="">Chunein</option>${data.suppliers.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      ${meterFields('Product rate (1 meter)')}
      ${field('paid', 'Abhi kitne paise diye', 0, num)}
      ${field('date', 'Tareekh', today(), 'type="date" required')}
      <button class="full">Save</button></form>`
    : '<div class="card">Pehle "Kapray" mein kapra aur "Log" mein supplier add karein.</div>';
  return `<h2>Maal aaya (khareed / tayyar)</h2>${form}<h2>History</h2>
  ${history.map(m => `<div class="card row"><div><b>${esc(itemLabel(find('items', m.itemId)))}</b>
    <div class="muted">${esc(m.date)} · ${m.opening ? 'Shuru ka stock' : esc(find('suppliers', m.partyId)?.name)}<br>${m.than ? m.than + ' than · ' : ''}${mtr(m.qty)} × ${rs(m.price)} = ${rs(Logic.amount(m))}${m.opening ? '' : ' · Paid ' + rs(m.paid)}</div></div>
    <button class="ghost" data-act="delmove" data-id="${m.id}">X</button></div>`).join('') || '<div class="card muted">Abhi kuch nahi</div>'}`;
}

const billNo = b => b.no ? `#${b.no}` : '';

function billScreen(b) {
  const c = find('customers', b.partyId) || {};
  const t = Logic.totals(b.lines);
  return `<button class="ghost noprint" data-act="back">← Wapas</button>
  <div class="card bill">
    <div class="bill-top"><b>Khan Tex</b><span>Bill ${billNo(b)}</span></div>
    <div class="bill-body">
      <div class="row bill-meta"><div><b>${esc(c.name)}</b><div class="muted">${[c.city, c.phone].filter(Boolean).map(esc).join(' · ')}</div></div><span>${esc(b.date)}</span></div>
      <table class="bt"><thead><tr>${billHead}</tr></thead>
        <tbody>${b.lines.map(l => `<tr>${lineCells(l)}</tr>`).join('')}</tbody>
        <tfoot><tr><td>${t.than || '-'}</td><td>Total</td><td>${t.meter}</td><td></td><td>${fmt(t.amount)}</td></tr></tfoot></table>
      <div class="row"><span>Paid</span><span>${rs(b.paid)}</span></div>
      <div class="row"><span>Is bill ka baqi</span><b>${rs(b.total - b.paid)}</b></div>
      <div class="row"><span>Customer ka kul baqi</span><b>${rs(Logic.balance(data, b.partyId))}</b></div>
    </div>
  </div>
  <div class="noprint"><button data-act="print">Print / PDF</button> <button data-act="whatsapp">WhatsApp par bhejein</button></div>`;
}

function billText(b) {
  const c = find('customers', b.partyId) || {};
  const t = Logic.totals(b.lines);
  return [`Khan Tex - Bill ${billNo(b)}`, `${b.date} - ${[c.name, c.city].filter(Boolean).join(', ')}`, '',
    'Than | Name | Meter x Rate = Total',
    ...b.lines.map(l => `${l.than || '-'} | ${itemLabel(find('items', l.itemId))} | ${Logic.round(l.qty)} x ${Logic.round(l.price)} = ${fmt(Logic.amount(l))}`),
    '', `Total: ${t.than ? t.than + ' than, ' : ''}${t.meter} m = ${rs(t.amount)}`,
    `Paid: ${rs(b.paid)}`, `Is bill ka baqi: ${rs(b.total - b.paid)}`, `Kul baqi: ${rs(Logic.balance(data, b.partyId))}`].join('\n');
}

function bills() {
  const all = Logic.bills(data);
  const shown = openBill && all.find(b => b.id === openBill);
  if (shown) return billScreen(shown);
  if (!data.items.length || !data.customers.length) return '<div class="card">Pehle "Kapray" mein kapra aur "Log" mein customer add karein.</div>';
  const total = draft.lines.reduce((a, l) => a + Logic.amount(l), 0);
  return `<h2>Naya bill</h2>
  <form class="card" data-form="line">
    <label>Kapra<select name="itemId" required><option value="">Chunein</option>${itemOptions()}</select></label>
    ${meterFields('Sell rate (1 meter)')}
    <button class="full">+ Bill mein daalein</button>
  </form>
  ${draft.lines.length ? `<div class="card"><table class="bt"><thead><tr>${billHead}<th></th></tr></thead><tbody>
    ${draft.lines.map((l, n) => `<tr>${lineCells(l)}<td><button class="ghost" data-act="delline" data-id="${n}">X</button></td></tr>`).join('')}
  </tbody></table></div>` : ''}
  <form class="card" data-form="bill">
    <div class="row big"><span>Total</span><span>${rs(total)}</span></div>
    <label>Customer<select name="partyId" required><option value="">Chunein</option>${data.customers.map(p => `<option value="${p.id}" ${p.id === draft.partyId ? 'selected' : ''}>${esc(p.name)}${p.city ? ' - ' + esc(p.city) : ''}</option>`).join('')}</select></label>
    ${field('paid', 'Abhi kitne paise liye', draft.paid, 'type="number" inputmode="decimal" min="0" step="any" placeholder="0"')}
    ${field('date', 'Tareekh', draft.date || today(), 'type="date" required')}
    <button class="full">Bill banayein</button>
  </form>
  <h2>Purane bill</h2>
  ${all.slice().reverse().map(b => `<div class="card row"><div><b>${billNo(b)} ${esc(find('customers', b.partyId)?.name)}</b><div class="muted">${esc(b.date)} · ${rs(b.total)} · Baqi ${rs(b.total - b.paid)}</div></div>
    <div><button class="ghost" data-act="showbill" data-id="${b.id}">Dekhein</button> <button class="ghost" data-act="delbill" data-id="${b.id}">X</button></div></div>`).join('') || '<div class="card muted">Abhi koi bill nahi</div>'}`;
}

function people() {
  const section = (list, title) => {
    const e = editing ? find(list, editing) || {} : {};
    return `<h2>${title}</h2>
    <form class="card" data-form="person" data-list="${list}">
      ${field('name', 'Naam', e.name, 'required')}
      ${field('phone', 'Phone', e.phone, 'type="tel"')}
      ${list === 'customers' ? field('city', 'City (shehar)', e.city) : ''}
      ${field('address', 'Pata', e.address)}
      <button class="full">${e.id ? 'Update' : 'Add'}</button>
    </form>
    ${data[list].map(p => {
      const bal = Logic.balance(data, p.id);
      return `<div class="card"><div class="row"><div><b>${esc(p.name)}</b><div class="muted">${[p.phone, p.city, p.address].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div><button class="ghost" data-act="edit" data-id="${p.id}">Edit</button> <button class="ghost" data-act="del" data-list="${list}" data-id="${p.id}">X</button></div></div>
      <div class="row"><span>Baqi: <b>${rs(bal)}</b></span>${bal > 0 ? `<button class="ghost" data-act="pay" data-id="${p.id}">Payment likhein</button>` : ''}</div></div>`;
    }).join('')}`;
  };
  return section('customers', 'Customers') + section('suppliers', 'Suppliers');
}

// New Product form: meter x rate se product price, sell price aur munafa
function updateCalc(form) {
  const q = +form.qty.value || 0;
  const cost = Logic.amount({ qty: q, price: +form.cost.value || 0 });
  const sell = Logic.amount({ qty: q, price: +form.price.value || 0 });
  form.querySelector('[data-calc=cost]').textContent = rs(cost);
  form.querySelector('[data-calc=sell]').textContent = rs(sell);
  const profit = form.querySelector('[data-calc=profit]');
  profit.textContent = rs(sell - cost);
  profit.classList.toggle('low', sell < cost);
}

function render() {
  view.innerHTML = { home, items, in: purchases, out: bills, people }[tab]();
  const itemForm = view.querySelector('[data-form=item]');
  if (itemForm) updateCalc(itemForm);
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}

document.getElementById('nav').onclick = e => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab; editing = null; openBill = null; render(); scrollTo(0, 0);
};

view.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  const v = Object.fromEntries(new FormData(form));
  for (const k in v) v[k] = v[k].trim();
  const kind = form.dataset.form;
  if (kind === 'purchase') {
    const m = { ...v, id: uid(), type: 'in', than: +v.than, qty: +v.qty, price: +v.price, paid: +v.paid };
    if (m.paid > Logic.amount(m)) return alert('Paid raqam total se zyada hai.');
    data.moves.push(m);
  } else if (kind === 'line') {
    const l = { itemId: v.itemId, than: +v.than, qty: +v.qty, price: +v.price };
    const used = draft.lines.filter(x => x.itemId === l.itemId).reduce((n, x) => n + x.qty, 0);
    if (Logic.round(used + l.qty) > Logic.stock(data, l.itemId)) return alert('Itna stock nahi hai. Mojood: ' + stockText(l.itemId));
    draft.lines.push(l);
    return render();
  } else if (kind === 'bill') {
    const pending = view.querySelector('[data-form=line]');
    if (pending.itemId.value && pending.qty.value) return alert('Pehle "+ Bill mein daalein" dabayein.');
    if (!draft.lines.length) return alert('Bill mein pehle kapra daalein.');
    if (draft.lines.some(l => !find('items', l.itemId) || draft.lines.filter(x => x.itemId === l.itemId).reduce((n, x) => n + x.qty, 0) > Logic.stock(data, l.itemId) + 0.001))
      return alert('Kisi kapre ka stock kam hai. Bill ki lines check karein.');
    const paid = +v.paid;
    if (paid > draft.lines.reduce((a, l) => a + Logic.amount(l), 0)) return alert('Paid raqam total se zyada hai.');
    const billId = uid(), no = (data.lastBill || 0) + 1;
    data.moves.push(...Logic.splitPaid(draft.lines.map(l => ({ ...l, id: uid(), type: 'out', partyId: v.partyId, date: v.date, billId, billNo: no })), paid));
    data.lastBill = no;
    draft = newDraft();
    openBill = billId;
    scrollTo(0, 0);
  } else if (kind === 'item') {
    const meters = +v.qty || 0, cost = +v.cost, price = +v.price;
    const item = editing && find('items', editing);
    const id = item ? item.id : uid();
    const open = data.moves.find(m => m.opening && m.itemId === id); // shuru ka stock
    if (item && Logic.round(Logic.stock(data, id) - (open ? open.qty : 0) + meters) < 0)
      return alert('Shuru ka stock itna kam nahi ho sakta, kyunki maal bik chuka hai.');
    const fields = { name: v.name, color: v.color, size: v.size, cost, price };
    if (item) Object.assign(item, fields); else data.items.push({ id, ...fields });
    const entry = { than: +v.than || 0, qty: meters, price: cost, paid: Logic.amount({ qty: meters, price: cost }) };
    if (open && meters > 0) Object.assign(open, entry);
    else if (open) data.moves = data.moves.filter(m => m !== open);
    else if (meters > 0) data.moves.push({ id: uid(), type: 'in', opening: true, itemId: id, partyId: '', date: today(), ...entry });
    editing = null;
  } else {
    const list = form.dataset.list;
    const old = editing && find(list, editing);
    if (old) Object.assign(old, v); else data[list].push({ id: uid(), ...v });
    editing = null;
  }
  commit();
});

view.addEventListener('click', e => {
  const { act, id, list } = e.target.dataset;
  if (act === 'edit') { editing = id; render(); scrollTo(0, 0); }
  if (act === 'del') {
    const used = data.moves.filter(m => m.itemId === id || m.partyId === id);
    if (used.some(m => !m.opening)) return alert('Is ki history maujood hai, pehle woh entries hatayein.');
    if (confirm('Delete karein?')) {
      data[list] = data[list].filter(x => x.id !== id);
      data.moves = data.moves.filter(m => !used.includes(m)); // sirf shuru ka stock hota hai to woh bhi hat jata hai
      editing = null; commit();
    }
  }
  if (act === 'delmove') {
    const m = find('moves', id);
    if (!Logic.canRemoveMove(data, m)) return alert('Yeh maal bik chuka hai, pehle sale entry hatayein.');
    if (confirm('Entry delete karein?')) { data.moves = data.moves.filter(x => x.id !== id); commit(); }
  }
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
  if (act === 'pay') {
    const owed = Logic.balance(data, id);
    let left = Number(prompt('Kitni payment hui?'));
    if (!(left > 0)) return;
    if (left > owed) return alert('Raqam baqi se zyada hai.');
    for (const m of data.moves.filter(m => m.partyId === id)) {
      const pay = Math.min(left, Logic.amount(m) - m.paid);
      m.paid += pay; left -= pay;
    }
    commit();
  }
  if (act === 'export') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `khantex-backup-${today()}.json`;
    a.click();
  }
});

// Bill banate waqt likha hua mehfooz rakhein, aur kapra chunne par rate bhar dein
view.addEventListener('input', e => {
  const form = e.target.closest('[data-form]');
  if (form?.dataset.form === 'bill') draft[e.target.name] = e.target.value;
  if (form?.dataset.form === 'item') updateCalc(form);
});
view.addEventListener('change', async e => {
  if (e.target.name === 'itemId') {
    const form = e.target.form, item = find('items', e.target.value);
    if (item) form.price.value = form.dataset.form === 'line' ? item.price : item.cost;
  }
  if (e.target.id !== 'import' || !e.target.files[0]) return;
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
