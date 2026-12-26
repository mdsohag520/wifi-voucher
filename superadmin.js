let find = '';
const money = list => '৳' + list.filter(v => v.status==='approved' && v.customer_id).reduce((s,v) => s + Number(v.price), 0);

PAGES.home = () => {
  const {list, users, vouchers} = data;
  const pending = vouchers.filter(v => v.status==='pending').length;
  return `<div class="hero"><h1>স্বাগতম</h1><p>${esc(me.name || me.email)}</p></div><div class="grid">` +
    tile('c2','📡',list.length,'রাউটার') + tile('c1','👥',users.length,'ইউজার') +
    tile('c3','⏳',pending,'অপেক্ষমাণ') + tile('c4','💰',money(vouchers),'মোট আয়') + '</div>' +
    list.map(r => { const v = vouchers.filter(x => x.router_id===r.id);
      return `<div class="card"><h3>📡 ${esc(r.name)}</h3>আয়: ${money(v)} • অপেক্ষমাণ: ${v.filter(x => x.status==='pending').length} • ব্যবহৃত: ${v.filter(x => x.used_at).length}</div>`; }).join('');
};

PAGES.routers = () => `<div class="card"><button class="btn full" data-a="addRouter">+ নতুন রাউটার</button></div>` +
  data.list.map(r => { const a = data.users.find(u => u.id===r.admin_id);
    return `<div class="card"><h3>📡 ${esc(r.name)}</h3>অ্যাডমিন: ${a ? esc(a.name || a.email) : 'নেই'}<br>
    <button class="btn" data-a="setAdmin" data-id="${r.id}">অ্যাডমিন দিন</button>
    ${a ? `<button class="btn soft" data-a="noAdmin" data-id="${r.id}">অ্যাডমিন সরান</button>` : ''}
    <button class="btn soft" data-a="rename" data-id="${r.id}">নাম বদলান</button>
    <button class="btn soft" data-a="showToken" data-id="${r.id}">টোকেন</button>
    <button class="btn red" data-a="delRouter" data-id="${r.id}">মুছুন</button></div>`; }).join('');

const userCards = () => data.users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(find.toLowerCase()))
  .map(u => `<div class="card"><b>${esc(u.name || 'নাম নেই')}</b><br>${esc(u.email)}<br><span class="tag">${ROLE[u.role]}</span><br>
  ${data.list.filter(r => r.admin_id===u.id).map(r => '📡 ' + esc(r.name)).join(', ')}<br>
  <button class="btn" data-a="giveRouter" data-id="${u.id}">রাউটার দিন</button></div>`).join('') || '<div class="card">কাউকে পাওয়া যায়নি।</div>';
PAGES.users = () => `<input id="find" placeholder="নাম বা ইমেইল দিয়ে খুঁজুন" value="${esc(find)}"><div id="users">${userCards()}</div>`;
document.addEventListener('input', e => { if (e.target.id==='find') { find = e.target.value; document.getElementById('users').innerHTML = userCards(); } });

actions.noAdmin = async id => { if (await popup('অ্যাডমিন সরাবেন?', 'এই রাউটার আর তার প্যানেলে থাকবে না।', [], 'সরান')) await save(db.from('routers').update({admin_id: null}).eq('id', id)); };
actions.rename = async id => { const old = data.list.find(r => r.id===id);
  const v = await popup('নাম বদলান', '', [['name','রাউটারের নাম','text',old.name]], 'সেভ');
  if (v) await save(db.from('routers').update({name: v.name}).eq('id', id)); };
actions.giveRouter = async id => {
  if (!data.list.length) return toast('আগে একটি রাউটার যোগ করুন');
  const v = await popup('কোন রাউটার?', data.list.map((r,i) => `${i+1}. ${r.name}`).join('  |  '), [['n','রাউটারের নম্বর','number','1']], 'দিন');
  if (!v) return;
  const r = data.list[v.n-1];
  if (!r) return toast('ভুল নম্বর');
  await save(db.rpc('set_router_admin', {p_router: r.id, p_email: data.users.find(u => u.id===id).email}));
};
if (me && data.list) draw();
