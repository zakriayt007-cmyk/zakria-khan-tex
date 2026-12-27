let data = Storage.empty();
let tab = 'home';
let editing = null; // jis record ko badal rahe hain

const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const find = (list, id) => data[list].find(x => x.id === id);
const itemLabel = i => i ? `${i.name} · ${i.color} · ${i.size}` : '?';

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
  const total = stock.reduce((a, s) => a + s.n, 0);
  const value = stock.reduce((a, s) => a + s.n * s.i.cost, 0);
  const owedToUs = data.customers.reduce((a, c) => a + Logic.balance(data, c.id), 0);
  const weOwe = data.suppliers.reduce((a, c) => a + Logic.balance(data, c.id), 0);
  const low = stock.filter(s => s.n <= 5);
  const stat = (label, v) => `<div class="card"><div class="muted">${label}</div><div class="big">${v}</div></div>`;
  return `<div class="grid">
    ${stat('Total stock (pieces)', total)}${stat('Stock ki qeemat (khareed)', rs(value))}
    ${stat('Customers se lena', rs(owedToUs))}${stat('Suppliers ko dena', rs(weOwe))}</div>
    <h2>Kam stock (5 ya kam)</h2>
    ${low.map(s => `<div class="card row"><span>${esc(itemLabel(s.i))}</span><span class="low">${s.n}</span></div>`).join('') || '<div class="card muted">Koi nahi</div>'}
    <h2>Backup</h2>
    <div class="card"><p class="muted">Data sirf isi phone ke browser mein hai. Har hafte backup zaroor lein.</p>
    <button data-act="export">Backup download</button>
    <label style="margin-top:12px">Backup wapas laayein<input type="file" id="import" accept=".json"></label></div>`;
}

function items() {
  const e = editing ? find('items', editing) : {};
  return `<h2>${editing ? 'Kapra badlein' : 'Naya kapra'}</h2>
  <form class="card" data-form="item">
    ${field('name', 'Naam', e.name, 'required')}
    ${field('color', 'Rang', e.color, 'required')}
    ${field('size', 'Size (S, M, L, XL...)', e.size, 'required')}
    ${field('cost', 'Khareed / banane ki qeemat (1 piece)', e.cost, num)}
    ${field('price', 'Bechne ki qeemat (1 piece)', e.price, num)}
    <button class="full">Save</button>
  </form>
  <h2>Kapray (${data.items.length})</h2>
  ${data.items.map(i => `<div class="card row"><div><b>${esc(itemLabel(i))}</b><div class="muted">Stock ${Logic.stock(data, i.id)} · Sale ${rs(i.price)}</div></div>
    <div><button class="ghost" data-act="edit" data-id="${i.id}">Edit</button> <button class="ghost" data-act="del" data-list="items" data-id="${i.id}">X</button></div></div>`).join('')}`;
}

function moves(type) {
  const list = type === 'in' ? 'suppliers' : 'customers';
  const who = type === 'in' ? 'Supplier' : 'Customer';
  const history = data.moves.filter(m => m.type === type).slice().reverse();
  const form = data.items.length && data[list].length ? `<form class="card" data-form="move" data-type="${type}">
      <label>Kapra<select name="itemId" required><option value="">Chunein</option>${data.items.map(i => `<option value="${i.id}">${esc(itemLabel(i))} (stock ${Logic.stock(data, i.id)})</option>`).join('')}</select></label>
      <label>${who}<select name="partyId" required><option value="">Chunein</option>${data[list].map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      ${field('qty', 'Tadaad (pieces)', '', 'type="number" inputmode="numeric" min="1" step="1" required')}
      ${field('price', 'Qeemat (1 piece)', '', num)}
      ${field('paid', 'Abhi kitne paise diye/liye', 0, num)}
      ${field('date', 'Tareekh', today(), 'type="date" required')}
      <button class="full">Save</button></form>`
    : `<div class="card">Pehle "Kapray" mein kapra aur "Log" mein ${who.toLowerCase()} add karein.</div>`;
  return `<h2>${type === 'in' ? 'Maal aaya (khareed / tayyar)' : 'Maal gaya (sale)'}</h2>${form}<h2>History</h2>
  ${history.map(m => `<div class="card row"><div><b>${esc(itemLabel(find('items', m.itemId)))}</b>
    <div class="muted">${esc(m.date)} · ${esc(find(list, m.partyId)?.name)}<br>${m.qty} × ${rs(m.price)} = ${rs(m.qty * m.price)} · Paid ${rs(m.paid)}</div></div>
    <button class="ghost" data-act="delmove" data-id="${m.id}">X</button></div>`).join('') || '<div class="card muted">Abhi kuch nahi</div>'}`;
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

function render() {
  view.innerHTML = { home, items, in: () => moves('in'), out: () => moves('out'), people }[tab]();
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}

document.getElementById('nav').onclick = e => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab; editing = null; render(); scrollTo(0, 0);
};

view.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  const v = Object.fromEntries(new FormData(form));
  for (const k in v) v[k] = v[k].trim();
  const kind = form.dataset.form;
  if (kind === 'move') {
    const type = form.dataset.type;
    const m = { ...v, id: uid(), type, qty: +v.qty, price: +v.price, paid: +v.paid };
    if (type === 'out' && m.qty > Logic.stock(data, m.itemId)) return alert('Itna stock nahi hai.');
    if (m.paid > m.qty * m.price) return alert('Paid raqam total se zyada hai.');
    data.moves.push(m);
  } else {
    const list = kind === 'item' ? 'items' : form.dataset.list;
    if (kind === 'item') { v.cost = +v.cost; v.price = +v.price; }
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
    if (data.moves.some(m => m.itemId === id || m.partyId === id)) return alert('Is ki history maujood hai, pehle woh entries hatayein.');
    if (confirm('Delete karein?')) { data[list] = data[list].filter(x => x.id !== id); editing = null; commit(); }
  }
  if (act === 'delmove') {
    const m = find('moves', id);
    if (!Logic.canRemoveMove(data, m)) return alert('Yeh maal bik chuka hai, pehle sale entry hatayein.');
    if (confirm('Entry delete karein?')) { data.moves = data.moves.filter(x => x.id !== id); commit(); }
  }
  if (act === 'pay') {
    const owed = Logic.balance(data, id);
    let left = Number(prompt('Kitni payment hui?'));
    if (!(left > 0)) return;
    if (left > owed) return alert('Raqam baqi se zyada hai.');
    for (const m of data.moves.filter(m => m.partyId === id)) {
      const pay = Math.min(left, m.qty * m.price - m.paid);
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

view.addEventListener('change', async e => {
  if (e.target.id !== 'import' || !e.target.files[0]) return;
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Logic.validBackup(d)) throw new Error();
    if (confirm('Maujooda data is backup se badal jayega. Theek hai?')) { data = d; await commit(); }
  } catch { alert('Yeh Khan Tex ki backup file nahi.'); }
});

Storage.load()
  .then(d => { data = d; render(); })
  .catch(() => { view.innerHTML = '<div class="card">Data parha nahi ja saka. Browser ka data clear na karein.</div>'; document.getElementById('nav').hidden = true; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
