// Customer ki dukaan. Sara saman catalog.json se aata hai (app ke "Online Shop" page se banti hai).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const waNumber = text => {
  let n = String(text || '').replace(/\D/g, '');
  if (n.startsWith('00')) n = n.slice(2);
  else if (n.startsWith('0')) n = '92' + n.slice(1);
  return n;
};
const photo = p => /^data:image\//.test(p.photo || '') ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy">` : esc(p.name.slice(0, 2).toUpperCase());

let shop = {}, products = [], category = '';
let cart = [];
try { cart = JSON.parse(localStorage.getItem('zkt.cart')) || []; } catch {}

const find = id => products.find(p => p.id === id);
const lineMeters = l => l.unit === 'than' ? l.qty * find(l.id).perThan : l.qty;
const lineTotal = l => Math.round(lineMeters(l) * find(l.id).price);
const lineText = l => l.unit === 'than' ? `${l.qty} than (${lineMeters(l)} m)` : `${l.qty} m`;

function saveCart() {
  try { localStorage.setItem('zkt.cart', JSON.stringify(cart)); } catch {}
  $('count').textContent = cart.length;
}

function renderGrid() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const list = products.filter(p => (!category || p.category === category)
    && words.every(w => [p.name, p.color, p.category, p.description].join(' ').toLowerCase().includes(w)));
  if ($('sort').value) list.sort((a, b) => ($('sort').value === 'low' ? 1 : -1) * (a.price - b.price));
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  $('chips').innerHTML = categories.length ? ['', ...categories].map(c => `<button class="chip ${c === category ? 'on' : ''}" data-cat="${esc(c)}">${esc(c || 'Sab')}</button>`).join('') : '';
  $('found').textContent = products.length ? `${list.length} kapray` : '';
  $('grid').innerHTML = list.map(p => `<button class="item" data-open="${esc(p.id)}"><div class="photo">${photo(p)}${p.available ? '' : '<span class="out">Khatam</span>'}</div>
    <div class="info"><b>${esc(p.name)}</b><small>${esc([p.color, p.category].filter(Boolean).join(' · '))}</small><span class="price">${rs(p.price)} / meter</span></div></button>`).join('')
    || `<div class="empty">${products.length ? 'Is naam ka koi kapra nahi mila.' : 'Naya maal jald aa raha hai.'}</div>`;
}

const closeButton = '<button class="close" data-close>✕</button>';
function show(html) {
  $('sheet').innerHTML = closeButton + html;
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
}

function openProduct(id) {
  const p = find(id);
  if (!p) return;
  show(`<div class="photo">${photo(p)}</div><div class="body">
    <h2>${esc(p.name)}</h2><div class="muted">${esc([p.color, p.category].filter(Boolean).join(' · '))}</div>
    <span class="price">${rs(p.price)} / meter</span><p>${esc(p.description)}</p>
    ${p.available ? `<form id="add" data-id="${esc(p.id)}">
      ${p.perThan ? `<label>Kaise chahiye<select name="unit"><option value="meter">Meter</option><option value="than">Poora than (1 than = ${esc(p.perThan)} m)</option></select></label>` : ''}
      <label>Kitna<input name="qty" type="number" inputmode="decimal" min="0.5" step="0.5" value="4" required></label>
      <div class="row"><span>Total</span><b id="total"></b></div>
      <button class="full">Cart mein daalein</button></form>` : '<p><b>Yeh kapra abhi khatam hai.</b></p>'}</div>`);
  updateTotal();
}

function updateTotal() {
  const form = $('add');
  if (!form) return;
  const l = { id: form.dataset.id, qty: +form.qty.value || 0, unit: form.unit?.value || 'meter' };
  $('total').textContent = rs(lineTotal(l));
}

function openCart() {
  const total = cart.reduce((n, l) => n + lineTotal(l), 0);
  show(`<div class="body"><h2>Aap ka Cart</h2>
    ${cart.map((l, i) => `<div class="row"><div><b>${esc(find(l.id).name)}</b><div class="muted">${lineText(l)} × ${rs(find(l.id).price)}</div></div><div><b>${rs(lineTotal(l))}</b> <button class="chip" data-remove="${i}">✕</button></div></div>`).join('')}
    ${!cart.length ? '<p class="muted">Cart khali hai.</p>' : `<div class="row"><b>Total</b><b>${rs(total)}</b></div>
    ${waNumber(shop.whatsapp) ? `<form id="order">
      <label>Naam<input name="name" required></label>
      <label>Phone<input name="phone" type="tel" required></label>
      <label>City<input name="city" required></label>
      <label>Pata<textarea name="address" rows="2" required></textarea></label>
      <button class="full">WhatsApp par order bhejein</button>
      <p class="muted">WhatsApp khulega, wahan "Send" dabayein. Dukaan order, delivery aur payment confirm karegi.</p></form>`
      : '<p class="muted">Online order abhi shuru nahi hua.</p>'}`}</div>`);
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-open],[data-cat],[data-close],[data-remove]');
  if (e.target === $('sheet')) return $('sheet').close();
  if (!t) return;
  if (t.dataset.open) openProduct(t.dataset.open);
  if (t.dataset.cat !== undefined) { category = t.dataset.cat; renderGrid(); }
  if (t.dataset.close !== undefined) $('sheet').close();
  if (t.dataset.remove) { cart.splice(+t.dataset.remove, 1); saveCart(); openCart(); }
});
$('cartBtn').onclick = openCart;
$('search').oninput = renderGrid;
$('sort').onchange = renderGrid;
$('sheet').addEventListener('input', updateTotal);
$('sheet').addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target, v = Object.fromEntries(new FormData(form));
  if (form.id === 'add') {
    cart.push({ id: form.dataset.id, qty: +v.qty, unit: v.unit || 'meter' });
    saveCart();
    return openCart();
  }
  const total = cart.reduce((n, l) => n + lineTotal(l), 0);
  const text = [`*Naya order - ${shop.name}*`, '', ...cart.map((l, i) => `${i + 1}. ${find(l.id).name}${find(l.id).color ? ' (' + find(l.id).color + ')' : ''}: ${lineText(l)} = ${rs(lineTotal(l))}`),
    '', `Total: ${rs(total)}`, '', `Naam: ${v.name}`, `Phone: ${v.phone}`, `City: ${v.city}`, `Pata: ${v.address}`].join('\n');
  window.open(`https://wa.me/${waNumber(shop.whatsapp)}?text=${encodeURIComponent(text)}`, '_blank');
});

fetch('catalog.json', { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(); return r.json(); })
  .then(c => {
    shop = c.shop || {};
    products = (c.products || []).filter(p => p && p.id && p.name && p.price > 0);
    cart = cart.filter(l => find(l.id)?.available && (l.unit !== 'than' || find(l.id).perThan));
    saveCart();
    renderGrid();
    $('footer').innerHTML = `<b>${esc(shop.name)}</b><div>Guaranteed Colour</div>${[shop.address, shop.note, shop.whatsapp && 'WhatsApp: ' + shop.whatsapp].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('')}`;
    if (waNumber(shop.whatsapp)) { $('wa').href = `https://wa.me/${waNumber(shop.whatsapp)}`; $('wa').hidden = false; }
  })
  .catch(() => { $('grid').innerHTML = '<div class="empty">Dukaan load nahi hui. Internet check karke dobara kholein.</div>'; });
