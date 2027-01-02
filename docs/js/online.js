// "Online Shop" page: customer wali website ke liye photo, tafseel aur catalog file.
// Photos IndexedDB mein rehti hain taake hisaab wali storage bhar na jaye.
const Photos = (() => {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('khantex-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const run = async (mode, f) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction('photos', mode), r = f(tx.objectStore('photos'));
      tx.oncomplete = () => { db.close(); res(r.result); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    });
  };
  return { get: id => run('readonly', s => s.get(id)), set: (id, v) => run('readwrite', s => s.put(v, id)) };
})();

// Photo chhoti karein taake website tez khule
async function shrink(file, max = 900) {
  const url = typeof file === 'string' ? file : URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  } finally { if (typeof file !== 'string') URL.revokeObjectURL(url); }
}

// Ek kapre ki tafseel (photo, colour)
const webForm = i => `<form class="card" data-form="web" data-id="${i.id}">
    <div class="row"><b>${esc(itemLabel(i))}</b><span>${rs(i.price)}/m</span></div>
    <label class="check"><input type="checkbox" name="show" ${i.online ? 'checked' : ''}> Website par dikhayein</label>
    <img class="thumb" data-photo="${i.id}" alt="" hidden>
    <label>Main photo<input type="file" name="photo" accept="image/*"></label>
    <fieldset><legend>Colours (${(i.colors || []).length})</legend>
    ${(i.colors || []).map(c => `<div class="colour"><img class="thumb" data-photo="c:${c.id}" alt="" hidden>
      <div>${field('cname_' + c.id, 'Colour ka naam', c.name)}
      <label class="check"><input type="checkbox" name="cout_${c.id}" ${c.soldOut ? 'checked' : ''}> Khatam</label>
      <button type="button" class="ghost" data-act="delcolour" data-id="${i.id}" data-colour="${c.id}">Colour hatayein</button></div></div>`).join('')}
    <label>Naye colour ki photos (ek saath kai chun sakte hain)<input type="file" name="colours" accept="image/*" multiple></label>
    </fieldset>
    ${field('category', 'Category (Lawn, Cotton, Wash & Wear...)', i.category)}
    ${field('description', 'Tafseel', i.description)}
    <button class="full">Save</button></form>`;

let webItem = ''; // jo kapra ya setting khuli hui hai

const shopSettings = {
  'set:info': ['Dukaan ki tafseel', s => field('whatsapp', 'Order wala WhatsApp number', s.whatsapp, 'type="tel" placeholder="03XX XXXXXXX" required')
    + field('address', 'Dukaan ka pata', s.address)],
  'set:pay': ['Payment', s => `<p class="muted">Online payment ka account (website par sab ko nazar aayega). Naam ya number khali ho to sirf Cash on delivery.</p>`
    + field('payBank', 'Bank / Easypaisa / JazzCash', s.payBank, 'maxlength="60" placeholder="Easypaisa"')
    + field('payName', 'Account ka naam', s.payName, 'maxlength="80"')
    + field('payNumber', 'Account number', s.payNumber, 'maxlength="40" autocomplete="off"')],
  'set:delivery': ['Delivery', s => field('delivery', 'Delivery fee (Rs). Free ho to khali chhorein', s.delivery || '', 'type="number" inputmode="numeric" min="0" step="1"')
    + field('note', 'Delivery ki baat', s.note, 'placeholder="Misal: 3-4 din mein delivery"')]
};

// Customer ki tarah: sirf main photo, tap karne par tafseel
function online() {
  const s = data.shop || {};
  if (shopSettings[webItem]) {
    const [title, fields] = shopSettings[webItem];
    return `<button class="ghost" data-act="webclose">← Online Shop</button><h2>${title}</h2>
    <form class="card" data-form="shop">${fields(s)}<button class="full">Save</button></form>
    <p class="muted">Save ke baad Online Shop mein <b>Online karein</b> dabayein, tab website par badlega.</p>`;
  }
  const open = data.items.find(i => i.id === webItem);
  if (open) return `<button class="ghost" data-act="webclose">← Sab kapray</button>${webForm(open)}`;
  const tiles = data.items.map(i => `<button class="webtile" data-act="webopen" data-id="${i.id}">
    <span class="pic">${esc(i.name.slice(0, 2).toUpperCase())}<img data-photo="${i.id}" ${i.colors?.[0] ? `data-fallback="c:${i.colors[0].id}"` : ''} alt="" hidden></span>
    <b>${esc(itemLabel(i))}</b><span class="muted">${rs(i.price)}/m · ${i.online ? '✔ Website par' : 'Band'}</span></button>`).join('');
  return `<h2>Online Shop</h2>
  <div class="card">Customer wali website: <a href="shop/" target="_blank">Dukaan kholein</a>
    <p class="muted">Kapre par tap karke photo aur colour badlein, Save karein, phir <b>Online karein</b>.</p></div>
  <div class="settings">${Object.entries(shopSettings).map(([key, [title]]) => `<button class="tile" data-act="webopen" data-id="${key}">${title}</button>`).join('')}</div>
  <h2>Kapray</h2>
  ${tiles ? `<div class="grid">${tiles}</div>` : empty('Pehle New Product add karein.')}
  <div class="card"><button class="full" data-act="publish">Online karein</button><p id="publishStatus" class="muted"></p></div>
  <details class="card" ${secret.get('khantex.github') ? '' : 'open'}><summary>GitHub token</summary>
    <form data-form="token">${field('token', secret.get('khantex.github') ? 'GitHub token (save hai; badalna ho to naya daalein)' : 'GitHub token', '', 'type="password" autocomplete="off"')}
    <button class="ghost full">Token save karein</button></form>
    <details><summary>Token kaise banayein (ek dafa)</summary><ol>
      <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub token page</a> kholein.</li>
      <li>Repository access: <b>Only select repositories</b> → zakria-khan-tex.</li>
      <li>Permissions: <b>Contents → Read and write</b>.</li>
      <li><b>Generate token</b>, copy karke upar paste karein. Kisi ko na bhejein.</li></ol></details></details>
  <details class="card"><summary>Purana tareeqa (file khud upload)</summary>
    <button class="ghost full" data-act="catalog">Shop file banayein (catalog.json)</button>
    <p class="muted">Phir yahan upload karein (file ka naam <b>catalog.json</b> hi ho), aur "Commit changes" dabayein:</p>
    <a href="https://github.com/zakriayt007-cmyk/zakria-khan-tex/upload/main/docs/shop" target="_blank" rel="noopener">GitHub upload page</a>
    <p class="muted">Price ya stock badalne par nayi file bana kar dobara upload karein.</p></details>`;
}

// Photo list screen par aane ke baad lagayein
function showPhotos() {
  view.querySelectorAll('[data-photo]').forEach(async img => {
    const get = key => key ? Photos.get(key).catch(() => null) : null;
    const src = await get(img.dataset.photo) || await get(img.dataset.fallback);
    if (src) { img.src = src; img.hidden = false; }
  });
}

async function saveWeb(form) {
  const item = find('items', form.dataset.id), f = form.elements;
  const colours = (item.colors || []).map(c => ({ ...c, name: f['cname_' + c.id].value.trim() || c.name, soldOut: f['cout_' + c.id].checked }));
  let failed = 0;
  try {
    if (f.photo.files[0]) await Photos.set(item.id, await shrink(f.photo.files[0]));
  } catch { failed++; }
  for (const file of f.colours.files) {
    const id = uid();
    try {
      await Photos.set('c:' + id, await shrink(file, 700));
      colours.push({ id, name: 'Colour ' + (colours.length + 1), soldOut: false });
    } catch { failed++; }
  }
  Object.assign(item, { online: f.show.checked, category: f.category.value.trim(), description: f.description.value.trim(), colors: colours });
  await commit();
  alert(failed ? `${failed} photo save nahi hui. Doosri photo (JPG) try karein.` : 'Save ho gaya.');
}

async function deleteColour(itemId, colourId) {
  if (!confirm('Yeh colour hatayein?')) return;
  const item = find('items', itemId);
  item.colors = item.colors.filter(c => c.id !== colourId);
  await Photos.set('c:' + colourId, '').catch(() => {});
  commit();
}

// Sirf customer ko dikhane wali cheezein: khareed rate, customers, hisaab kabhi nahi
async function buildCatalog() {
  const small = async (key, max) => {
    const src = await Photos.get(key).catch(() => '');
    return src ? shrink(src, max).catch(() => src) : ''; // file chhoti rahe taake website tez khule
  };
  const products = [];
  for (const i of data.items.filter(i => i.online).reverse()) {
    const colors = [];
    for (const c of i.colors || []) colors.push({ id: c.id, name: c.name, available: !c.soldOut, photo: await small('c:' + c.id, 700) });
    products.push({
      id: i.id, name: i.name, color: [i.color, i.size].filter(Boolean).join(' · '), category: i.category || '',
      description: i.description || '', price: i.price, perThan: i.perThan || 0,
      available: Logic.stock(data, i.id) > 0, colors,
      photo: await small(i.id, 700) || colors.find(c => c.photo)?.photo || ''
    });
  }
  const s = data.shop || {};
  const orders = s.ordersUrl && publicKey(s.ordersKey) ? { url: s.ordersUrl, key: s.ordersKey } : null;
  return { shop: { orders, name: 'Zakria Khan Tex', whatsapp: s.whatsapp || '', address: s.address || '', note: s.note || '', delivery: Number(s.delivery) || 0, payBank: s.payBank || '', payName: s.payName || '', payNumber: s.payNumber || '' }, products };
}

async function downloadCatalog() {
  if (!data.shop?.whatsapp) return alert('Pehle WhatsApp number save karein.');
  const catalog = await buildCatalog();
  if (!catalog.products.length) return alert('Kisi kapre par "Website par dikhayein" lagayein aur Save karein.');
  const a = document.createElement('a');
  const blob = new Blob([JSON.stringify(catalog)], { type: 'application/json' });
  if (blob.size > 20e6 && !confirm('File bohat bari hai, GitHub par upload nahi hogi (25 MB hadd). Kuch photos kam karein. Phir bhi banayein?')) return;
  a.href = URL.createObjectURL(blob);
  a.download = 'catalog.json';
  a.click();
}
