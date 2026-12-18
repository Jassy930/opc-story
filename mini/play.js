// 微信和抖音共用同一套触摸界面，所有经营结算仍由 sim.js 处理。
module.exports = function play(api, S, sidebar) {
  const D = S.D,
    canvas = api.createCanvas(),
    c = canvas.getContext('2d');
  const W = 360,
    key = 'opc-mini-v1';
  const ink = '#18152f',
    panel = '#292648',
    raised = '#39365c',
    light = '#fff6e3';
  const dim = '#c2bfdb',
    mint = '#83f3d2',
    gold = '#ffd375',
    pink = '#ffa7bc';
  const colors = ['#8cd6ff', pink, mint];
  const tabs = ['订单', '团队', '经营', '升级', '日记'];
  const offices = [
    ['office', '夕阳阁楼'],
    ['studio', '海湾工作室'],
    ['hq', '星夜总部'],
  ];
  const endings = { win: '百万星币达成', lose: '关灯前的最后一晚', sold: '公司被收购', hired: '重返大厂' };
  const art = {};
  let H,
    top,
    bottom,
    unit,
    margin,
    s,
    saved,
    tab = 0,
    sheet,
    status,
    warning = '';
  let clipTop,
    clipBottom,
    scroll = 0,
    limit = 0,
    zones,
    drag;
  let assetError = false;
  const coins = n => '✦' + Math.round(n).toLocaleString('zh-CN');
  const roleIndex = a => D.directions.findIndex(d => d.role === a.role);
  const has = id => s.milestones.some(m => m.id === id);
  const level = () => (has('cash500k') ? 2 : has('cash100k') ? 1 : 0);
  const direction = () => D.directions.find(d => d.id === s.dir);

  function resize() {
    const info = api.getWindowInfo ? api.getWindowInfo() : api.getSystemInfoSync();
    const { windowWidth: w, windowHeight: h, safeArea: safe } = info;
    const menu = api.getMenuButtonLayout
      ? api.getMenuButtonLayout()
      : api.getMenuButtonBoundingClientRect && api.getMenuButtonBoundingClientRect();
    const dpr = Math.min(3, info.pixelRatio || 1);
    unit = Math.min(w / W, h / 600);
    H = h / unit;
    margin = (w - W * unit) / 2;
    top = Math.max((menu && menu.bottom) || (info.statusBarHeight || 0) + 40, (safe && safe.top) || 0) / unit + 5;
    bottom = H - Math.max(0, h - ((safe && safe.bottom) || h)) / unit - 6;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.scale(unit * dpr, unit * dpr);
    c.translate(margin / unit, 0);
    drag = null;
  }

  function save() {
    if (!s) return;
    saved = s.over ? null : s;
    try {
      if (saved) api.setStorageSync(key, JSON.stringify(saved));
      else api.removeStorageSync(key);
      warning = '';
    } catch {
      warning = '存档未写入，关闭游戏可能丢失进度';
    }
  }

  function box(x, y, w, h, color, r = 7) {
    c.fillStyle = color;
    if (!r) return c.fillRect(x, y, w, h);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.fill();
  }
  function font(size, bold) {
    c.font = (bold ? 'bold ' : '') + size + 'px sans-serif';
    c.textBaseline = 'middle';
  }
  function text(t, x, y, size = 14, color = light, align = 'left', max = W, bold = false) {
    font(size, bold);
    t = String(t);
    while (t.length > 1 && c.measureText(t).width > max) t = t.slice(0, -2) + '…';
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(t, x, y);
  }
  function lines(t, width, size) {
    font(size, false);
    const out = [];
    let line = '';
    for (const char of t) {
      if (line && c.measureText(line + char).width > width) {
        out.push(line);
        line = '';
      }
      line += char;
    }
    out.push(line);
    return out;
  }
  function hit(x, y, w, h, run) {
    if (run && y + h > clipTop && y < clipBottom) {
      zones.push({ x, y: Math.max(clipTop, y), right: x + w, bottom: Math.min(clipBottom, y + h), run });
    }
  }
  function button(t, x, y, w, h, run, bright = false) {
    box(x, y + 2, w, h, ink);
    box(x, y, w, h, bright && run ? gold : raised);
    text(t, x + w / 2, y + h / 2, 14, !run ? '#938fac' : bright ? ink : light, 'center', w - 8, true);
    hit(x, y, w, h, run);
  }
  function sprite(id, x, y, w) {
    if (art.staff) c.drawImage(art.staff, (id % 3) * 320, Math.floor(id / 3) * 320, 320, 320, x, y, w, w);
  }
  function open(title, body, back = true) {
    scroll = 0;
    sheet = title ? { title, body, back } : null;
  }
  function page(i) {
    open();
    tab = i;
  }
  function enter(state) {
    s = state;
    page(0);
    status = '';
    messages();
  }
  function skyline(y, h) {
    const bg = offices[level()][0];
    if (art[bg]) c.drawImage(art[bg], 0, 0, 1280, 315, 10, y, 340, h);
    sprite(roleIndex(direction()), 148, y + h - 60, 64);
    return y + h + 14;
  }

  function start() {
    // 微信启动页由宿主展示忠告，抖音在选方向和继续游戏前展示。
    const room = bottom - top - (sidebar ? 88 : 0);
    const compact = room < (saved ? 575 : 515);
    const row = compact ? 65 : 81;
    const space = 3 * (row + 9) + (saved ? 55 : 0) + (compact ? 28 : 40);
    const height = Math.min(315, room - space);
    let y = top + Math.max(0, (room - height - space) / 2);
    if (art.cover) {
      const crop = Math.min(1280, (720 * W) / height);
      const ch = (crop * height) / W;
      c.drawImage(art.cover, (1280 - crop) / 2, (720 - ch) / 2, crop, ch, 0, y, W, height);
      const shade = c.createLinearGradient(0, y, 0, y + height);
      shade.addColorStop(0, ink);
      shade.addColorStop(0.26, 'rgba(44,22,65,0.38)');
      shade.addColorStop(0.55, 'rgba(44,22,65,0)');
      shade.addColorStop(0.84, 'rgba(24,21,47,0)');
      shade.addColorStop(1, ink);
      box(0, y, W, height, shade, 0);
    }
    const ty = y + Math.max(24, height * 0.2);
    const size = compact ? 32 : 39;
    text('一人公司物语', 180, ty + 4, size, '#672f4d', 'center', 334, true);
    text('一人公司物语', 180, ty, size, light, 'center', 334, true);
    for (const x of [39, 321]) {
      box(x - 6, ty, 14, 2, gold, 0);
      box(x, ty - 6, 2, 14, gold, 0);
      box(x - 2, ty - 2, 6, 6, light, 0);
    }
    y += height;
    text('带着智能员工，攒下 100 万星币', 180, y + (compact ? 9 : 13), 15, gold, 'center', 336, true);
    y += compact ? 28 : 40;
    if (saved) {
      button(`继续上局    第 ${saved.day} 天    ${coins(saved.cash)}`, 10, y, 340, 44, () => enter(saved), true);
      y += 55;
    }
    D.directions.forEach((d, i) => {
      const accent = colors[i];
      box(10, y, 340, row, ['#536388', '#824f70', '#386b73'][i], 10);
      box(11, y + 1, 338, row - 3, ['#2a355a', '#452a4b', '#1e3b49'][i], 9);
      box(17, y + (row - 53) / 2, 54, 53, ink, 8);
      sprite(i, 14, y + (row - 60) / 2, 60);
      const line = y + (compact ? 20 : 16);
      text(d.name, 82, line, 16, accent, 'left', 146, true);
      text(coins(d.cash), 316, line, 13, light, 'right', 88, true);
      text('›', 333, y + row / 2, 24, accent, 'center', 18, true);
      if (!compact) text(d.desc, 82, y + 39, 12, dim, 'left', 235);
      text('首单 · ' + d.sample, 82, y + row - 18, 13, light, 'left', 240);
      hit(10, y, 340, row, () => {
        const create = () => enter(S.newGame(d.id));
        if (!saved && !warning) return create();
        open('重新创业', y => {
          y = paragraph('新公司会覆盖上一局的进度。确定重新开始吗？', y);
          return option('确定新开一局', y, create, true);
        });
      });
      y += row + 9;
    });
    if (sidebar) {
      box(10, bottom - 88, 340, 88, panel, 10);
      text('健康游戏忠告', 67, bottom - 44, 15, gold, 'center', 106, true);
      box(123, bottom - 74, 1, 60, '#635878', 0);
      text('抵制不良游戏，拒绝盗版游戏。', 140, bottom - 74, 14);
      text('注意自我保护，谨防受骗上当。', 140, bottom - 54, 14);
      text('适度游戏益脑，沉迷游戏伤身。', 140, bottom - 34, 14);
      text('合理安排时间，享受健康生活。', 140, bottom - 14, 14);
    }
  }

  function office(y, h) {
    const [id, name] = offices[level()];
    box(6, y, 348, h, panel);
    if (art[id]) {
      c.drawImage(art[id], 0, 0, 1280, 720, 6, y, 348, h);
    }
    box(12, y + 6, 88, 22, ink, 4);
    text(name, 56, y + 17, 12, light, 'center', 84, true);
    if (sidebar && sidebar.supported && !s.badge) button('星标工牌', 263, y + 5, 85, 34, badge);
    const desks = s.agents.map(a => [roleIndex(a), a.name, () => employee(a)]);
    if (desks.length < S.MAX_AGENTS) desks.push([4, '＋ 招募', hire]);
    desks.push([3, '经营', () => page(2)]);
    const server = [5, '升级', () => page(3)];
    const groups = desks.length > 4 ? [[server, ...desks.splice(0, Math.floor(desks.length / 2))], desks] : [[server], desks];
    groups.forEach((row, i) => {
      const single = groups[0].length === 1;
      const pitch = (single ? 310 : 340) / row.length;
      const width = single && !i ? Math.min(49, h * 0.33) : Math.min(pitch - 1, h * (single ? 0.53 : 0.34));
      const base = y + h - 6 - (i ? 0 : h * (single ? 0.52 : 0.35));
      row.forEach(([n, label, run], j) => {
        const x = row.length === 1 ? 36 : (single ? 40 : 10) + (j + 0.5) * pitch;
        sprite(n, x - width / 2, base - width - 4, width);
        box(x - 23, base - 12, 46, 16, n === 4 ? gold : ink, 4);
        text(label, x, base - 4, 11, n === 4 ? ink : n < 3 && s.projects.length ? mint : light, 'center', 44, true);
        hit(x - width / 2, base - width - 4, width, width + 7, run);
      });
    });
  }

  function dashboard() {
    const h = Math.min(196, Math.max(128, bottom - top - 355));
    text((s.badge ? '★ ' : '') + direction().name, 11, top + 16, 16, light, 'left', 160, true);
    text(`第 ${s.day} 天`, 207, top + 16, 14, gold, 'center', 88, true);
    button(warning ? '返回标题' : '存档返回', 265, top, 86, 33, () => {
      save();
      s = null;
    });
    const y = top + 41;
    box(6, y, 348, 51, panel);
    [
      ['星币余额', coins(s.cash), gold, 65],
      ['声誉', s.rep, light, 158],
      ['精力', s.energy, s.energy < S.TIRED ? pink : mint, 222],
      ['今日算力费', coins(s.report ? s.report.token : 0), light, 306],
    ].forEach(([label, n, color, x]) => {
      text(label, x, y + 13, 11, dim, 'center');
      text(n, x, y + 34, 16, color, 'center', x === 65 ? 112 : 88, true);
    });
    const roomY = y + 58;
    office(roomY, h);
    const nav = roomY + h + 34;
    const firstJob = !s.delivered && !s.failed && tab === 0;
    const trial = firstJob && s.agents.length > 0 && s.projects.some(p => p.sample);
    const tip = !s.agents.length ? '团队还没有人，点空工位招募一名员工。'
      : trial ? '试单进行中，点「快进」查看进度。'
      : firstJob && !s.projects.length && s.offers.some(o => o.sample) ? '先接下方试单，再点「快进」推进工期。'
      : s.projects.length ? '点下一天开工，或快进到交付或新事件。' : '点接单开始工作，点空桌招募新员工。';
    text(
      status || tip, 12, nav - 16, 12, mint, 'left', 334,
    );
    hit(8, nav - 30, 344, 29, () => page(4));
    box(6, nav, 348, 38, panel);
    tabs.forEach((label, i) => {
      const x = 10 + i * 68;
      text(label, x + 34, nav + 19, 15, tab === i ? gold : dim, 'center', 63, true);
      if (tab === i) box(x + 8, nav + 34, 52, 3, gold, 0);
      hit(x, nav, 68, 38, () => page(i));
    });
    button('下一天  ▶', 8, bottom - 46, 184, 44, () => advance(false), !trial);
    button('快进  ▶▶', 200, bottom - 46, 152, 44, s.day || s.projects.length || s.auto.accept ? () => advance(true) : null, trial);
    list(nav + 43, bottom - 52, [orders, team, operate, upgrades, diary][tab]);
  }

  function list(a, b, body) {
    clipTop = a;
    clipBottom = b;
    c.save();
    c.beginPath();
    c.rect(0, a, W, b - a);
    c.clip();
    const end = body(a + 4 - scroll);
    c.restore();
    limit = Math.max(0, end + scroll - b + 5);
    if (limit > 0) {
      const thumb = ((b - a) * (b - a)) / (b - a + limit);
      box(355, a + (scroll / limit) * (b - a - thumb), 3, thumb, '#787098', 0);
    }
    clipTop = 0;
    clipBottom = H;
  }
  function paragraph(t, y, color = light, size = 14) {
    for (const part of lines(t, 318, size)) {
      text(part, 21, y + 12, size, color);
      y += size + 8;
    }
    return y + 10;
  }
  function option(t, y, run, active = false) {
    const parts = lines(t, 308, 14),
      h = 22 + parts.length * 22;
    box(10, y, 340, h, active ? gold : raised);
    parts.forEach((l, i) => text(l, 180, y + 22 + i * 22, 14, active ? ink : light, 'center'));
    hit(10, y, 340, h, run);
    return y + h + 8;
  }
  function orders(y) {
    if (!s.offers.length && !s.projects.length) y = paragraph('暂时没有订单。去经营页跑客户吧。', y);
    for (const p of s.projects) {
      box(10, y, 340, 79, panel);
      text(p.name, 21, y + 18, 15, light, 'left', 205, true);
      text(coins(p.reward), 337, y + 18, 15, gold, 'right', 110, true);
      box(21, y + 34, 316, 7, ink, 0);
      box(21, y + 34, 316 * Math.min(1, p.done / p.work), 7, mint, 0);
      const quality = p.done ? Math.round((p.qsum / p.done) * 100) + '%' : '待开工';
      text(
        `进度 ${Math.floor(p.done)}/${p.work}    质量 ${quality}/${Math.round(p.minQ * 100)}%    剩 ${p.deadline - s.day} 天`,
        21,
        y + 60,
        12,
        dim,
        'left',
        317,
      );
      y += 86;
    }
    const cost = s.agents.reduce((v, a) => v + S.dailyCost(s, a), 0);
    for (const o of s.offers) {
      const days = s.agents.length ? Math.ceil(o.work / S.teamRate(s, o.type)) : 0;
      const risk = days > o.days || days * cost > o.reward || S.teamQuality(s) < o.minQ;
      box(10, y, 340, 100, o.sample ? '#22434d' : panel, 9);
      text((o.sample ? '试单  ' : '') + o.name, 20, y + 18, 15, o.sample ? mint : light, 'left', 217, true);
      text(coins(o.reward), 338, y + 18, 15, gold, 'right', 98, true);
      text(
        days ? `约 ${days} 天 · 算力费约 ${coins(days * cost)}` : '请先招募员工',
        20,
        y + 43,
        13,
        risk ? pink : mint,
        'left',
        230,
      );
      text(`工作量 ${o.work} · 质量要求 ${Math.round(o.minQ * 100)}%`, 20, y + 64, 12, dim);
      text(`工期 ${o.days} 天 · ${o.expires - s.day} 天后撤单`, 20, y + 84, 12, dim);
      button(
        '接单',
        260,
        y + 41,
        78,
        44,
        () => {
          S.accept(s, o.id);
          status = o.sample ? '' : '已接单，点下一天或快进开始交付。';
          scroll = 0;
        },
        o.sample,
      );
      y += 107;
    }
    return paragraph('按全队单独接单估算，未计排队与突发事件。粉色表示预计亏损、延期或质量风险。', y, dim, 12);
  }
  function hire() {
    const cost = S.hireCost(s);
    open('招募新员工', y => {
      y = paragraph(`职业匹配时产出提升 50%。本次招募需要 ${coins(cost)}。`, y);
      if (s.cash < cost) return paragraph('星币不足，先完成手上的项目吧。', y, pink);
      for (const [id, role] of Object.entries(D.roles)) {
        y = option(role.name + ' · 擅长' + D.types[role.type].name, y, () => {
          S.hire(s, id);
          status = s.log[0].text;
          page(1);
        });
      }
      return y;
    });
  }
  function team(y) {
    if (s.agents.length < S.MAX_AGENTS)
      y = option(`＋ 招募    ${s.agents.length}/${S.MAX_AGENTS}    ${coins(S.hireCost(s))}`, y, hire, true);
    for (const a of s.agents) {
      box(10, y, 340, 85, panel);
      sprite(roleIndex(a), 15, y + 8, 64);
      text(`${a.name} · ${D.roles[a.role].name} · ${a.level} 级`, 88, y + 18, 15, light, 'left', 236, true);
      text(S.getModel(s, a.modelId).name + '  ' + coins(S.dailyCost(s, a)) + '/天', 88, y + 41, 12, mint, 'left', 242);
      const p = s.projects.find(p => p.id === (a.target || a.busy));
      text(p ? '跟进 ' + p.name : s.projects.length ? '等待分配' : '空闲', 88, y + 65, 13, dim, 'left', 214);
      text('›', 334, y + 43, 22, gold, 'right');
      hit(10, y, 340, 85, () => employee(a));
      y += 93;
    }
    return y;
  }
  function employee(a) {
    const [trait, idle, busy] = D.personalities[a.name];
    open(a.name + ' · ' + D.roles[a.role].name, y => {
      y = paragraph(`${trait} · 「${s.projects.length ? busy : idle}」`, y, mint);
      y = paragraph(
        `等级 ${a.level}    经验 ${a.level === 5 ? '已满' : a.xp + '/' + a.level * 10}    开工 ${coins(S.dailyCost(s, a))}/天`,
        y,
      );
      y = option('调整任务分配', y, () =>
        open('分配项目', v => {
          for (const p of [{ id: null, name: '自动分配' }, ...s.projects]) {
            v = option(
              p.name,
              v,
              () => {
                S.setTarget(s, a.id, p.id);
                employee(a);
              },
              a.target === p.id,
            );
          }
          return v;
        }),
      );
      y = option('模型 · ' + S.getModel(s, a.modelId).name, y, () =>
        open('更换模型', v => {
          v = paragraph('迁移费 ' + coins(S.SWITCH_FEE) + '。单价按百万词元计。', v, dim);
          for (const m of s.models) {
            v = option(
              `${m.name}  ·  单价 ${+S.priceOf(s, m).toFixed(2)}   产出 ${m.power}   质量 ${Math.round(m.quality * 100)}%`,
              v,
              () => {
                if (m.id !== a.modelId) {
                  S.setModel(s, a.id, m.id);
                  status = s.log[0].text;
                }
                page(1);
              },
              m.id === a.modelId,
            );
          }
          return v;
        }),
      );
      return option('下线员工', y, () =>
        open('确定下线 ' + a.name + '？', v =>
          option('确认下线', v, () => {
            S.fire(s, a.id);
            status = s.log[0].text;
            page(1);
          }),
        ),
      );
    });
  }
  function operate(y) {
    const actions = Object.entries(D.actions);
    actions.forEach(([id, a], i) =>
      button(
        a.name + ' ' + (a.energy > 0 ? '+' : '') + a.energy,
        9 + (i % 3) * 116,
        y + Math.floor(i / 3) * 49,
        110,
        42,
        s.energy + a.energy < 0 ? null : () => S.setAction(s, id),
        s.action === id,
      ),
    );
    y = paragraph(D.actions[s.action].desc + '。每天执行，精力不足改为日常管理。', y + 100, dim, 13);
    Object.entries(S.MODES).forEach(([id, m], i) =>
      button(m.name, 9 + i * 116, y, 110, 41, () => S.setMode(s, id), s.mode === id),
    );
    const m = S.MODES[s.mode];
    y = paragraph(`算力费 ×${m.tok}  产出 ×${m.work}  质量变化 ${Math.round(m.q * 100)}%`, y + 47, dim, 13);
    for (const [id, name] of [
      ['accept', '自动接单'],
      ['rest', '低精力自动休息'],
    ]) {
      y = option(name + (s.auto[id] ? ' · 已开启' : ' · 已关闭'), y, () => S.setAuto(s, id, !s.auto[id]), s.auto[id]);
    }
    return y;
  }
  function upgrades(y) {
    for (const u of D.upgrades) {
      const owned = s.upgrades.includes(u.id);
      box(10, y, 340, 77, panel);
      text(u.name, 20, y + 21, 15, light, 'left', 202, true);
      text(u.desc, 20, y + 53, 12, dim, 'left', 215);
      button(
        owned ? '已拥有' : coins(u.cost),
        241,
        y + 16,
        101,
        43,
        owned || s.cash < u.cost
          ? null
          : () => {
              S.buy(s, u.id);
              status = s.log[0].text;
            },
        true,
      );
      y += 85;
    }
    return y;
  }
  function diary(y) {
    y = paragraph(`本月算力费 ${coins(s.month.token)}    月订阅 ${coins(s.mrr)}`, y, mint);
    y = option('查看创业纪念卡', y, card);
    if (s.report) {
      y = paragraph(`第 ${s.day} 天 · 收入 ${coins(s.report.income)} · 算力费 ${coins(s.report.token)}`, y, gold);
      for (const line of s.report.work) y = paragraph(line, y, dim, 13);
    }
    y = paragraph('创业日记', y, gold, 16);
    for (const l of s.log) y = paragraph(`第 ${l.day} 天  ${l.text}`, y, light, 13);
    return y;
  }

  function card() {
    open('创业纪念卡', y => {
      if (art.cover) c.drawImage(art.cover, 10, y, 340, 191);
      text('一人公司物语', 180, y + 45, 30, ink, 'center', 335, true);
      text('一人公司物语', 180, y + 42, 30, light, 'center', 335, true);
      box(10, y + 191, 340, 167, panel);
      text(direction().name + '   ✦   ' + offices[level()][1], 180, y + 221, 14, mint, 'center');
      text(endings[s.over] || `创业第 ${s.day} 天`, 180, y + 258, 25, gold, 'center', 318, true);
      text(`${s.day} 天   ·   交付 ${s.delivered} 单   ·   声誉 ${s.rep}`, 180, y + 296, 15, light, 'center');
      text(s.over === 'sold' ? '收购价 ' + coins(s.soldFor) : '星币余额 ' + coins(s.cash), 180, y + 328, 16, gold, 'center');
      return y + 370;
    });
  }
  function badge() {
    open('星标工牌', y => {
      y = paragraph('从首页侧边栏点「一人公司物语」返回本局，即可给公司名称挂上一颗星。本局永久有效。', y);
      if (sidebar.returned)
        return option(
          '领取星标工牌',
          y,
          () => {
            s.badge = true;
            open();
          },
          true,
        );
      return option(
        '去首页侧边栏',
        y,
        () => {
          open();
          sidebar.open(() => {
            status = '暂时无法跳转，请稍后再试。';
            draw();
          });
        },
        true,
      );
    });
  }
  function advance(fast) {
    if (fast) {
      const run = S.runUntil(s);
      status = `快进 ${run.days} 天 · ${run.reason}`;
    } else {
      S.tick(s);
      status = s.report.lines[0] || s.report.work[0];
    }
    scroll = 0;
    messages();
  }
  function messages() {
    if (s.over)
      return open(
        endings[s.over],
        y => {
          y = skyline(y, 102);
          y = paragraph(s.log[0].text, y, gold, 16);
          y = paragraph(`经营 ${s.day} 天    交付 ${s.delivered} 单    逾期 ${s.failed} 单`, y);
          y = option('查看结局纪念卡', y, card, true);
          return option('再来一局', y, () => {
            s = null;
            page(0);
          });
        },
        false,
      );
    if (s.popups.length)
      return open(`创业日记 · 第 ${s.day} 天`, y => {
        if (s.milestones.some(m => m.id === 'firstPay' && m.day === s.day)) {
          if (bottom - top > 524) y = skyline(y, 91);
          box(10, y, 340, 115, '#ffefd0');
          box(10, y, 340, 5, gold, 2);
          for (let x = 22; x < 340; x += 9) box(x, y + 66, 5, 1, '#bc9777', 0);
          for (const x of [5, 344]) box(x, y + 60, 11, 13, ink, 5);
          text('首次到账', 26, y + 24, 14, ink);
          text('+' + coins(s.report.income), 334, y + 24, 16, ink, 'right', 190, true);
          text('累计算力费', 26, y + 49, 14, ink);
          text('−' + coins(s.total.token), 334, y + 49, 16, ink, 'right', 190);
          text('扣除算力费后', 26, y + 89, 15, '#166457', 'left', 132, true);
          text(coins(s.total.income - s.total.token), 334, y + 89, 21, '#166457', 'right', 172, true);
          y += 130;
        }
        if (s.report.samplePassed) y = paragraph('街坊来信  ' + direction().letter, y, mint);
        for (const note of s.popups) y = paragraph(note, y);
        return y;
      });
    const pending = S.pendingView(s);
    if (pending)
      return open(
        '抉择时刻',
        y => {
          y = paragraph(pending.text, y);
          pending.options.forEach((label, i) => {
            y = option(label, y, () => {
              S.choose(s, i);
              status = s.log[0].text;
              messages();
            });
          });
          return y;
        },
        false,
      );
    open();
  }
  function dialog() {
    text(sheet.title, 180, top + 22, 21, gold, 'center', 333, true);
    const back = sheet.back;
    list(top + 47, bottom - (back ? 50 : 0), sheet.body);
    if (back)
      button(
        s && s.popups.length && !s.over ? '继续经营' : '返回',
        10,
        bottom - 46,
        340,
        43,
        () => {
          if (s && !s.over && s.popups.length) s.popups = [];
          if (s) messages();
          else open();
        },
        true,
      );
  }
  function draw() {
    zones = [];
    clipTop = 0;
    clipBottom = H;
    limit = 0;
    box(-margin / unit, 0, W + (2 * margin) / unit, H, ink, 0);
    if (!s || sheet) {
      for (let i = 1; i <= 68; i++) box((i * 101) % W, (i * 257) % Math.floor(H), 2, 2, i % 3 ? '#39365a' : '#564469', 0);
    }
    if (sheet) dialog();
    else if (s) dashboard();
    else start();
    if (scroll > limit) {
      scroll = limit;
      return draw();
    }
    if (warning || assetError) {
      box(3, top - 19, 245, 19, ink, 0);
      text(warning || '场景图片缺失，请检查资源包', 9, top - 9, 12, pink, 'left', 230);
    }
  }

  function show() {
    resize();
    draw();
  }
  try {
    const data = api.getStorageSync(key);
    if (data) {
      const state = JSON.parse(data);
      if (
        state.v === S.SAVE_V &&
        !state.over &&
        Array.isArray(state.agents) &&
        Array.isArray(state.milestones) &&
        Array.isArray(state.popups) &&
        D.directions.some(d => d.id === state.dir)
      )
        saved = S.resumeGame(state);
      else warning = '存档异常，开新局会覆盖旧档';
    }
  } catch {
    warning = '无法读取存档，请检查本机存储';
  }
  show();
  api.onHide(() => {
    drag = null;
    save();
  });
  if (!sidebar) api.onShow(show);
  if (api.onWindowResize) api.onWindowResize(show);
  // 抖音 Touch 文档只保证 screenX / screenY，微信提供 clientX / clientY。
  function point(t) {
    const x = t.clientX === undefined ? t.screenX : t.clientX;
    const y = t.clientY === undefined ? t.screenY : t.clientY;
    return { x: (x - margin) / unit, y: y / unit };
  }
  api.onTouchStart(e => {
    if (e.touches.length !== 1) {
      drag = null;
      return;
    }
    drag = { ...point(e.touches[0]), scroll };
  });
  api.onTouchMove(e => {
    if (!drag || !e.touches.length) return;
    const dy = drag.y - point(e.touches[0]).y;
    if (Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved || !limit) return;
    scroll = Math.max(0, Math.min(limit, drag.scroll + dy));
    draw();
  });
  api.onTouchCancel(() => {
    drag = null;
  });
  api.onTouchEnd(e => {
    const from = drag;
    drag = null;
    if (!from || from.moved || !e.changedTouches.length) return;
    const { x, y } = point(e.changedTouches[0]);
    if (Math.abs(from.x - x) > 12 || Math.abs(from.y - y) > 12) return;
    const target = zones.find(z => x >= z.x && x <= z.right && y >= z.y && y <= z.bottom);
    if (!target) return;
    target.run();
    save();
    draw();
  });
  for (const id of ['cover', 'office', 'studio', 'hq', 'staff']) {
    const img = api.createImage();
    img.onload = () => {
      art[id] = img;
      draw();
    };
    img.onerror = () => {
      assetError = true;
      draw();
    };
    img.src = 'assets/' + id + (id === 'staff' ? '.png' : '.jpg');
  }
  return show;
};
