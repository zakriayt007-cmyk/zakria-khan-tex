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
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  } finally { URL.revokeObjectURL(url); }
}

function online() {
  const s = data.shop || {};
  return `<h2>Online Shop</h2>
  <div class="card">Customer wali website: <a href="shop/" target="_blank">Dukaan kholein</a>
    <p class="muted">1) Dukaan ki tafseel aur kapron ki photo save karein. 2) <b>Shop file banayein</b>. 3) Woh file GitHub par upload karein.</p></div>
  <form class="card" data-form="shop">
    ${field('whatsapp', 'Order wala WhatsApp number', s.whatsapp, 'type="tel" placeholder="03XX XXXXXXX" required')}
    ${field('address', 'Dukaan ka pata', s.address)}
    ${field('note', 'Delivery / payment ki baat', s.note, 'placeholder="Misal: Delivery charges alag"')}
    <button class="full">Tafseel save karein</button>
  </form>
  <h2>Kapray online dikhayein</h2>
  ${data.items.map(i => `<form class="card" data-form="web" data-id="${i.id}">
    <div class="row"><b>${esc(itemLabel(i))}</b><span>${rs(i.price)}/m</span></div>
    <label class="check"><input type="checkbox" name="show" ${i.online ? 'checked' : ''}> Website par dikhayein</label>
    <img class="thumb" data-photo="${i.id}" alt="" hidden>
    <label>Photo<input type="file" name="photo" accept="image/*"></label>
    ${field('category', 'Category (Lawn, Cotton, Wash & Wear...)', i.category)}
    ${field('description', 'Tafseel', i.description)}
    <button class="full">Save</button></form>`).join('') || empty('Pehle New Product add karein.')}
  <div class="card"><button class="full" data-act="catalog">Shop file banayein (catalog.json)</button>
    <p class="muted">Phir yahan upload karein (file ka naam <b>catalog.json</b> hi ho), aur "Commit changes" dabayein:</p>
    <a href="https://github.com/zakriayt007-cmyk/zakria-khan-tex/upload/main/docs/shop" target="_blank" rel="noopener">GitHub upload page</a>
    <p class="muted">Price ya stock badalne par nayi file bana kar dobara upload karein.</p></div>`;
}

// Photo list screen par aane ke baad lagayein
function showPhotos() {
  view.querySelectorAll('[data-photo]').forEach(async img => {
    const src = await Photos.get(img.dataset.photo).catch(() => null);
    if (src) { img.src = src; img.hidden = false; }
  });
}

async function saveWeb(form) {
  const item = find('items', form.dataset.id), f = form.elements;
  try {
    if (f.photo.files[0]) await Photos.set(item.id, await shrink(f.photo.files[0]));
  } catch { return alert('Yeh photo save nahi hui. Doosri photo (JPG) try karein.'); }
  Object.assign(item, { online: f.show.checked, category: f.category.value.trim(), description: f.description.value.trim() });
  await commit();
  alert('Save ho gaya.');
}

// Sirf customer ko dikhane wali cheezein: khareed rate, customers, hisaab kabhi nahi
async function buildCatalog() {
  const products = [];
  for (const i of data.items.filter(i => i.online).reverse()) {
    products.push({
      id: i.id, name: i.name, color: [i.color, i.size].filter(Boolean).join(' · '), category: i.category || '',
      description: i.description || '', price: i.price, perThan: i.perThan || 0,
      available: Logic.stock(data, i.id) > 0, photo: await Photos.get(i.id).catch(() => '') || ''
    });
  }
  const s = data.shop || {};
  return { shop: { name: 'Zakria Khan Tex', whatsapp: s.whatsapp || '', address: s.address || '', note: s.note || '' }, products };
}

async function downloadCatalog() {
  if (!data.shop?.whatsapp) return alert('Pehle WhatsApp number save karein.');
  const catalog = await buildCatalog();
  if (!catalog.products.length) return alert('Kisi kapre par "Website par dikhayein" lagayein aur Save karein.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(catalog)], { type: 'application/json' }));
  a.download = 'catalog.json';
  a.click();
}
