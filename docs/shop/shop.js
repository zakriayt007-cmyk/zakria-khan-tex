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
const colour = (p, id) => (p.colors || []).find(c => c.id === id);
const lineName = l => find(l.id).name + (l.color ? ' - ' + colour(find(l.id), l.color).name : find(l.id).color ? ' (' + find(l.id).color + ')' : '');
const subtotal = () => cart.reduce((n, l) => n + lineTotal(l), 0);
const canPayOnline = () => !!(shop.payName && shop.payNumber);
const delivery = () => Math.max(0, Number(shop.delivery) || 0);
const hasPhoto = p => /^(data:image\/|p\/[a-f0-9]+\.jpg$)/.test(p.photo || '');
const photo = p => hasPhoto(p) ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy">` : esc(p.name.slice(0, 2).toUpperCase());

let shop = {}, products = [], category = '';
let cart = [];
try { cart = JSON.parse(localStorage.getItem('zkt.cart')) || []; } catch {}

const find = id => products.find(p => p.id === id);
const SUIT = 4; // 1 suit = 4 meter
const suitPrice = p => Math.round(p.price * SUIT);
const lineMeters = l => l.qty * SUIT;
const lineTotal = l => Math.round(lineMeters(l) * find(l.id).price);
const lineText = l => `${l.qty} suit (${lineMeters(l)} m)`;
const stepper = (key, label, qty) => `<label>${label}<span class="step"><button type="button" data-step="-1">−</button><input data-qty="${esc(key)}" type="number" inputmode="numeric" min="1" step="1" value="${esc(qty)}" required><button type="button" data-step="1">+</button></span></label>`;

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
    <div class="info"><b>${esc(p.name)}</b><small>${esc([p.color, p.category, p.colors?.length ? p.colors.length + ' colour' : ''].filter(Boolean).join(' · '))}</small><span class="price">${rs(suitPrice(p))} / suit</span></div></button>`).join('')
    || `<div class="empty">${products.length ? 'Is naam ka koi kapra nahi mila.' : 'Naya maal jald aa raha hai.'}</div>`;
}

const closeButton = '<button class="close" data-close>✕</button>';
function show(html) {
  $('sheet').innerHTML = closeButton + html;
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
}

let picked = new Map(); // chune hue colour -> kitna

function openProduct(id) {
  const p = find(id);
  if (!p) return;
  picked = new Map();
  const colors = p.colors || [];
  show(`<div class="photo" id="big">${photo(p)}</div><div class="body">
    <h2>${esc(p.name)}</h2><div class="muted">${esc([p.color, p.category].filter(Boolean).join(' · '))}</div>
    <span class="price">${rs(suitPrice(p))} / suit</span> <span class="muted">(1 suit = ${SUIT} meter)</span><p>${esc(p.description)}</p>
    ${colors.length ? `<b>Colour chunein (ek se zyada bhi)</b><div class="colours">${colors.map(c => `<button type="button" class="swatch" data-colour="${esc(c.id)}" aria-pressed="false">
      <span class="photo">${photo(c)}${c.available && p.available ? '' : '<span class="out">Khatam</span>'}</span>${esc(c.name)}</button>`).join('')}</div>` : ''}
    ${p.available ? `<form id="add" data-id="${esc(p.id)}">
      <div id="qtys">${colors.length ? '<p class="muted">Upar se colour par tap karein.</p>' : stepper('', 'Kitne suit', 1)}</div>
      <div class="row"><span>Total</span><b id="total"></b></div>
      <button class="full">Cart mein daalein</button></form>` : '<p><b>Yeh kapra abhi khatam hai.</b></p>'}</div>`);
  updateTotal();
}

function toggleColour(button) {
  const form = $('add');
  if (!form) return;
  const p = find(form.dataset.id), c = colour(p, button.dataset.colour);
  if (hasPhoto(c)) $('big').innerHTML = photo(c);
  if (!c.available) return;
  if (picked.has(c.id)) picked.delete(c.id); else picked.set(c.id, 1);
  button.classList.toggle('on', picked.has(c.id));
  button.setAttribute('aria-pressed', picked.has(c.id));
  $('qtys').innerHTML = [...picked].map(([id, qty]) => stepper(id, esc(colour(p, id).name) + ' - kitne suit', qty)).join('')
    || '<p class="muted">Upar se colour par tap karein.</p>';
  updateTotal();
}

const formLines = form => [...form.querySelectorAll('[data-qty]')].map(i => ({ id: form.dataset.id, color: i.dataset.qty, qty: Math.max(0, Math.floor(+i.value || 0)), unit: 'suit' }));

function updateTotal(e) {
  if (e?.target.dataset.qty) picked.set(e.target.dataset.qty, e.target.value);
  const form = $('add');
  if (form) $('total').textContent = rs(formLines(form).reduce((n, l) => n + lineTotal(l), 0));
}

function openCart() {
  const sum = subtotal();
  show(`<div class="body"><h2>Aap ka Cart</h2>
    ${cart.map((l, i) => `<div class="row"><div><b>${esc(lineName(l))}</b><div class="muted">${lineText(l)} × ${rs(suitPrice(find(l.id)))}</div></div><div><b>${rs(lineTotal(l))}</b> <button class="chip" data-remove="${i}">✕</button></div></div>`).join('')}
    ${!cart.length ? '<p class="muted">Cart khali hai.</p>' : `<button class="chip" data-close>+ Aur kapray dekhein</button>
    ${delivery() ? `<div class="row"><span>Kapron ka total</span><span>${rs(sum)}</span></div><div class="row"><span>Delivery fee</span><span>${rs(delivery())}</span></div>` : ''}
    <div class="row"><b>Total</b><b>${rs(sum + delivery())}</b></div>
    ${waNumber(shop.whatsapp) ? `<form id="order">
      <label>Naam<input name="name" required></label>
      <label>Phone<input name="phone" type="tel" required></label>
      <label>City<input name="city" required></label>
      <label>Pata<textarea name="address" rows="2" required></textarea></label>
      <label>Payment ka tareeqa<select name="pay" id="pay"><option value="cod">Cash on delivery (maal milne par paise)</option>${canPayOnline() ? '<option value="online">Online payment (bank / Easypaisa / JazzCash)</option>' : ''}</select></label>
      ${canPayOnline() ? `<div id="payBox" hidden><p>Is account mein <b>${rs(sum + delivery())}</b> bhejein:</p><div class="account">${[['Bank', shop.payBank], ['Account ka naam', shop.payName], ['Account number', shop.payNumber]].filter(x => x[1]).map(([label, value]) => `<small class="muted">${label}</small><b>${esc(value)}</b>`).join('')}</div>
        <label>Transaction ID (TID)<input name="trx" maxlength="40"></label></div>` : ''}
      <button class="full">${shop.orders?.url ? 'Order karein' : 'WhatsApp par order bhejein'}</button>
      <p class="muted">${shop.orders?.url ? '' : 'WhatsApp khulega, wahan "Send" dabayein. '}Dukaan order, delivery aur payment confirm karegi.</p></form>`
      : '<p class="muted">Online order abhi shuru nahi hua.</p>'}`}</div>`);
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-open],[data-cat],[data-close],[data-remove],[data-colour]');
  if (e.target === $('sheet')) return $('sheet').close();
  const step = e.target.closest('[data-step]');
  if (step) {
    const input = step.parentElement.querySelector('input');
    input.value = Math.max(1, (Math.floor(+input.value) || 0) + Number(step.dataset.step));
    return updateTotal({ target: input });
  }
  if (!t) return;
  if (t.dataset.colour) toggleColour(t);
  if (t.dataset.open) openProduct(t.dataset.open);
  if (t.dataset.cat !== undefined) { category = t.dataset.cat; renderGrid(); }
  if (t.dataset.close !== undefined) $('sheet').close();
  if (t.dataset.remove) { cart.splice(+t.dataset.remove, 1); saveCart(); openCart(); }
});
$('cartBtn').onclick = openCart;
$('search').oninput = renderGrid;
$('sort').onchange = renderGrid;
$('sheet').addEventListener('input', updateTotal);
$('sheet').addEventListener('change', e => {
  if (e.target.id !== 'pay' || !$('payBox')) return;
  const online = e.target.value === 'online';
  $('payBox').hidden = !online;
  $('payBox').querySelector('input').required = online;
});
$('sheet').addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target, v = Object.fromEntries(new FormData(form));
  if (form.id === 'add') {
    const lines = formLines(form).filter(l => l.qty > 0);
    if (!lines.length) return alert('Pehle colour par tap karke chunein.');
    for (const line of lines) {
      const same = cart.find(l => l.id === line.id && (l.color || '') === line.color && l.unit === line.unit);
      if (same) same.qty += line.qty; else cart.push(line);
    }
    saveCart();
    return openCart();
  }
  const total = subtotal() + delivery();
  const trx = v.pay === 'online' ? String(v.trx || '').trim() : '';
  const payment = v.pay === 'online' ? `Online payment (TID: ${trx})` : 'Cash on delivery';
  const text = [`*Naya order - ${shop.name}*`, '', ...cart.map((l, i) => `${i + 1}. ${lineName(l)}: ${lineText(l)} = ${rs(lineTotal(l))}`),
    '', ...(delivery() ? [`Kapron ka total: ${rs(subtotal())}`, `Delivery fee: ${rs(delivery())}`] : []), `Total: ${rs(total)}`, `Payment: ${payment}`, '', `Naam: ${v.name}`, `Phone: ${v.phone}`, `City: ${v.city}`, `Pata: ${v.address}`].join('\n');
  const link = `https://wa.me/${waNumber(shop.whatsapp)}?text=${encodeURIComponent(text)}`;
  if (!shop.orders?.url) return window.open(link, '_blank');
  sendOrder(form, link, {
    ...v, total, delivery: delivery(),
    items: cart.map(l => ({ name: lineName(l), qty: lineText(l), amount: lineTotal(l),
      id: l.id, colour: l.color ? colour(find(l.id), l.color).name : '', suits: l.qty, meters: lineMeters(l), price: find(l.id).price }))
      // payment ki baat pehli cheez ke saath jati hai (database mein alag khana nahi chahiye)
      .map((item, n) => n ? item : { ...item, pay: v.pay, trx })
  });
});

// Order seedha dukaan ke andar. Na ja sake to WhatsApp wala raasta.
async function sendOrder(form, link, order) {
  const button = form.querySelector('button');
  button.disabled = true;
  button.textContent = 'Order bheja ja raha hai...';
  const whatsapp = `<a class="cta" href="${esc(link)}" target="_blank" rel="noopener">WhatsApp par bhejein</a>`;
  try {
    const r = await fetch(`${shop.orders.url}/rest/v1/orders`, {
      method: 'POST', headers: { apikey: shop.orders.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ name: order.name, phone: order.phone, city: order.city, address: order.address, items: order.items, total: order.total, delivery: order.delivery })
    });
    if (!r.ok) throw new Error();
    cart = []; saveCart();
    show(`<div class="body"><h2>Shukriya! Order mil gaya.</h2><p>Dukaan aap se phone par rabta karegi.</p>${order.pay === 'online' ? '<p>Payment ka screenshot WhatsApp par bhej dein.</p>' : ''}${whatsapp}${order.pay === 'online' ? '' : '<p class="muted">WhatsApp par bhejna zaroori nahi.</p>'}</div>`);
  } catch {
    button.disabled = false;
    button.textContent = 'Dobara koshish karein';
    button.insertAdjacentHTML('afterend', `<p>Order nahi gaya. ${whatsapp}</p>`);
  }
}

fetch('catalog.json', { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(); return r.json(); })
  .then(c => {
    shop = c.shop || {};
    products = (c.products || []).filter(p => p && p.id && p.name && p.price > 0);
    cart = cart.filter(l => {
      const p = find(l.id);
      if (!p?.available || l.unit !== 'suit') return false;
      return p.colors?.length ? !!colour(p, l.color)?.available : !l.color;
    });
    saveCart();
    renderGrid();
    $('footer').innerHTML = `<b>${esc(shop.name)}</b><div>Guaranteed Colour</div>${[shop.address, shop.note, shop.whatsapp && 'WhatsApp: ' + shop.whatsapp].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('')}`;
    if (waNumber(shop.whatsapp)) { $('wa').href = `https://wa.me/${waNumber(shop.whatsapp)}`; $('wa').hidden = false; }
  })
  .catch(() => { $('grid').innerHTML = '<div class="empty">Dukaan load nahi hui. Internet check karke dobara kholein.</div>'; });
