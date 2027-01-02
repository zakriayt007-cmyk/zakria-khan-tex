// Dukaan ko seedha online karna (GitHub) aur online orders (Supabase)
const REPO = 'zakriayt007-cmyk/zakria-khan-tex';
// Token aur login sirf is phone mein rehte hain; backup ya website mein nahi jate
const secret = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set: (k, v) => v ? localStorage.setItem(k, v) : localStorage.removeItem(k)
};

// ---------- Online karein ----------
async function github(path, body, method) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    method: method || (body ? 'POST' : 'GET'), cache: 'no-store',
    headers: { Authorization: 'Bearer ' + secret.get('khantex.github'), Accept: 'application/vnd.github+json' },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) throw Object.assign(new Error('GitHub ' + r.status), { status: r.status });
  return r.json();
}

let publishing = false;
async function publishShop() {
  if (publishing) return;
  if (!secret.get('khantex.github')) return alert('Pehle GitHub token save karein (neeche tareeqa likha hai).');
  if (!data.shop?.whatsapp) return alert('Pehle WhatsApp number save karein.');
  publishing = true;
  const say = text => { const el = document.getElementById('publishStatus'); if (el) el.textContent = text; };
  try {
    say('Tayyari ho rahi hai...');
    const catalog = await buildCatalog();
    if (!catalog.products.length) return alert('Kisi kapre par "Website par dikhayein" lagayein aur Save karein.');
    const head = (await github('git/ref/heads/main')).object.sha;
    const base = (await github('git/commits/' + head)).tree.sha;
    const there = await github('contents/docs/shop/p?ref=' + head).catch(e => { if (e.status === 404) return []; throw e; });
    const known = new Set(there.map(f => 'p/' + f.name));
    const tree = [];
    const all = catalog.products.flatMap(p => [p, ...p.colors]).filter(x => x.photo.startsWith('data:image/jpeg;base64,'));
    let n = 0;
    for (const x of all) { // har photo alag file, sirf nayi photo upload hoti hai
      say(`Photo ${++n} / ${all.length}...`);
      const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(x.photo));
      const name = 'p/' + [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16) + '.jpg';
      if (!known.has(name)) {
        const blob = await github('git/blobs', { content: x.photo.split(',')[1], encoding: 'base64' });
        tree.push({ path: 'docs/shop/' + name, mode: '100644', type: 'blob', sha: blob.sha });
        known.add(name);
      }
      x.photo = name;
    }
    tree.push({ path: 'docs/shop/catalog.json', mode: '100644', type: 'blob', content: JSON.stringify(catalog) });
    say('Online ho raha hai...');
    const made = await github('git/trees', { base_tree: base, tree });
    const commit = await github('git/commits', { message: 'Online shop update', tree: made.sha, parents: [head] });
    await github('git/refs/heads/main', { sha: commit.sha }, 'PATCH');
    say('Ho gaya. 2-3 minute mein dukaan par nazar aayega.');
    alert('Dukaan update ho gayi. 2-3 minute mein nazar aayegi.');
  } catch (e) {
    say('');
    alert(e.status === 401 || e.status === 403 || e.status === 404
      ? 'GitHub token ghalat hai, khatam ho gaya hai, ya us ko "Contents: Read and write" ijazat nahi.'
      : 'Online nahi ho saka. Internet check karke dobara dabayein. (' + e.message + ')');
  } finally { publishing = false; }
}

// ---------- Online orders ----------
// Sirf public key qabool: secret key website par gayi to koi bhi sara data parh sakta hai
function publicKey(key) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'; } catch { return false; }
}
const projectUrl = text => (String(text).trim().match(/^https:\/\/[a-z0-9-]+\.supabase\.co/) || [''])[0];
const ordersSql = email => `create table public.orders (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (char_length(phone) between 5 and 30),
  city text not null check (char_length(city) <= 60),
  address text not null check (char_length(address) <= 300),
  items jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 20000),
  total numeric not null check (total >= 0),
  delivery numeric not null default 0 check (delivery >= 0),
  status text not null default 'new'
);
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant insert (name, phone, city, address, items, total, delivery) on public.orders to anon;
grant select, delete on public.orders to authenticated;
grant update (status) on public.orders to authenticated;
create policy "customer order" on public.orders for insert to anon with check (status = 'new');
create policy "owner read" on public.orders for select to authenticated using (auth.jwt() ->> 'email' = '${email}');
create policy "owner update" on public.orders for update to authenticated using (auth.jwt() ->> 'email' = '${email}') with check (auth.jwt() ->> 'email' = '${email}');
create policy "owner delete" on public.orders for delete to authenticated using (auth.jwt() ->> 'email' = '${email}');`;

let orderList = null, orderError = '';
const session = () => { try { return JSON.parse(secret.get('khantex.orders')); } catch { return null; } };

async function signIn(body, grant) {
  const s = data.shop;
  const r = await fetch(`${s.ordersUrl}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: s.ordersKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error('login'), { status: r.status });
  const j = await r.json();
  secret.set('khantex.orders', JSON.stringify({ token: j.access_token, refresh: j.refresh_token }));
}

async function ordersApi(query, method = 'GET', body, again = true) {
  const s = data.shop;
  const r = await fetch(`${s.ordersUrl}/rest/v1/orders${query}`, { method, cache: 'no-store', keepalive: method !== 'GET', // WhatsApp khulne par bhi save ho
    headers: { apikey: s.ordersKey, Authorization: 'Bearer ' + session().token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && again) { // login purana ho gaya, khud naya karein
    try { await signIn({ refresh_token: session().refresh }, 'refresh_token'); }
    catch (e) { if (e.status < 500) secret.set('khantex.orders', ''); throw e; }
    return ordersApi(query, method, body, false);
  }
  if (!r.ok) throw new Error('Orders ' + r.status);
  return method === 'GET' ? r.json() : null;
}

// Online order se dukaan ka bill (stock kam hota hai, Day Book mein aata hai)
const orderKey = o => `${o.id}@${o.created_at}`;
const orderBill = o => Logic.bills(data).find(b => b.lines.some(l => l.orderKey === orderKey(o)));

// '' = bill ban gaya ya pehle se hai; warna ghalti
function makeBill(o, isPaid) {
  if (orderBill(o)) return '';
  const lines = [];
  const used = {};
  for (const i of Array.isArray(o.items) ? o.items : []) {
    const item = find('items', i.id), meters = Number(i.meters), price = Number(i.price);
    if (!item) return `"${i.name}" stock list mein nahi mila.`;
    if (!(meters > 0 && meters < 100000 && price > 0)) return 'Order ki miqdar ya rate ghalat hai.';
    used[item.id] = (used[item.id] || 0) + meters;
    if (Logic.round(used[item.id]) > Logic.stock(data, item.id)) return `${item.name} ka stock kam hai (${Logic.stock(data, item.id)} m bacha hai).`;
    lines.push({ itemId: item.id, qty: meters, price, cost: item.cost, than: 0, std: 0, perThan: 0, pieces: '', loose: meters,
      note: [i.colour, `${Number(i.suits)} suit`].filter(Boolean).join(' · ') });
  }
  if (!lines.length) return 'Order khali hai.';
  let customer = data.customers.find(c => c.phone && intlPhone(c.phone) === intlPhone(o.phone));
  if (!customer) {
    customer = { id: uid(), name: String(o.name), phone: String(o.phone), city: String(o.city || '') };
    data.customers.push(customer);
  }
  const billId = uid(), no = (data.lastBill || 0) + 1, date = today();
  lines[0].fee = Math.max(0, Number(o.delivery) || 0);
  for (const l of lines) Object.assign(l, { id: uid(), type: 'out', partyId: customer.id, date, billId, billNo: no, orderKey: orderKey(o), disc: 0, paid: isPaid ? Logic.net(l) : 0 });
  data.moves.push(...lines);
  data.lastBill = no;
  return '';
}

async function loadOrders() {
  try { orderList = await ordersApi('?select=*&order=created_at.desc&limit=200'); orderError = ''; }
  catch { orderError = 'Orders load nahi huay. Internet aur setup check karein.'; orderList = orderList || []; }
  if (page === 'orders') render();
}

// Customer ke liye "order mukammal" ka message
const intlPhone = text => {
  let p = String(text).replace(/\D/g, '');
  if (p.startsWith('00')) p = p.slice(2); else if (p.startsWith('0')) p = '92' + p.slice(1);
  return p;
};
const doneText = o => `Assalam o alaikum ${o.name}, aap ka order #${o.id} (${rs(Number(o.total) || 0)}) mukammal ho gaya hai. Shukriya! - Zakria Khan Tex`;
const waLink = (o, text) => `https://wa.me/${intlPhone(o.phone)}${text ? '?text=' + encodeURIComponent(text) : ''}`;
const smsLink = o => `sms:+${intlPhone(o.phone)}?&body=${encodeURIComponent(doneText(o))}`;

const paymentLine = o => {
  const first = o.items?.[0];
  if (first?.pay === 'online') return `<div class="card low">Online payment · TID: <b>${esc(first.trx)}</b><br><small>Maal bhejne se pehle apne account mein raqam check karein.</small></div>`;
  return first?.pay === 'cod' ? row('Payment', 'Cash on delivery') : '';
};

function orders() {
  const s = data.shop || {};
  if (!s.ordersUrl) return `<h2>Online Orders</h2>
    <div class="card">Customer ke order yahan dekhne ke liye ek dafa setup karna hoga (free Supabase account).
    <ol><li><a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> par "Continue with GitHub" se account banayein, phir <b>New project</b>.</li>
    <li>Neeche apna email likhein aur <b>SQL copy</b> dabayein.</li>
    <li>Supabase mein <b>SQL Editor</b> kholein, paste karein, <b>Run</b>.</li>
    <li><b>Authentication → Users → Add user</b>: wahi email aur ek password.</li>
    <li>Project ka <b>URL</b> aur <b>Publishable key</b> (Settings → API Keys) neeche daalein.</li></ol></div>
    <form class="card" data-form="sql">${field('email', 'Aap ka email', '', 'type="email" required')}<button class="full">SQL copy</button>
      <textarea id="sql" rows="6" readonly hidden></textarea></form>
    <form class="card" data-form="ordersetup">
      ${field('url', 'Project URL (https://....supabase.co)', '', 'type="url" required')}
      ${field('key', 'Publishable key (sb_publishable_...). Secret key NAHI', '', 'required autocomplete="off"')}
      <button class="full">Save</button></form>`;
  if (!session()) return `<h2>Online Orders</h2>
    <form class="card" data-form="login">${field('email', 'Email', '', 'type="email" required')}${field('password', 'Password', '', 'type="password" required')}
    <button class="full">Login</button></form><button class="ghost" data-act="ordersreset">Setup dobara karein</button>`;
  if (orderList === null) { loadOrders(); return '<h2>Online Orders</h2>' + empty('Load ho rahe hain...'); }
  return `<h2>Online Orders (${orderList.filter(o => o.status === 'new').length} naye)</h2>
    <button data-act="ordersload">Refresh</button> <button class="ghost" data-act="orderslogout">Logout</button>
    ${orderError ? `<div class="card low">${esc(orderError)}</div>` : ''}
    ${orderList.map(o => {
      return `<div class="card ${o.status === 'new' ? 'total' : ''}">
      <div class="row"><b>#${esc(o.id)} ${esc(o.name)}</b><span class="muted">${esc(new Date(o.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }))}</span></div>
      <div class="muted">${[o.phone, o.city, o.address].map(esc).join(' · ')}</div>
      ${(Array.isArray(o.items) ? o.items : []).map(i => `<div class="row entry"><span>${esc(i.name)}<br><small class="muted">${esc(i.qty)}</small></span><span>${rs(Number(i.amount) || 0)}</span></div>`).join('')}
      ${Number(o.delivery) ? row('Delivery', rs(Number(o.delivery))) : ''}${row('Total', rs(Number(o.total) || 0))}
      ${paymentLine(o)}
      ${o.status === 'new'
        ? `<a href="${esc(waLink(o))}" target="_blank" rel="noopener">WhatsApp</a>
      <br><button data-act="orderpaid" data-id="${esc(o.id)}">Mukammal · paisay mil gaye</button>
      <button class="ghost" data-act="orderudhaar" data-id="${esc(o.id)}">Mukammal · udhaar</button>`
        : `${orderBill(o) ? `<button class="ghost" data-act="showbill" data-id="${esc(orderBill(o).id)}">Bill dekhein</button><br>` : ''}<span class="muted">✔ Mukammal. Message:</span>
      <a href="${esc(waLink(o, doneText(o)))}" target="_blank" rel="noopener">WhatsApp</a> · <a href="${esc(smsLink(o))}">SMS</a>`}
      <button class="ghost" data-act="orderdel" data-id="${esc(o.id)}">X</button></div>`;
    }).join('') || empty('Abhi koi order nahi')}
    <p class="muted">Order par kaam karne se pehle rate check kar lein.</p>`;
}

async function orderAction(act, id) {
  if (act === 'ordersload') { orderList = null; return render(); }
  if (act === 'orderslogout') { secret.set('khantex.orders', ''); orderList = null; return render(); }
  if (act === 'ordersreset') { data.shop = { ...data.shop, ordersUrl: '', ordersKey: '' }; return commit(); }
  if (act === 'orderdel' && !confirm('Order delete karein?')) return;
  const order = (orderList || []).find(o => String(o.id) === id);
  const done = act === 'orderpaid' || act === 'orderudhaar';
  if (done) {
    if (!order) return;
    // purane order (suit se pehle) mein kapre ki pehchan nahi hoti
    if (order.items?.every(i => i.id)) {
      const problem = makeBill(order, act === 'orderpaid');
      if (problem) return alert(problem);
      commit();
    } else alert('Yeh purana order hai, is ka bill "New Bill" se khud banayein.');
    // tap ke foran baad kholna zaroori hai, warna iPhone rok deta hai
    window.open(waLink(order, doneText(order)), '_blank');
  }
  try { await ordersApi('?id=eq.' + Number(id), act === 'orderdel' ? 'DELETE' : 'PATCH', act === 'orderdel' ? undefined : { status: 'done' }); }
  catch { alert('Nahi ho saka. Internet check karein.'); }
  loadOrders();
}

// In forms ko app.js yahan bhejta hai
async function onlineForm(kind, v, form) {
  if (kind === 'token') {
    secret.set('khantex.github', v.token);
    alert(v.token ? 'Token save ho gaya. Ab "Online karein" dabayein.' : 'Token hata diya.');
    return render();
  }
  if (kind === 'sql') {
    if (!/^[^\s'"\\@]+@[^\s'"\\@]+\.[^\s'"\\@]+$/.test(v.email)) return alert('Email sahi likhein.');
    const box = form.querySelector('#sql');
    box.value = ordersSql(v.email.toLowerCase());
    box.hidden = false;
    try { await navigator.clipboard.writeText(box.value); alert('SQL copy ho gaya. Supabase ke SQL Editor mein paste karein.'); }
    catch { box.select(); alert('Neeche wala text select karke copy karein.'); }
  }
  if (kind === 'ordersetup') {
    const url = projectUrl(v.url);
    if (!url) return alert('URL https://....supabase.co jaisa hona chahiye.');
    if (!publicKey(v.key)) return alert('Yeh public key nahi. "Publishable key" daalein. Secret key kabhi yahan na daalein.');
    data.shop = { ...data.shop, ordersUrl: url, ordersKey: v.key };
    await commit();
    alert('Save ho gaya. Ab login karein, aur Online Shop se "Online karein" dabayein.');
  }
  if (kind === 'login') {
    try { await signIn({ email: v.email, password: v.password }, 'password'); orderList = null; render(); }
    catch { alert('Login nahi hua. Email, password aur key check karein.'); }
  }
}
