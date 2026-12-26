const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dur = m => m % 1440 === 0 ? m/1440+' দিন' : m % 60 === 0 ? m/60+' ঘণ্টা' : m+' মিনিট';
const spd = k => k ? Math.round(k/1024*10)/10+' Mbps' : 'আনলিমিটেড স্পিড';
const val = id => document.getElementById(id).value.trim();
let db, me, routerId;

async function q(p) { const {data, error} = await p; if (error) throw error; return data; }
async function act(fn) { try { await fn(); await render(); } catch (e) { alert(e.message); } }

function authView() {
  app.innerHTML = `<div class="box"><h1>WiFi ভাউচার</h1>
  <input id="name" placeholder="নাম (শুধু সাইনআপে)"><input id="email" type="email" placeholder="ইমেইল"><input id="pass" type="password" placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)">
  <button id="in">লগইন</button><button class="alt" id="up">সাইনআপ</button></div>`;
  document.getElementById('in').onclick = () => act(() => q(db.auth.signInWithPassword({email: val('email'), password: val('pass')})));
  document.getElementById('up').onclick = () => act(async () => {
    const d = await q(db.auth.signUp({email: val('email'), password: val('pass'), options: {data: {name: val('name')}}}));
    if (!d.session) alert('ইমেইলে পাঠানো লিংকে ক্লিক করে তারপর লগইন করুন');
  });
}

async function render() {
  const {data: {session}} = await db.auth.getSession();
  if (!session) return authView();
  me = await q(db.from('profiles').select().eq('id', session.user.id).single());
  const routers = await q(db.from('routers').select().order('name'));
  const mine = me.role === 'superadmin' ? routers : routers.filter(r => r.admin_id === me.id);
  const staff = me.role !== 'customer';
  const list = staff ? mine : routers;
  if (!list.some(r => r.id === routerId)) routerId = list[0]?.id;

  let h = `<div class="box"><header><div><h2>${esc(me.name || me.email)}</h2><small>${{superadmin:'সুপার অ্যাডমিন',admin:'রাউটার অ্যাডমিন',customer:'কাস্টমার'}[me.role]}</small></div>
    <button class="alt" data-a="out">লগআউট</button></header>
    ${list.length ? `<select id="router">${list.map(r => `<option value="${r.id}" ${r.id===routerId?'selected':''}>${esc(r.name)}</option>`).join('')}</select>` : '<p>এখনো কোনো রাউটার নেই।</p>'}
    <button class="alt" data-a="refresh">রিফ্রেশ</button></div>`;

  if (me.role === 'superadmin') h += `<div class="box"><h2>রাউটার ব্যবস্থাপনা</h2><input id="rname" placeholder="নতুন রাউটারের নাম"><button data-a="addRouter">রাউটার যোগ</button>
    ${routerId ? `<input id="aemail" type="email" placeholder="রাউটার অ্যাডমিনের ইমেইল"><button data-a="setAdmin">অ্যাডমিন দিন</button><button class="alt" data-a="delRouter">এই রাউটার মুছুন</button>` : ''}</div>`;

  if (routerId) {
    const packs = await q(db.from('packages').select().eq('router_id', routerId).order('price'));
    let vq = db.from('vouchers').select('*, profiles(name,email)').eq('router_id', routerId).order('created_at', {ascending: false}).limit(100);
    if (!staff) vq = vq.eq('customer_id', me.id);
    const vouchers = await q(vq);

    h += `<div class="box"><h2>প্যাকেজ</h2>${packs.map(k => `<div class="row"><b>${esc(k.name)}</b> — ৳${esc(k.price)}<br><small>${dur(k.minutes)} • ${spd(k.speed_kbps)}</small><br>
      ${staff ? `<button data-a="make" data-id="${k.id}">ভাউচার বানান</button><button class="alt" data-a="delPack" data-id="${k.id}">মুছুন</button>`
              : `<button data-a="order" data-id="${k.id}">অর্ডার করুন</button>`}</div>`).join('') || '<p>কোনো প্যাকেজ নেই।</p>'}</div>`;

    if (staff) {
      const secret = await q(db.from('router_secrets').select('token').eq('router_id', routerId).maybeSingle());
      h += `<div class="box"><h2>নতুন প্যাকেজ</h2><input id="pname" placeholder="নাম"><input id="pmin" type="number" placeholder="মেয়াদ (মিনিট), ১ দিন = 1440">
        <input id="pspd" type="number" placeholder="স্পিড Mbps (0 = আনলিমিটেড)"><input id="pprice" type="number" placeholder="দাম (টাকা)"><button data-a="addPack">যোগ করুন</button></div>
        <div class="box"><h2>রাউটার টোকেন</h2><small>গোপন রাখুন। router-sync.sh-এ বসাবেন।</small><br><code>${esc(secret?.token)}</code></div>`;
    }

    h += `<div class="box"><h2>${staff ? 'অর্ডার ও ভাউচার' : 'আমার ভাউচার'}</h2>${vouchers.map(v => `<div class="row">
      ${v.code ? `<span class="code">${esc(v.code)}</span><br>` : ''}<b>${esc(v.package_name)}</b> — ৳${esc(v.price)}<br>
      <small>${staff && v.profiles ? esc(v.profiles.name || '') + ' ' + esc(v.profiles.email) + '<br>' : ''}${
        v.status==='pending' ? 'অনুমোদনের অপেক্ষায়' : v.status==='rejected' ? 'বাতিল' : v.used_at ? 'ব্যবহৃত' : v.synced ? 'চালু করা যাবে' : 'রাউটারে যাচ্ছে (১ মিনিট)'}</small>
      ${staff && v.status==='pending' ? `<br><button data-a="ok" data-id="${v.id}">টাকা পেয়েছি, অনুমোদন</button><button class="alt" data-a="no" data-id="${v.id}">বাতিল</button>` : ''}</div>`).join('') || '<p>কিছু নেই।</p>'}</div>`;
  }
  app.innerHTML = h;
  const sel = document.getElementById('router');
  if (sel) sel.onchange = () => act(async () => { routerId = sel.value; });
}

const actions = {
  out: () => q(db.auth.signOut()),
  refresh: () => {},
  addRouter: () => q(db.from('routers').insert({name: val('rname') || 'Router'})),
  setAdmin: () => q(db.rpc('set_router_admin', {p_router: routerId, p_email: val('aemail')})),
  delRouter: () => confirm('রাউটার ও এর সব ভাউচার মুছবেন?') && q(db.from('routers').delete().eq('id', routerId)),
  addPack: () => q(db.from('packages').insert({router_id: routerId, name: val('pname'), minutes: +val('pmin'), speed_kbps: Math.round((+val('pspd'))*1024), price: +val('pprice')})),
  delPack: id => confirm('প্যাকেজ মুছবেন?') && q(db.from('packages').delete().eq('id', id)),
  make: id => { const n = prompt('কয়টি ভাউচার?', '10'); return n && q(db.rpc('make_vouchers', {p_package: id, p_qty: parseInt(n) || 1})); },
  order: id => q(db.rpc('order_voucher', {p_package: id})),
  ok: id => q(db.rpc('decide_order', {p_id: id, p_ok: true})),
  no: id => q(db.rpc('decide_order', {p_id: id, p_ok: false}))
};
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(async () => actions[b.dataset.a](b.dataset.id)); });

if (SUPABASE_URL.includes('YOUR-PROJECT')) app.innerHTML = '<div class="box">আগে config.js ফাইলে Supabase URL ও key বসান।</div>';
else { db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY); render().catch(e => app.textContent = e.message); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
