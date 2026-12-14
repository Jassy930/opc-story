// 表现层：像素办公室、经营菜单与存档。
// 注意：浏览器里三个脚本共享全局作用域，别在这里重复声明 sim.js 的顶层名字。
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const $ = id => document.getElementById(id);
const money = n => '¥' + Math.round(n).toLocaleString();
const TYPE_COLOR = { code: '#5bc0eb', content: '#f78fb3', service: '#7bd389' };

let G = null, lastRun = null, frame = 0, particles = [];
const SAVE_KEY = "opc-save";

// ---------- 像素精灵：字符 → 颜色，'.' 透明 ----------
const ROBOT = [
  '....a....',
  '....k....',
  '.kkkkkkk.',
  '.kbbbbbk.',
  '.kbebebk.',
  '.kbbbbbk.',
  '.kbbmbbk.',
  '.kkkkkkk.',
  'kkbbbbbkk',
  'kbbbbbbbk',
  'kbbbbbbbk',
];
const BOSS = [
  '..hhhhh..',
  '.hhhhhhh.',
  '.hsssssh.',
  '.sksssks.',
  '..ssmss..',
  '...sss...',
  '.ttttttt.',
  'ttttttttt',
  'ttttttttt',
];

function sprite(rows, x, y, pal, k = 2, pen = ctx) {
  rows.forEach((r, j) => [...r].forEach((c, i) => {
    if (c === '.') return;
    pen.fillStyle = pal[c];
    pen.fillRect(x + i * k, y + j * k, k, k);
  }));
}
const font = (px, bold = '') => `${bold}${cv.clientWidth < 600 ? px * 1.6 : px}px "PingFang SC", sans-serif`;
const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

const bossColors = { h:'#242240', s:'#ffcd99', k:'#29243e', m:'#c06353', t:'#f06658' };
const robotColors = { k:'#23213f', b:'#7deac7', m:'#352e54', e:'#fff1bd', a:'#ff8661' };

function skyline(pen, width, height, night) {
  const bands = night ? ['#343263','#4f498f','#855fa3','#ba7fa5'] : ['#766ac4','#bc81c4','#ff9d8a','#ffce8a'];
  const r = (x,y,w,h,c) => { pen.fillStyle = c; pen.fillRect(x,y,w,h); };
  const unit = height / 40;
  bands.forEach((c,i) => r(0, Math.floor(i*height/4), width, Math.ceil(height/4), c));
  const x = Math.round(width * .78), y = Math.round(height * .57), a = Math.round(unit * 5);
  for (let j = -a; j <= a; j++) {
    const half = Math.round(Math.sqrt(a*a - j*j));
    r(x-half,y+j,2*half,1,night ? '#fff2ce' : '#ffe79a');
  }
  for (let i = 0; i < 16; i++) {
    const cx = (i*73+14)%width, cy = (i*11+7)%Math.round(height*.6);
    r(cx,cy,1,1,'#fff3c7');
    if (i%4 === 0) { r(cx-1,cy,3,1,'#fff3c7'); r(cx,cy-1,1,3,'#fff3c7'); }
  }
  for (let layer=0; layer<2; layer++) {
    for (let i = 0; i < width+20; i+=16) {
      const h = Math.round((4 + (i*5+layer*13)%12) * unit * (layer ? .72 : 1));
      const color = layer ? '#3b3c71' : night ? '#565592' : '#9a6599';
      r(i-6,height-h,16,h,color);
      if (i%3 === 1) r(i,height-h-6,1,6,color);
      for (let j=3; j<h; j+=5) for (let k=0;k<3;k++)
        if ((i+j+k)%3) r(i-4+k*5,height-h+j,2,2,layer ? '#ffbd78' : '#e8979c');
    }
  }
}

function drawCover() {
  const pen = $('sky').getContext('2d');
  skyline(pen,320,142,false);
  pen.fillStyle = '#1d2545'; pen.fillRect(0,133,320,9);
  sprite(BOSS,142,85,bossColors,4,pen);
  sprite(ROBOT,91,91,robotColors,3,pen);
  sprite(ROBOT,202,91,{...robotColors,b:'#9ecfff'},3,pen);
  pen.fillStyle = '#332444'; pen.fillRect(64,118,192,17);
  pen.fillStyle = '#f8bd85'; pen.fillRect(64,118,192,4);
  pen.fillStyle = '#ac615d'; pen.fillRect(69,122,182,6);
  for (const x of [88,143,199]) {
    pen.fillStyle='#191e3c'; pen.fillRect(x,107,33,14);
    pen.fillStyle='#59628c'; pen.fillRect(x+2,109,29,10);
    pen.fillStyle='#98fff1'; pen.fillRect(x+15,113,4,3);
  }
  for (const el of document.querySelectorAll('.direction canvas')) {
    sprite(ROBOT,1,0,{...robotColors,b:TYPE_COLOR[el.parentElement.dataset.id]},2,el.getContext('2d'));
  }
}

// 8 个工位：2 行 × 4 列
const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: 22 + (i % 4) * 56, y: 78 + Math.floor(i / 4) * 52 }));

function drawDesk(x, y, agent) {
  const busy = agent && G.projects.some(p => p.id === agent.busy);
  rect(x-5,y+8,40,8,'#ae7161');
  if (agent) {
    rect(x+2,y-19,26,20,'#58416a');
    rect(x+4,y-17,22,16,'#79577e');
    sprite(ROBOT,x+6,y-27+(busy && frame%4<2 ? 1 : 0),{
      ...robotColors,b:SIM.getModel(G,agent.modelId).color,a:busy && frame%6<3 ? '#ff6060' : '#fff29d',
    });
  } else {
    rect(x+8,y-23,14,14,'#524062');
    rect(x+9,y-22,12,12,'#776084');
    rect(x+14,y-20,2,8,'#fff1c8'); rect(x+11,y-17,8,2,'#fff1c8');
  }
  rect(x-3,y-4,36,17,'#503753');
  rect(x-2,y-3,34,6,'#ffc386'); rect(x-2,y+3,34,7,'#ab5d50');
  rect(x,y+4,30,4,'#d67d5c');
  rect(x-1,y+10,4,5,'#58364c'); rect(x+27,y+10,4,5,'#58364c');
  if (agent) {
    rect(x+6,y-10,18,11,'#272542'); rect(x+7,y-9,16,9,'#55557f');
    rect(x+13,y-6,4,2,busy ? '#73ffe1' : '#cccde9');
    rect(x+26,y-6,4,6,'#fff1ca'); rect(x+27,y-6,3,1,'#824957');
    if (busy) rect(x+1,y+5,Math.round((frame%10)/10*28)+2,2,'#7bf6d1');
  }
}

function drawScene() {
  ctx.setTransform(3,0,0,3,0,0);
  const night = G.day % 30 >= 25;
  rect(0,0,320,54,'#565075');
  for(let x=0;x<320;x+=16) rect(x,0,1,50,'#4d486e');
  rect(0,48,320,6,'#272445');
  rect(0,49,320,2,'#9b7080');
  rect(9,4,109,40,'#292442');
  ctx.save();
  ctx.translate(12,7);
  skyline(ctx,103,33,night);
  ctx.restore();
  for (const x of [36,62,88]) rect(x,6,3,35,'#343052');
  rect(7,42,113,3,'#e8a672');
  rect(129,6,89,37,'#2c2746'); rect(131,8,85,33,'#f2e8c9');
  ctx.font='bold 7px sans-serif'; ctx.textAlign='left';ctx.fillStyle='#504061';
  ctx.fillText('百万目标',137,18);
  ctx.fillText((G.cash/SIM.GOAL*100).toFixed(1)+'%',185,18);
  rect(137,23,73,6,'#c2ac97');
  rect(137,23,Math.round(73*Math.max(0,Math.min(1,G.cash/SIM.GOAL))),6,'#318c7d');
  rect(135,37,10,2,'#da7665');
  rect(225,11,25,30,'#372a4b'); rect(227,13,21,26,'#ffcc75');
  sprite(ROBOT,233,19,{...robotColors,b:TYPE_COLOR[G.dir]},1);
  for (let i=0;i<G.upgrades.length;i++) {
    const x=255+i%4*7, y=10+Math.floor(i/4)*13;
    rect(x,y,5,8,'#ed7b68'); rect(x-1,y+4,7,5,'#efad48'); rect(x,y+3,5,7,'#ffdc6c');
    rect(x+1,y+4,2,2,'#fff3b0');
  }
  for (let y=54;y<180;y+=9) {
    rect(0,y,320,9,'#bb785e');
    for (let x=-((y%2)*32);x<320;x+=64) {
      rect(x,y,63,8,y%2 ? '#e5a473' : '#efb27e');
      rect(x+9,y+4,18,1,'#d99168');
      rect(x+43,y+2,10,1,'#ffca90');
    }
  }
  const busyN = G.agents.filter(a => G.projects.some(p => p.id === a.busy)).length;
  rect(287,11,26,57,'#2a263e');
  for (let i=0;i<6;i++) {
    rect(289,14+i*9,22,7,'#4b496a');
    rect(292,16+i*9,3,3,(frame+i)%8<busyN ? '#79edc9' : '#282942');
    rect(299,16+i*9,9,2,'#343656');
  }
  for (const x of [5,264]) {
    rect(x+1,63,11,10,'#9b575a'); rect(x,63,13,3,'#fab568');
    rect(x+4,47,6,16,'#295861'); rect(x-1,51,6,9,'#3b9872');
    rect(x+7,46,7,12,'#73ce8e'); rect(x+3,41,5,13,'#53ae78');
  }
  SLOTS.forEach((p,i) => drawDesk(p.x,p.y,G.agents[i]));
  const bx=262,by=132;
  rect(bx-11,by-5,54,26,'#894e68'); rect(bx-9,by-3,50,22,'#cb6b70');
  sprite(BOSS,bx+6,by-24,bossColors);
  rect(bx-4,by-5,38,19,'#522e49'); rect(bx-3,by-4,36,7,'#ffce87');
  rect(bx-2,by+3,34,8,'#b46851');
  rect(bx,by-12,15,10,'#282342'); rect(bx+1,by-11,13,8,'#58547b');
  rect(bx+6,by-8,4,2,'#ffd166'); rect(bx+24,by-8,5,6,'#f8f0cf');
  ctx.textAlign = 'center';
  // 粒子：金币（烧 token）/ 文字（交付、事件）
  particles = particles.filter(p => p.life-- > 0);
  for (const p of particles) {
    p.y += p.vy;
    if (p.text) {
      ctx.font = font(7, 'bold ');
      ctx.fillStyle = p.c;
      ctx.fillText(p.text, p.x, p.y);
    } else rect(Math.round(p.x), Math.round(p.y), 2, 2, p.c);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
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

function renderPanel() {
  const dir = SIM.D.directions.find(d => d.id === G.dir);
  $('company').textContent = dir.name;
  $('date').textContent = `第 ${G.day} 天`;
  $('stats').innerHTML = [
    `公司资金<b class="${G.cash < 10000 ? 'bad' : 'gold'}">${money(G.cash)}</b>`,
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
  else if (hit) notice.textContent = hit;
  else if (lastRun) notice.textContent = `快进 ${lastRun.days} 天 · ${lastRun.reason}`;
  else if (G.report && G.projects.length) notice.textContent = G.report.work[0]+' · 查看日报';
  else if (G.projects.length) notice.textContent = '已接单！点「下一天」开工，或快进到下一件事。';
  else if (!G.offers.length) notice.textContent = '暂时没有订单，可以去「经营」跑客户。';
  else notice.textContent = G.agents.length < SIM.MAX_AGENTS ? '选一笔订单开工吧，空工位可以招人。' : '团队已满员，选一笔新订单开工吧。';
  const activeMode = SIM.MODES[G.mode];
  $('rate').textContent = `算力费 ×${activeMode.tok} · 产出 ×${activeMode.work} · 质量 ${activeMode.q > 0 ? '+' : ''}${activeMode.q*100}%`;
  $('desks').innerHTML = SLOTS.map(({x,y},i) => {
    const a = G.agents[i];
    const label = a ? '管理 '+a.name : '招募新员工';
    return `<button data-act="desk" data-id="${i}" aria-label="${label}" title="${label}"
      style="left:${(x-11)/3.2}%;top:${(y-27)/1.8}%;width:16.25%;height:28.8%">${a ? '<span>'+a.name+'</span>' : '招募'}</button>`;
  }).join('') + '<button data-act="page" data-v="operate" aria-label="安排今日行动" style="left:78%;top:57%;width:18%;height:30%"><span>经营</span></button>';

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
      [...G.report.work, ...G.report.lines].map(t => `<div>${t}</div>`).join('')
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
        <div class="line"><b>${a.name} · ${SIM.D.roles[a.role].name} Lv${a.level}</b>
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
    return `<div class="job${o.sample ? ' sample' : ''}">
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
    <tr class="dim"><th>模型</th><th>厂商</th><th>¥/百万token</th><th>产出</th><th>质量</th></tr>` +
    G.models.map(m => `<tr><td style="color:${m.color}">■ ${m.name}</td><td>${m.vendor}</td><td>${+SIM.priceOf(G, m).toFixed(1)}${m.discountUntil >= G.day ? ' <span class="good">套餐5折</span>' : ''}</td><td>${m.power}</td><td>${Math.round(m.quality * 100)}%</td></tr>`).join('') +
    `</table><div class="dim">换模型需付迁移费 ${money(SIM.SWITCH_FEE)}。老模型会下线，新模型会不定期发布。</div>`;

  $('upgrades').innerHTML = '<h3>公司升级</h3>' + SIM.D.upgrades.map(u => `<div class="row"><div class="grow">
      <b>${u.name}</b><br><span class="dim">${u.desc}</span></div>` +
    (G.upgrades.includes(u.id) ? '<span class="good">✔ 已拥有</span>'
      : `<button data-act="buy" data-id="${u.id}" ${G.cash < u.cost ? 'disabled' : ''}>${money(u.cost)}</button>`) + '</div>').join('');

  $('log').innerHTML = G.log.map(l => `<div><span class="dim">D${l.day}</span> ${l.text}</div>`).join('');
}

// ---------- 弹窗 ----------
function modal(html) {
  $('modal').innerHTML = html;
  $('modal').showModal();
}
$('modal').addEventListener('cancel', e => e.preventDefault());

function showStart() {
  G = null;
  $('app').hidden = true;
  $('start').hidden = false;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch {}
  $('directions').innerHTML = '<p>带着 AI 员工，赚到第一个 <b class="gold">100 万</b>。</p>' +
    (saved?.v === SIM.SAVE_V && !saved.over ?
      `<button class="primary" data-act="load">▶ 继续上局　 第 ${saved.day} 天 · ${money(saved.cash)}</button>` : '') +
    '<h3>选个方向，开始创业</h3>' + SIM.D.directions.map(d =>
      `<button class="direction" style="--accent:${TYPE_COLOR[d.id]}" data-act="start" data-id="${d.id}">
        <canvas width="20" height="22" aria-hidden="true"></canvas>
        <span><small>${money(d.cash)}</small><strong>${d.name}</strong><span class="dim">${d.desc}</span></span>
      </button>`).join('');
  drawCover();
  window.scrollTo(0,0);
}

function enterGame(state) {
  G = state;
  lastRun = null;
  particles = [];
  $('agents').replaceChildren();
  $('start').hidden = true;
  $('app').hidden = false;
  showPage('orders');
  renderPanel();
  drawScene();
  window.scrollTo(0,0);
  showPopups();
  showPending();
  save();
}

function showPopups() {
  if (!G.popups.length) return;
  const letter = G.report?.samplePassed && !G.over && SIM.D.directions.find(d => d.id === G.dir).letter;
  const texts = G.popups.splice(0);
  const title = { win: '🏆 胜利', lose: '💸 破产', sold: '🤝 收购结局', hired: '💼 打工人结局' }[G.over]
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
        ` → D${G.day} ${{ win: '现金破百万', lose: '破产', sold: '公司被收购', hired: '去大厂打工' }[G.over]}</p><button data-act="restart">再来一局</button>`
      : '<button class="primary" data-act="close">继续经营</button>'));
}

// 抉择事件：只能选一个选项来关闭
function showPending() {
  const v = !$('modal').open && SIM.pendingView(G);
  if (!v) return;
  modal(`<h2>🤔 抉择时刻</h2><p>${v.text}</p>` +
    v.options.map((o, i) => `<button class="card" data-act="choose" data-i="${i}">${o}</button>`).join(''));
}

const save = () => G.over ? localStorage.removeItem(SAVE_KEY) : localStorage.setItem(SAVE_KEY, JSON.stringify(G));

// ---------- 推进（玩家点击才会走）：fast = 一直推进到有事发生 ----------
function nextDay(fast = false) {
  if (!G || G.over || G.pending || $('modal').open || (fast && $('fast').disabled)) return;
  const last = G.log[0];
  lastRun = fast ? SIM.runUntil(G, 30) : null;
  if (!fast) SIM.tick(G);
  // 金币从干活的 agent 头上冒出来 = 今天烧掉的 token
  G.agents.forEach((a, i) => {
    if (!a.busy) return;
    for (let k = 0; k < 5; k++) particles.push({ x: SLOTS[i].x + 10 + Math.random() * 12, y: SLOTS[i].y - 26 - k * 3, vy: -0.4, life: 16 + k * 3, c: '#ffd166' });
  });
  let n = 0; // 同一天多条提示往上错开，避免叠字
  for (const l of G.log) {
    if (l === last) break;
    if (n > 4) break;
    const y = 110 - 9 * n++;
    if (l.text.startsWith('✅')) particles.push({ x: 277, y, vy: -0.5, life: 30, c: '#7bd389', text: '交付！+¥' });
    if (l.text.startsWith('❌')) particles.push({ x: 277, y, vy: -0.5, life: 30, c: '#ff6b6b', text: '逾期…' });
    if (l.text.startsWith('📰')) particles.push({ x: 277, y, vy: -0.4, life: 30, c: '#ffd166', text: '突发！' });
  }
  renderPanel();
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
    case 'load': enterGame(JSON.parse(localStorage.getItem(SAVE_KEY))); return;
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

// 只负责动画（机器人晃动、指示灯、粒子），不推进游戏时间
setInterval(() => { if (G) { frame++; drawScene(); } }, 100);

showStart();
