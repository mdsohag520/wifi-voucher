const app = document.getElementById('app'), dlg = document.getElementById('dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dur = m => m % 1440 === 0 ? m/1440+' দিন' : m % 60 === 0 ? m/60+' ঘণ্টা' : m+' মিনিট';
const spd = k => k ? Math.round(k/1024*10)/10+' Mbps' : 'আনলিমিটেড স্পিড';
const ROLE = {superadmin:'সুপার অ্যাডমিন', admin:'রাউটার অ্যাডমিন', customer:'কাস্টমার'};
const HERE = location.origin + location.pathname;
const PORTAL = document.body.dataset.portal;
let db, me, tab = 'home', routerId, data = {};

async function q(p) { const {data: d, error} = await p; if (error) throw error; return d; }
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 4000); }
function bn(m) {
  const map = [[/invalid login/i,'ইমেইল বা পাসওয়ার্ড ভুল'],[/not confirmed/i,'আগে ইমেইলের লিংকে ক্লিক করে অ্যাকাউন্ট নিশ্চিত করুন'],[/already registered/i,'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে'],[/rate limit|security purposes/i,'অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার করুন'],[/at least 6/i,'পাসওয়ার্ড কমপক্ষে ৬ অক্ষর দিন'],[/expired|invalid.*link/i,'লিংকটি পুরোনো বা আগে ব্যবহার হয়েছে। লগইন করে দেখুন']];
  return (map.find(x => x[0].test(m)) || [0, m])[1];
}
async function act(fn) { try { await fn(); } catch (e) { toast(bn(e.message)); } }
// নিজস্ব পপআপ: ফর্ম জমা দিলে মানগুলো ফেরত দেয়, বাতিল করলে null
function popup(title, body, fields = [], ok = 'ঠিক আছে') {
  return new Promise(done => {
    dlg.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><p>${esc(body)}</p>${fields.map(f => `<input name="${f[0]}" placeholder="${esc(f[1])}" type="${f[2]||'text'}" value="${esc(f[3]??'')}" required>`).join('')}
      <button class="btn" value="ok">${esc(ok)}</button><button class="btn soft" value="no" formnovalidate>বাতিল</button></form>`;
    dlg.returnValue = '';
    dlg.onclose = () => done(dlg.returnValue === 'ok' ? Object.fromEntries(new FormData(dlg.querySelector('form'))) : null);
    dlg.showModal();
  });
}
const header = (sub, right) => `<div class="top"><img class="logo" src="icon-192.png" alt=""><b>WiFi ভাউচার<small>${esc(sub)}</small></b>${right||''}</div>`;
const tile = (c, icon, big, label, extra='') => `<div class="tile ${c}" ${extra}><i>${icon}</i>${big!==''?`<strong>${big}</strong>`:''}<b>${label}</b></div>`;

function landing() {
  const icons = [['📶',6,8],['🎟️',82,10],['🔐',4,70],['⚡',86,66],['📱',44,4],['💳',62,80],['🛰️',26,82]];
  app.innerHTML = header('হটস্পট ম্যানেজমেন্ট') + `<div class="hero">${icons.map((x,i) => `<span class="fl" style="left:${x[1]}%;top:${x[2]}%;animation-delay:-${i*.6}s">${x[0]}</span>`).join('')}
    <h1>সহজে WiFi ভাউচার</h1><p>একাধিক রাউটার, এক জায়গা থেকে পরিচালনা</p></div>
    <h2>আপনার পোর্টাল বাছুন</h2><div class="grid">
    <a class="tile c2 wide" href="customer.html"><i>👤</i><b>কাস্টমার পোর্টাল</b>প্যাকেজ কেনা ও ভাউচার কোড</a>
    <a class="tile c1" href="admin.html"><i>📡</i><b>রাউটার অ্যাডমিন</b>নিজের রাউটার পরিচালনা</a>
    <a class="tile c4" href="superadmin.html"><i>👑</i><b>সুপার অ্যাডমিন</b>সব রাউটার ও ইউজার</a></div>`;
}
const PORTAL_LOOK = {customer:['c2','👤'], admin:['c1','📡'], superadmin:['c4','👑']};
function authView() {
  const signup = location.hash === '#signup' && PORTAL !== 'superadmin', [color, icon] = PORTAL_LOOK[PORTAL];
  app.innerHTML = header(ROLE[PORTAL] + ' পোর্টাল', '<a class="btn soft" href="./">হোম</a>') +
    `<div class="tile ${color}" style="margin:14px 0;text-align:center"><i style="margin:auto">${icon}</i><b>${ROLE[PORTAL]} ${signup ? 'সাইনআপ' : 'লগইন'}</b></div>
    <form class="card" id="f">${signup && PORTAL==='admin' ? '<p>সাইনআপের পর সুপার অ্যাডমিন আপনাকে রাউটার দিলে প্যানেল চালু হবে।</p>' : ''}
    ${signup ? '<input name="name" placeholder="আপনার নাম" required>' : ''}<input name="email" type="email" placeholder="ইমেইল" required>
    <input name="pass" type="password" placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" minlength="6" required>
    <button class="btn full">${signup ? 'অ্যাকাউন্ট খুলুন' : 'লগইন'}</button>
    ${PORTAL === 'superadmin' ? '' : `<a class="link" href="#${signup?'login':'signup'}">${signup?'অ্যাকাউন্ট আছে? লগইন করুন':'নতুন? সাইনআপ করুন'}</a>`}</form>`;
  document.getElementById('f').onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); act(async () => {
    if (signup) {
      const d = await q(db.auth.signUp({email: v.email, password: v.pass, options: {data: {name: v.name}, emailRedirectTo: HERE}}));
      if (d.user && d.user.identities && !d.user.identities.length) throw new Error('already registered');
      if (!d.session) { await popup('ইমেইল দেখুন', v.email + ' ঠিকানায় একটি লিংক গেছে। লিংকে ক্লিক করুন (Spam ফোল্ডারও দেখুন)।'); location.hash = 'login'; return; }
    } else await q(db.auth.signInWithPassword({email: v.email, password: v.pass}));
    await start();
  }); };
}
function denied() {
  const own = me.role + '.html';
  app.innerHTML = header(ROLE[PORTAL] + ' পোর্টাল') + `<div class="card"><h3>এই পোর্টালে অনুমতি নেই</h3><p>আপনার ভূমিকা: <b>${ROLE[me.role]}</b></p>
    ${PORTAL === 'admin' && me.role === 'customer' ? '<p>সুপার অ্যাডমিন আপনাকে রাউটার দিলে এই পোর্টাল খুলবে।</p>' : ''}
    <a class="btn" href="${own}">আমার পোর্টালে যান</a><button class="btn soft" data-a="out">লগআউট</button></div>`;
}

async function start() {
  if (!PORTAL) return landing();
  const {data: {session}} = await db.auth.getSession();
  if (!session) return authView();
  me = await q(db.from('profiles').select().eq('id', session.user.id).single());
  if (me.role !== PORTAL) return denied();
  await render();
}

async function load() {
  const routers = await q(db.from('routers').select().order('name'));
  const list = me.role === 'admin' ? routers.filter(r => r.admin_id === me.id) : routers;
  if (!list.some(r => r.id === routerId)) routerId = list[0]?.id;
  const packs = await q(db.from('packages').select().order('price'));
  let vq = db.from('vouchers').select('*, profiles(name,email)').order('created_at', {ascending: false}).limit(500);
  if (me.role === 'customer') vq = vq.eq('customer_id', me.id);
  const vouchers = await q(vq);
  const users = me.role === 'superadmin' ? await q(db.from('profiles').select().order('name')) : [];
  data = {list, packs, vouchers, users};
}

const TABS = {
  superadmin: [['home','🏠','হোম'],['routers','📡','রাউটার'],['users','👥','ইউজার'],['packs','📦','প্যাকেজ'],['orders','🎟️','অর্ডার']],
  admin: [['home','🏠','হোম'],['packs','📦','প্যাকেজ'],['orders','🎟️','অর্ডার'],['token','🔑','রাউটার']],
  customer: [['home','🏠','হোম'],['packs','📦','প্যাকেজ'],['orders','🎟️','ভাউচার']]
};
const picker = () => data.list.length ? `<div class="card"><h3>রাউটার বাছুন</h3><select id="router">${data.list.map(r => `<option value="${r.id}" ${r.id===routerId?'selected':''}>${esc(r.name)}</option>`).join('')}</select></div>` : '<div class="card">এখনো কোনো রাউটার নেই।</div>';
const state = v => v.status==='pending' ? 'অনুমোদনের অপেক্ষায়' : v.status==='rejected' ? 'বাতিল' : v.used_at ? 'ব্যবহৃত' : v.synced ? 'চালু করা যাবে' : 'রাউটারে যাচ্ছে';

const PAGES = {
  home() {
    const {list, vouchers, users} = data, pending = vouchers.filter(v => v.status==='pending').length, ok = vouchers.filter(v => v.status==='approved');
    let t;
    if (me.role === 'superadmin') t = tile('c2','📡',list.length,'রাউটার') + tile('c1','👥',users.length,'ইউজার') + tile('c3','⏳',pending,'অপেক্ষমাণ অর্ডার') + tile('c4','🎟️',ok.length,'ভাউচার');
    else if (me.role === 'admin') t = tile('c2','📡',list.length,'আমার রাউটার') + tile('c3','⏳',pending,'অপেক্ষমাণ অর্ডার') + tile('c1','🎟️',ok.length,'ভাউচার') + tile('c4','💰','৳'+ok.filter(v => v.customer_id).reduce((s,v) => s+Number(v.price),0),'অর্ডার থেকে আয়');
    else t = tile('c1','🎟️',ok.filter(v => !v.used_at).length,'অব্যবহৃত কোড') + tile('c3','⏳',pending,'অপেক্ষমাণ অর্ডার');
    return `<div class="hero"><span class="fl" style="left:6%;top:14%">📶</span><span class="fl" style="right:7%;top:55%">🎟️</span><h1>স্বাগতম</h1><p>${esc(me.name || me.email)}</p><span class="tag">${ROLE[me.role]}</span></div><div class="grid">${t}</div>`;
  },
  routers() {
    return `<div class="card"><button class="btn full" data-a="addRouter">+ নতুন রাউটার</button></div>` + data.list.map(r => { const a = data.users.find(u => u.id === r.admin_id);
      return `<div class="card"><h3>📡 ${esc(r.name)}</h3>অ্যাডমিন: ${a ? esc(a.name || a.email) : 'দেওয়া হয়নি'}<br><button class="btn" data-a="setAdmin" data-id="${r.id}">অ্যাডমিন দিন</button><button class="btn soft" data-a="showToken" data-id="${r.id}">টোকেন</button><button class="btn red" data-a="delRouter" data-id="${r.id}">মুছুন</button></div>`; }).join('');
  },
  users() { return data.users.map(u => `<div class="card"><b>${esc(u.name || 'নাম নেই')}</b><br>${esc(u.email)}<br><span class="tag">${ROLE[u.role]}</span></div>`).join(''); },
  packs() {
    const staff = me.role !== 'customer', packs = data.packs.filter(k => k.router_id === routerId);
    return picker() + (staff && routerId ? '<div class="card"><button class="btn full" data-a="addPack">+ নতুন প্যাকেজ</button></div>' : '') +
      `<div class="grid">${packs.map((k,i) => `<div class="tile c${i%4+1}"><i>📦</i><b>${esc(k.name)}</b><strong>৳${esc(k.price)}</strong>${dur(k.minutes)}<br>${spd(k.speed_kbps)}<br>
      ${staff ? `<button class="btn" data-a="make" data-id="${k.id}">ভাউচার বানান</button><button class="btn red" data-a="delPack" data-id="${k.id}">মুছুন</button>` : `<button class="btn" data-a="order" data-id="${k.id}">অর্ডার করুন</button>`}</div>`).join('')}</div>`;
  },
  orders() {
    const staff = me.role !== 'customer';
    const list = data.vouchers.filter(v => !staff || v.router_id === routerId);
    return (staff ? picker() : '') + (list.map(v => `<div class="card">${v.code ? `<span class="code">${esc(v.code)}</span><br>` : ''}<b>${esc(v.package_name)}</b> — ৳${esc(v.price)}<br>
      ${staff && v.profiles ? esc(v.profiles.name) + ' (' + esc(v.profiles.email) + ')<br>' : ''}<span class="tag">${state(v)}</span>
      ${staff && v.status==='pending' ? `<br><button class="btn" data-a="ok" data-id="${v.id}">টাকা পেয়েছি, অনুমোদন</button><button class="btn red" data-a="no" data-id="${v.id}">বাতিল</button>` : ''}</div>`).join('') || '<div class="card">এখনো কিছু নেই।</div>');
  },
  token() { return picker() + (routerId ? `<div class="card"><h3>🔑 রাউটার টোকেন</h3><p>রাউটারকে অ্যাপের সাথে যুক্ত করতে লাগে। গোপন রাখুন।</p><button class="btn" data-a="showToken" data-id="${routerId}">টোকেন দেখুন</button></div>` : ''); }
};

function draw() {
  app.innerHTML = header(ROLE[me.role], '<button class="btn soft" data-a="refresh" aria-label="রিফ্রেশ">↻</button><button class="btn soft" data-a="out">লগআউট</button>') +
    PAGES[tab]() + `<nav>${TABS[me.role].map(t => `<button class="${t[0]===tab?'on':''}" data-a="tab" data-id="${t[0]}"><span>${t[1]}</span>${t[2]}</button>`).join('')}</nav>`;
  const s = document.getElementById('router'); if (s) s.onchange = () => { routerId = s.value; draw(); };
}
async function render() { if (!TABS[me.role].some(t => t[0]===tab)) tab = 'home'; await load(); draw(); }
const save = async p => { await q(p); await render(); toast('সম্পন্ন হয়েছে'); };
const sure = t => popup('নিশ্চিত?', t, [], 'হ্যাঁ, মুছুন');

const actions = {
  out: async () => { await q(db.auth.signOut()); tab = 'home'; me = null; authView(); },
  refresh: () => render(),
  tab: id => { tab = id; draw(); scrollTo(0,0); },
  addRouter: async () => { const v = await popup('নতুন রাউটার', '', [['name','রাউটারের নাম']], 'যোগ করুন'); if (v) await save(db.from('routers').insert({name: v.name})); },
  setAdmin: async id => { const v = await popup('রাউটার অ্যাডমিন', 'যিনি সাইনআপ করেছেন তার ইমেইল দিন', [['email','ইমেইল','email']], 'দিন'); if (v) await save(db.rpc('set_router_admin', {p_router: id, p_email: v.email})); },
  delRouter: async id => { if (await sure('রাউটার ও এর সব প্যাকেজ, ভাউচার মুছে যাবে।')) await save(db.from('routers').delete().eq('id', id)); },
  showToken: async id => { const s = await q(db.from('router_secrets').select('token').eq('router_id', id).single()); await popup('রাউটার টোকেন', s.token); },
  addPack: async () => { const v = await popup('নতুন প্যাকেজ', 'স্পিড 0 দিলে আনলিমিটেড', [['name','প্যাকেজের নাম'],['hours','মেয়াদ (ঘণ্টা)','number'],['speed','স্পিড (Mbps)','number','0'],['price','দাম (টাকা)','number']], 'যোগ করুন');
    if (v) await save(db.from('packages').insert({router_id: routerId, name: v.name, minutes: Math.round(v.hours*60), speed_kbps: Math.round(v.speed*1024), price: +v.price})); },
  delPack: async id => { if (await sure('প্যাকেজটি মুছে যাবে।')) await save(db.from('packages').delete().eq('id', id)); },
  make: async id => { const v = await popup('ভাউচার বানান', 'একবারে ১ থেকে ১০০টি', [['qty','কয়টি','number','10']], 'বানান'); if (v) await save(db.rpc('make_vouchers', {p_package: id, p_qty: parseInt(v.qty)})); },
  order: async id => { if (await popup('অর্ডার নিশ্চিত করুন', 'টাকা পরিশোধ করলে অ্যাডমিন অনুমোদন দেবেন।', [], 'অর্ডার')) await save(db.rpc('order_voucher', {p_package: id})); },
  ok: id => save(db.rpc('decide_order', {p_id: id, p_ok: true})),
  no: id => save(db.rpc('decide_order', {p_id: id, p_ok: false}))
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(async () => actions[b.dataset.a](b.dataset.id)); });

const linkError = new URLSearchParams(location.hash.slice(1)).get('error_description');
db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: {storageKey: 'wifi-' + (PORTAL || 'home')}});
addEventListener('hashchange', () => { if (PORTAL && !me && /^#(login|signup)?$/.test(location.hash || '#')) authView(); });
start().then(() => { if (linkError) toast(bn(linkError)); }).catch(e => app.textContent = bn(e.message));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
