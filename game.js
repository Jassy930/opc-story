// 表现层：像素办公室、经营菜单与存档。
// 注意：浏览器里三个脚本共享全局作用域，别在这里重复声明 sim.js 的顶层名字。
const $ = id => document.getElementById(id);
const TYPE_COLOR = { code: '#8acfff', content: '#ffaccb', service: '#93edbc' };
const SAVE_KEY = "opc-save";
let G = null, lastRun = null, savedGame = null;

const offices = [
  { name: '夕阳阁楼', goal: '10 万', art: 'office' },
  { name: '海湾工作室', goal: '50 万', art: 'studio', milestone: 'cash100k' },
  { name: '星夜总部', goal: '100 万', art: 'hq', milestone: 'cash500k' },
];

function officeLevel() {
  return offices.findLastIndex(o => !o.milestone || G.milestones?.some(m => m.id === o.milestone));
}

function renderOffice() {
  const level = officeLevel(), office = offices[level];
  $('room').dataset.art = office.art;
  $('location').textContent = office.name;
  $('destination').textContent = level === 2 ? '百万目标' : `${office.goal}解锁 · ${offices[level+1].name}`;

  function station(name, look, title, attrs) {
    const working = TYPE_COLOR[look] && G.projects.length;
    return `<button ${attrs} class="${look}${working ? ' working' : ''}" title="${title}" aria-label="${title}">
      <i class="sprite"></i><span>${name}</span></button>`;
  }
  const desks = G.agents.map((a,i) => station(a.name, SIM.D.roles[a.role].type, `管理 ${a.name} · ${voice(a)}`, `data-act="desk" data-id="${i}"`));
  if (desks.length < SIM.MAX_AGENTS) desks.push(station('＋ 招募', 'empty', '招募新员工', `data-act="desk" data-id="${desks.length}"`));
  desks.push(station('经营', 'boss', '安排今日行动', 'data-act="page" data-v="operate"'));
  const server = station('升级', 'server', '查看公司升级', 'data-act="page" data-v="tech"');
  const back = desks.length > 4 ? desks.splice(0, Math.floor(desks.length/2)) : [];
  $('desks').className = back.length ? 'full' : 'loft';
  $('desks').innerHTML = `<div class="back">${server}${back.join('')}</div><div class="front">${desks.join('')}</div>`;
}

function voice(a) {
  const [trait, idle, busy] = SIM.D.personalities[a.name];
  return `${trait} · 「${G.projects.length ? busy : idle}」`;
}

// ---------- 面板 ----------
function showPage(name) {
  for (const panel of $('pages').children) panel.hidden = panel.id !== name;
  for (const tab of document.querySelectorAll('nav button')) tab.setAttribute('aria-pressed',tab.dataset.v === name);
  $('pages').scrollTop = 0;
  if ($('side').getBoundingClientRect().top < 0) $('side').scrollIntoView();
}

// 旧存档保存了整句日报和日志。只更新显示，保留原始记录。
function storyText(text) {
  return text.replaceAll('¥', '✦').replace('日赚过万', '开工日记')
    .replace('月入 10 万', '交付百单').replace('公司月入', '公司月报')
    .replace('开出 ✦1 亿年薪挖你去当', '邀你担任').replace('1 元购车','一星币购车');
}

function renderPanel() {
  const dir = SIM.D.directions.find(d => d.id === G.dir);
  $('company').textContent = dir.name;
  $('date').textContent = `第 ${G.day} 天`;
  $('stats').innerHTML = [
    `星币余额<b class="${G.cash < 10000 ? 'bad' : 'gold'}">${money(G.cash)}</b>`,
    `声誉<b>${G.rep}</b>`,
    `精力<b class="${G.energy < SIM.TIRED ? 'bad' : 'good'}">${G.energy}</b>`,
    `今日算力费<b>${money(G.report?.token || 0)}</b>`,
  ].map(x => `<span>${x}</span>`).join('');
  $('finance').innerHTML = `<h3>第 ${Math.floor(G.day/30)+1} 月 · 公司账本</h3>
    <div>月订阅 ${money(G.mrr)}　 本月算力费 ${money(G.month.token)}</div>
    <div>百万目标已完成 ${(G.cash/SIM.GOAL*100).toFixed(1)}%</div>`;
  if (G.hist.length > 1) {
    const hi = Math.max(...G.hist), lo = Math.min(...G.hist);
    const points = G.hist.map((v,i) => `${i*300/(G.hist.length-1)},${hi === lo ? 30 : 55-(v-lo)*50/(hi-lo)}`);
    $('finance').innerHTML += `<svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="最近 ${G.hist.length} 天资金趋势">
      <polyline points="${points.join(' ')}" fill="none" stroke="#80edc7" stroke-width="2"/></svg>
      <div class="line dim"><span>最近 ${G.hist.length} 天</span><span>低 ${money(lo)} · 高 ${money(hi)}</span></div>`;
  }
  const hit = G.report?.lines.find(t => /^(✅|❌|📰|📅)/.test(t));
  const notice = $('notice');
  if (G.cash < 0) notice.textContent = `已透支，额度 ${money(SIM.CREDIT)}，注意每日利息！`;
  else if (!G.agents.length) notice.textContent = '团队还没有人，点空工位招募一名员工。';
  else if (hit) notice.textContent = storyText(hit);
  else if (lastRun) notice.textContent = `快进 ${lastRun.days} 天 · ${lastRun.reason}`;
  else if (G.report && G.projects.length) notice.textContent = storyText(G.report.work[0])+' · 查看日报';
  else if (G.projects.length) notice.textContent = '已接单！点「下一天」开工，或快进到下一件事。';
  else if (!G.offers.length) notice.textContent = '暂时没有订单，可以去「经营」跑客户。';
  else notice.textContent = G.agents.length < SIM.MAX_AGENTS ? '选一笔订单开工吧，空工位可以招人。' : '团队已满员，选一笔新订单开工吧。';
  const activeMode = SIM.MODES[G.mode];
  $('rate').textContent = `算力费 ×${activeMode.tok} · 产出 ×${activeMode.work} · 质量 ${activeMode.q > 0 ? '+' : ''}${activeMode.q*100}%`;
  renderOffice();

  $('mode').innerHTML = Object.entries(SIM.MODES).map(([k, m]) =>
    `<button data-act="mode" data-v="${k}" class="${G.mode === k ? 'on' : ''}" title="token ×${m.tok} / 产出 ×${m.work}">${m.name}</button>`).join(' ');
  $('actions').innerHTML = Object.entries(SIM.D.actions).map(([k, a]) =>
    `<button data-act="action" data-v="${k}" class="${G.action === k ? 'on' : ''}" title="${a.desc}" ${G.energy + a.energy < 0 ? 'disabled' : ''}>` +
    `${a.name} <small>${a.energy > 0 ? '+' : ''}${a.energy}</small></button>`).join(' ') +
    `<div class="dim">${SIM.D.actions[G.action].desc}（会一直保持，直到你换别的；精力不够时自动改为日常管理）</div>`;
  $('next').disabled = !!G.over || !!G.pending;
  $('fast').disabled = $('next').disabled || (!G.day && !G.auto.accept && !G.projects.length);
  $('autos').innerHTML = [['accept', '自动接单', '只接团队质量够、排期做得完的单'], ['rest', '低精力自动休息', '精力 < 30 时当天改为休息']]
    .map(([k, name, tip]) => `<label><input type="checkbox" data-auto="${k}" ${G.auto[k] ? 'checked' : ''}> ${name}<span class="dim">${tip}</span></label>`).join('');
  $('report').innerHTML = G.report
    ? (lastRun ? `<div class="good">⏩ 连续推进 ${lastRun.days} 天，停下原因：${lastRun.reason}</div>` : '') +
      `<b>第 ${G.report.day} 天</b>　<span class="good">收入 ${money(G.report.income)}</span>　<span class="bad">token ${money(G.report.token)}</span>` +
      [...G.report.work, ...G.report.lines].map(t => `<div>${storyText(t)}</div>`).join('')
    : '<span class="dim">新公司开张。接几个单子、配好模型，然后点「下一天」。</span>';

  const cost = SIM.hireCost(G);
  const role = $('hireRole')?.value || dir.role;
  $('agents').innerHTML = `<h3>我的团队 · ${G.agents.length}/${SIM.MAX_AGENTS}</h3>
    <div class="line">
      <select id="hireRole" aria-label="招募职业">${Object.entries(SIM.D.roles).map(([k, r]) =>
        `<option value="${k}" ${k === role ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
      <button class="primary" data-act="hire" ${G.cash < cost || G.agents.length >= SIM.MAX_AGENTS ? 'disabled' : ''}>招募 ${money(cost)}</button>
    </div>` + G.agents.map(a => {
      const p = G.projects.find(p => p.id === a.target) || G.projects.find(p => p.id === a.busy);
      return `<div class="agent" id="agent-${a.id}">
        <div class="line"><b><i class="sprite ${SIM.D.roles[a.role].type}"></i>${a.name} · ${SIM.D.roles[a.role].name} Lv${a.level}</b>
          <button data-act="fire" data-id="${a.id}" aria-label="下线 ${a.name}">下线</button></div>
        <div class="good">${voice(a)}</div>
        <div class="dim">${a.level < 5 ? `经验 ${a.xp}/${a.level * 10} · ` : ''}开工 ${money(SIM.dailyCost(G,a))}/天</div>
        <div>${p ? '正在跟进「'+p.name+'」' : G.projects.length ? '等待自动分配' : '空闲中，不消耗算力'}</div>
        <select data-agent="${a.id}" aria-label="${a.name} 的模型">${G.models.map(m =>
          `<option value="${m.id}" ${m.id === a.modelId ? 'selected' : ''}>模型 · ${m.name}</option>`).join('')}</select>
        <select data-target="${a.id}" aria-label="${a.name} 的任务"><option value="">任务 · 自动分配</option>${G.projects.map(p =>
          `<option value="${p.id}" ${p.id === a.target ? 'selected' : ''}>任务 · ${p.name}</option>`).join('')}</select>
      </div>`;
    }).join('');

  $('projects').innerHTML = G.projects.length ? `<h3>进行中 · ${G.projects.length}</h3>` + G.projects.map(p => {
    const q = p.done ? p.qsum / p.done : 0, left = p.deadline - G.day;
    return `<div class="job"><div class="line"><b><span class="tag" style="color:${TYPE_COLOR[p.type]}">${SIM.D.types[p.type].name}</span>${p.name}</b><strong class="gold">${money(p.reward)}</strong></div>
      <div class="bar"><i style="width:${Math.min(100,p.done/p.work*100)}%"></i></div>
      <div class="line dim"><span>进度 ${Math.floor(p.done)}/${p.work}</span>
        <span class="${q && q < p.minQ ? 'bad' : ''}">质量 ${p.done ? Math.round(q*100)+'%' : '待开工'} / ${Math.round(p.minQ*100)}%</span>
        <span class="${left < 4 ? 'bad' : ''}">剩 ${left} 天</span></div></div>`;
  }).join('') : '';

  const quality = SIM.teamQuality(G);
  const daily = G.agents.reduce((sum,a) => sum + SIM.dailyCost(G,a),0);
  $('offers').innerHTML = `<h3>订单板 · ${G.offers.length}</h3>` + (G.offers.length ? G.offers.map(o => {
    const days = G.agents.length ? Math.ceil(o.work / SIM.teamRate(G,o.type)) : 0;
    const estimate = G.agents.length ? `约 ${days} 天 · 算力费约 ${money(days*daily)}` : '先招募一名员工';
    return `<div class="job${o.sample ? ' sample' : ''}" style="--type:${TYPE_COLOR[o.type]}">
      <div class="line"><b><span class="tag" style="color:${o.sample ? 'var(--mint)' : TYPE_COLOR[o.type]}">${o.sample ? '试单' : SIM.D.types[o.type].name}</span>${o.name}</b>
        <strong class="gold">${money(o.reward)}</strong></div>
      <div class="line"><div class="grow">
        <div class="${!G.agents.length || days > o.days || days*daily > o.reward ? 'bad' : 'good'}">${estimate}</div>
        <div class="dim">工作量 ${o.work} · <span class="${G.agents.length && quality < o.minQ ? 'bad' : ''}">要求 ${Math.round(o.minQ*100)}%</span></div>
        <div class="dim">工期 ${o.days} 天 · ${o.expires-G.day} 天后撤单</div>
      </div><button class="${o.sample ? 'primary' : ''}" data-act="accept" data-id="${o.id}">接单</button></div>
    </div>`;
  }).join('') + '<div class="dim">按当前全队单独接单估算，未计排队、升级和突发事件。红色表示有亏损、延期或质量不足的风险。</div>' : '<p class="dim">暂时没有新订单，可以去「经营」跑客户。</p>');

  $('market').innerHTML = `<h3>模型市场</h3><table>
    <tr class="dim"><th>模型</th><th>厂商</th><th>星币/百万词元</th><th>产出</th><th>质量</th></tr>` +
    G.models.map(m => `<tr><td style="color:${m.color}">■ ${m.name}</td><td>${m.vendor}</td><td>${+SIM.priceOf(G, m).toFixed(1)}${m.discountUntil >= G.day ? ' <span class="good">套餐5折</span>' : ''}</td><td>${m.power}</td><td>${Math.round(m.quality * 100)}%</td></tr>`).join('') +
    `</table><div class="dim">换模型需付迁移费 ${money(SIM.SWITCH_FEE)}。老模型会下线，新模型会不定期发布。</div>`;

  $('upgrades').innerHTML = '<h3>公司升级</h3>' + SIM.D.upgrades.map(u => `<div class="row"><div class="grow">
      <b>${u.name}</b><br><span class="dim">${u.desc}</span></div>` +
    (G.upgrades.includes(u.id) ? '<span class="good">✔ 已拥有</span>'
      : `<button data-act="buy" data-id="${u.id}" ${G.cash < u.cost ? 'disabled' : ''}>${money(u.cost)}</button>`) + '</div>').join('');

  $('log').innerHTML = G.log.map(l => `<div><span class="dim">D${l.day}</span> ${storyText(l.text)}</div>`).join('');
}

// ---------- 弹窗 ----------
function modal(html) {
  $('modal').innerHTML = html;
  $('modal').showModal();
  $('modal').scrollTop = 0;
}
$('modal').addEventListener('cancel', e => e.preventDefault());
$('intro').onclick = () => $('tutorial').showModal();

function showStart() {
  G = null;
  $('app').hidden = true;
  $('start').hidden = false;
  if ($('saveWarning').hidden) {
    try { savedGame = JSON.parse(localStorage.getItem(SAVE_KEY)); }
    catch { $('saveWarning').hidden = false; }
  }
  $('startWarning').hidden = $('saveWarning').hidden;
  $('directions').innerHTML = '<p>带着 AI 员工，攒下 <b class="gold">100 万星币 ✦</b></p>' +
    (savedGame?.v === SIM.SAVE_V && !savedGame.over ?
      `<button class="primary" data-act="load">▶ 继续上局　 第 ${savedGame.day} 天 · ${money(savedGame.cash)}</button>` : '') +
    '<h3>选个方向，开始创业</h3>' + SIM.D.directions.map(d =>
      `<button class="direction" style="--accent:${TYPE_COLOR[d.id]}" data-act="start" data-id="${d.id}">
        <i class="sprite ${d.id}" aria-hidden="true"></i>
        <span><small>${money(d.cash)}</small><strong>${d.name}</strong><span class="dim">${d.desc}</span></span>
      </button>`).join('');
  window.scrollTo(0,0);
}

function enterGame(state) {
  G = state;
  lastRun = null;
  $('agents').replaceChildren();
  $('start').hidden = true;
  $('app').hidden = false;
  showPage('orders');
  renderPanel();
  window.scrollTo(0,0);
  showPopups();
  showPending();
  save();
}

// 创业纪念卡在本机生成，保存时无需联网。
function drawCard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  const c = canvas.getContext('2d'), sky = $('sky');
  const ink = '#231c41', gold = '#ffda83', light = '#fff6df', mint = '#8ef5d7';
  function box(x,y,w,h,color) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  function label(t,x,y,size,color = light,max = 960) {
    c.font = `bold ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
    c.fillStyle = color;
    c.textAlign = 'center';
    c.fillText(t,x,y,max);
  }
  box(0,0,1080,1440,ink);
  // 本地文件或隔离的 iframe 即使能显示封面，绘入画布后也可能无法导出。
  const sameOrigin = /^https?:/.test(self.origin) && new URL(sky.src).origin === self.origin;
  if (sky.naturalWidth && (sky.src.startsWith('data:') || sameOrigin)) {
    c.drawImage(sky,0,0,1080,608);
  } else {
    const sunset = c.createLinearGradient(0,0,0,528);
    sunset.addColorStop(0,'#724f9f');
    sunset.addColorStop(.65,'#fd8396');
    sunset.addColorStop(1,gold);
    box(0,0,1080,608,sunset);
    for (let y=-80;y<=80;y+=8) {
      const half = 8 * Math.round(Math.sqrt(6400-y*y)/8);
      box(540-half,346+y,2*half,8,'#fff2a4');
    }
    for (let i=0;i<23;i++) {
      const top = 432 - (i*7%11)*18 + (Math.abs(i-11)<3 ? 100 : 0);
      box(i*48,top,50,608-top,i%2 ? '#633c78' : '#493261');
      for (let j=top+8;j<570;j+=32) box(i*48+10,j,10,12,gold);
    }
  }
  const shade = c.createLinearGradient(0,460,0,608);
  shade.addColorStop(0,'#231c4100');
  shade.addColorStop(1,ink);
  box(0,460,1080,148,shade);
  c.shadowColor = '#572940';
  c.shadowOffsetY = 7;
  label('一人公司物语',540,185,90);
  c.shadowOffsetY = 0;
  const dir = SIM.D.directions.find(d => d.id === G.dir);
  const titles = {win:'百万星币达成',lose:'关灯前的最后一晚',sold:'今天，交出了钥匙',hired:'明天回大厂报到'};
  label(`${dir.name}    ✦    ${offices[officeLevel()].name}`,540,658,40,mint);
  label(titles[G.over] || `创业第 ${G.day} 天`,540,776,78,gold);
  box(76,842,928,236,'#393054');
  const stats = [['经营天数',G.day],['交付订单',G.delivered],['团队人数',G.agents.length],['声誉',G.rep]];
  stats.forEach(([t,n],i) => {
    const x = 192 + i*232;
    label(t,x,925,35,'#d5cdee');
    label(n,x,1025,66,light,198);
    if (i) box(x-116,894,3,135,'#62537a');
  });
  label(G.over === 'sold' ? `收购价　${money(G.soldFor)}` : `星币余额　${money(G.cash)}`,540,1193,56,gold);
  const first = G.milestones?.find(m => m.id === 'firstPay');
  label(first ? `第 ${first.day} 天，第一张结算单贴上了墙。` : '从一间小阁楼开始，写下自己的故事。',540,1282,36);
  label('✦　创 业 纪 念 卡　✦',540,1380,32,'#bcaadb');
  return canvas.toDataURL('image/png');
}

function showCard() {
  const image = drawCard();
  const recap = G.over ? $('modal').innerHTML : null;
  modal(`<img id="souvenir" src="${image}" alt="创业纪念卡，第 ${G.day} 天，共交付 ${G.delivered} 单">
    <a class="primary" id="download" download="一人公司物语-第${G.day}天.png">保存纪念卡 · PNG</a>
    <button id="backToGame">${G.over ? '返回结局' : '返回日记'}</button>`);
  $('download').href = image;
  $('backToGame').onclick = () => recap ? modal(recap) : $('modal').close();
}

function showPopups() {
  if (!G.popups.length) return;
  const letter = G.report?.samplePassed && !G.over && SIM.D.directions.find(d => d.id === G.dir).letter;
  const texts = G.popups.splice(0).map(storyText);
  const title = { win: '🏆 胜利', lose: '📉 破产', sold: '🤝 收购结局', hired: '💼 打工人结局' }[G.over]
    || (texts.every(t => t.startsWith('📖')) ? `📖 创业日记 · 第 ${G.day} 天` : '📢 新消息');
  const firstPay = !G.over && G.report && G.milestones.some(m => m.id === 'firstPay' && m.day === G.day);
  modal(`<h2>${title}</h2>` +
    (firstPay ? `<div class="receipt">
      <div class="line">首次交付到账 <b>+${money(G.report.income)}</b></div>
      <div class="line">开业以来的算力费 <b>−${money(G.total.token)}</b></div>
      <div class="line">扣除算力费后 <b>${money(G.total.income-G.total.token)}</b></div></div>` : '') +
    (letter ? `<p><b class="good">街坊来信</b>　${letter}</p>` : '') +
    texts.map(t => `<p>${t}</p>`).join('') +
    (G.over
      ? `<p class="dim">共经营 ${G.day} 天，声誉 ${G.rep}，团队 ${G.agents.length} 个 agent。<br>` +
        `交付 ${G.delivered} 单，逾期 ${G.failed} 单。累计项目收入 ${money(G.total.income)}，烧掉 token ${money(G.total.token)}，固定开销 ${money(G.total.fixed)}。</p>` +
        `<h3>你的创业历程</h3><p class="dim">D0 辞职创业 → ` + G.milestones.map(m => `D${m.day} ${SIM.D.milestones.find(x => x.id === m.id).title}`).join(' → ') +
        ` → D${G.day} ${{ win: '资金破百万', lose: '破产', sold: '公司被收购', hired: '去大厂打工' }[G.over]}</p><button class="primary" data-act="souvenir">查看结局纪念卡</button><button data-act="restart">再来一局</button>`
      : '<button class="primary" data-act="close">继续经营</button>'));
}

// 抉择事件：只能选一个选项来关闭
function showPending() {
  const v = !$('modal').open && SIM.pendingView(G);
  if (!v) return;
  modal(`<h2>🤔 抉择时刻</h2><p>${v.text}</p>` +
    v.options.map((o, i) => `<button class="card" data-act="choose" data-i="${i}">${o}</button>`).join(''));
}

function save() {
  savedGame = G.over ? null : G;
  try {
    if (G.over) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(G));
    $('saveWarning').hidden = true;
  } catch {
    $('saveWarning').hidden = false;
  }
  $('home').textContent = $('saveWarning').hidden ? '存档返回' : '返回标题';
}

// ---------- 推进（玩家点击才会走）：fast = 一直推进到有事发生 ----------
function nextDay(fast = false) {
  if (!G || G.over || G.pending || $('modal').open || (fast && $('fast').disabled)) return;
  lastRun = fast ? SIM.runUntil(G, 30) : null;
  if (!fast) SIM.tick(G);
  renderPanel();
  if (G.report.income || G.report.lines.some(t => /^(❌|📰)/.test(t))) {
    const toast = document.createElement('b');
    toast.className = 'toast';
    toast.textContent = G.report.income ? `交付 +${money(G.report.income)}` :
      G.report.lines.some(t => t.startsWith('❌')) ? '逾期' : '突发事件';
    toast.onanimationend = () => toast.remove();
    $('desks').append(toast);
  }
  showPopups();
  showPending();
  save();
}

// ---------- 交互 ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  b.blur(); // 防止之后按空格时重复触发这个按钮
  const id = +b.dataset.id;
  switch (b.dataset.act) {
    case 'start':
      if (document.querySelector('[data-act=load]') && !confirm('新开公司会覆盖上局存档，确定开始吗？')) return;
      enterGame(SIM.newGame(b.dataset.id)); return;
    case 'load': enterGame(SIM.resumeGame(savedGame)); return;
    case 'souvenir': showCard(); return;
    case 'home': save(); showStart(); return;
    case 'restart': $('modal').close(); showStart(); return;
    case 'close': $('modal').close(); showPending(); return;
    case 'choose': SIM.choose(G, +b.dataset.i); $('modal').close(); renderPanel(); showPopups(); save(); return;
    case 'page': showPage(b.dataset.v); return;
    case 'desk': {
      showPage('team');
      const a = G.agents[id];
      const card = a ? $('agent-'+a.id) : $('hireRole');
      card.scrollIntoView({ block:'nearest' });
      (a ? card.querySelector('select') : card).focus({preventScroll:true});
      return;
    }
    case 'action': SIM.setAction(G, b.dataset.v); break;
    case 'buy': SIM.buy(G, b.dataset.id); break;
    case 'next': nextDay(); return;
    case 'fast': nextDay(true); return;
    case 'mode': SIM.setMode(G, b.dataset.v); break;
    case 'accept': SIM.accept(G, id); break;
    case 'hire': SIM.hire(G, $('hireRole').value); break;
    case 'fire': if (confirm('确定下线这个 agent？')) SIM.fire(G, id); break;
  }
  save();
  renderPanel();
  if (b.dataset.act === 'accept') {
    if (G.day && G.cash >= 0 && G.agents.length) $('notice').textContent = '已接单，下一天开始按排期分配任务。';
    $('projects').lastElementChild.scrollIntoView({block:'nearest'});
  }
});

document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.agent) {
    if (!SIM.setModel(G, +d.agent, e.target.value)) modal(`<h2>无法换模型</h2><p>${G.log[0].text}</p><button data-act="close">知道了</button>`);
  } else if (d.auto) SIM.setAuto(G, d.auto, e.target.checked);
  else if (d.target) SIM.setTarget(G, +d.target, e.target.value ? +e.target.value : null);
  else return;
  e.target.blur();
  save();
  renderPanel();
});

document.addEventListener('keydown', e => {
  if (!['Space', 'KeyF'].includes(e.code) || /SELECT|INPUT|BUTTON/.test(document.activeElement.tagName)) return;
  e.preventDefault();
  nextDay(e.code === 'KeyF');
});

showStart();
