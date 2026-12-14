import { test, expect } from 'bun:test';
const S = require('./sim.js');

// 可复现的随机数
const seeded = seed => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// 简单自动玩家：有空就接单、钱多就招人
function autoplay(s, rand, days) {
  for (let i = 0; i < days && !s.over; i++) {
    if (s.pending) S.choose(s, Math.floor(rand() * S.pendingView(s).options.length), rand);
    while (s.offers.length && s.projects.length <= s.agents.length) S.accept(s, s.offers[0].id);
    if (s.cash > S.hireCost(s) * 3) S.hire(s, s.agents.length % 2 ? 'writer' : S.D.directions.find(d => d.id === s.dir).role, rand);
    S.tick(s, rand);
  }
  return s;
}

test('三种方向都能手动接试单，默认配置快进三天交付并盈利', () => {
  for (const dir of S.D.directions) {
    const s = S.newGame(dir.id, seeded(1)), first = s.offers[0];
    expect(s.offers.length).toBe(3);
    expect(first.type).toBe(dir.id);
    expect(s.projects.length).toBe(0);
    expect(Math.ceil(first.work / S.teamRate(s, first.type))).toBe(3);
    S.accept(s, first.id);
    expect(S.runUntil(s, 30, seeded(1)).days).toBe(3);
    expect(s.delivered).toBe(1);
    expect(s.cash).toBeGreaterThan(dir.cash);
    expect(s.popups.length).toBe(1);
  }
});

test('英文序章每个客户都能在约定工期内交付，算力和把关影响实收', () => {
  const quiet = () => 0.85;
  for (const dir of S.D.directions) {
    for (const [mode, days, net, reviewed] of [['eco', 4, 1840, 2040], ['normal', 3, 1640, 1680], ['turbo', 3, 384, 384]]) {
      for (const review of [false, true]) {
        const s = S.newGame(dir.id, quiet);
        const job = s.offers[0];
        S.accept(s, job.id);
        S.setMode(s, mode);
        if (review) S.setAction(s, 'review');
        S.runUntil(s, job.days, quiet);
        expect([s.day, s.report.samplePassed, s.cash - dir.cash]).toEqual([days, true, review ? reviewed : net]);
      }
    }
  }
});

test('干活会烧 token 扣钱，空闲不扣', () => {
  const s = S.newGame('code', seeded(1));
  s.offers = [];
  const before = s.cash;
  S.tick(s, () => 0.99); // 0.99 避开新单和随机事件
  expect(s.cash).toBe(before);
  s.projects.push({ id: 99, type: 'code', name: 't', work: 1e9, reward: 0, minQ: 0, deadline: 1e9, done: 0, qsum: 0, crew: [] });
  S.tick(s, () => 0.99);
  expect(s.cash).toBe(before - S.TOKENS_PER_DAY * S.getModel(s, 'cs35').price);
});

test('透支额度内不破产（付利息），超过额度破产', () => {
  const s = S.newGame('code');
  s.offers = [];
  s.cash = -10000;
  S.tick(s, () => 0.99);
  expect(s.over).toBe(null);
  expect(s.cash).toBe(-10050);
  s.cash = -S.CREDIT - 1;
  S.tick(s, () => 0.99);
  expect(s.over).toBe('lose');
});

test('售货机按明示选项结算，余额和声誉不会重复累加', () => {
  for (const [i, cash, rep] of [[0, 30400, 10], [1, 30000, 13]]) {
    const s = S.newGame('code');
    s.pending = { id: 'vending', ctx: { aid: s.agents[0].id } };
    expect(S.pendingView(s).options[i]).toContain(i ? '声誉 +3' : '净收入 ✦400');
    expect(S.choose(s, i, () => { throw Error('售货机不应抽取随机结果'); })).toBe(true);
    expect(S.choose(s, i)).toBe(false);
    expect([s.cash, s.rep]).toEqual([cash, rep]);
  }
});

test('旧档沿用员工个性、模型折扣与同厂升级路线', () => {
  const s = S.newGame('code');
  Object.assign(s.agents[0], { name: 'Echo', level: 3 });
  Object.assign(S.getModel(s, 'cs35'), { name: '旧款', vendor: '旧厂', price: 12, discountUntil: 30 });
  const loaded = S.resumeGame(JSON.parse(JSON.stringify(s)));
  expect(loaded.agents[0].level).toBe(3);
  expect(S.D.personalities[loaded.agents[0].name][0]).toBe('倾听者');
  expect(S.priceOf(loaded, S.getModel(loaded, 'cs35'))).toBe(6);
  while (loaded.day < 105) { loaded.cash = 1e5; S.tick(loaded, () => 0.99); }
  expect(loaded.agents[0].modelId).toBe('co4');
});

test('新模型发布后可切换，且下一天成本随之变化', () => {
  const s = S.newGame('code');
  s.offers = [];
  s.projects.push({ id: 99, type: 'code', name: 't', work: 1e9, reward: 0, minQ: 0, deadline: 1e9, done: 0, qsum: 0, crew: [] });
  while (s.day < 20) S.tick(s, () => 0.99);
  expect(S.getModel(s, 'qw3')).toBeTruthy();
  s.cash = 1e5;
  expect(S.setModel(s, s.agents[0].id, 'qw3')).toBe(true);
  const before = s.cash;
  S.tick(s, () => 0.99);
  expect(before - s.cash).toBeCloseTo(S.TOKENS_PER_DAY * 6);
});

test('模型下线时 agent 被强制迁移', () => {
  const s = S.newGame('code');
  while (s.day < 105) { s.cash = 1e5; S.tick(s, () => 0.99); }
  expect(S.getModel(s, 'cs35')).toBeUndefined();
  expect(S.getModel(s, s.agents[0].modelId)).toBeTruthy();
});

test('平衡性：自动玩家开局不秒破产，也不会无限暴富', () => {
  for (const dir of ['code', 'content', 'service']) {
    const results = [1, 2, 3, 4, 5].map(seed => autoplay(S.newGame(dir, seeded(seed)), seeded(seed * 7), 720));
    const summary = results.map(s => `${s.over || '-'}@${s.day} ¥${Math.round(s.cash)} rep${s.rep} n${s.agents.length}`);
    console.log(dir, summary.join(' | '));
    expect(results.filter(s => s.over === 'lose' && s.day < 90).length).toBeLessThanOrEqual(1); // 随机抉择的玩家偶尔玩崩可以接受，系统性早破产不行
    expect(results.some(s => s.over === 'win' && s.day < 150)).toBe(false);
  }
});

test('存档安全：状态可 JSON 往返后继续推进', () => {
  const s = autoplay(S.newGame('content', seeded(3)), seeded(9), 60);
  expect(s.over).toBe(null);
  const t = JSON.parse(JSON.stringify(s));
  expect(t).toEqual(s);
  S.tick(t, seeded(1));
  expect(t.day).toBe(s.day + 1);
  expect(t.report.day).toBe(t.day);
});

const bigProject = id => ({ id, type: 'code', name: 'p' + id, work: 1e9, reward: 0, minQ: 0, deadline: 1e9, done: 0, qsum: 0, crew: [] });

test('进度受损只损失工作量，不提高平均质量和交付收入', () => {
  for (const [id, left] of [['hallucination', 8], ['dataLoss', 5]]) {
    const s = S.newGame('code');
    const p = { ...bigProject(99), done: 10, qsum: 8.5, work: 11, minQ: 0.85, reward: 1000 };
    s.projects.push(p);
    S.NEWS.find(e => e.id === id).run(s);
    expect(p.done).toBe(left);
    expect(p.qsum / p.done).toBeCloseTo(0.85);
    while (s.day < 2 && s.projects.length) S.tick(s, () => 0.99);
    expect(s.total.income).toBe(1000);
  }
});

test('抉择事件会阻塞推进，选择后才能继续', () => {
  const s = S.newGame('code');
  s.projects.push(bigProject(99));
  s.pending = { id: 'rush', ctx: { pid: 99 } };
  expect(S.tick(s)).toBe(false);
  expect(s.day).toBe(0);
  expect(S.pendingView(s).options.length).toBe(2);
  S.choose(s, 0);
  expect(s.pending).toBe(null);
  expect(s.projects[0].deadline).toBe(1e9 - 5);
  expect(S.tick(s, () => 0.99)).toBe(true);
});

test('手动指派生效；项目消失后回到自动分配', () => {
  const s = S.newGame('code');
  s.offers = [];
  s.projects.push(bigProject(1), { ...bigProject(2), deadline: 5e8 });
  S.setTarget(s, s.agents[0].id, 1);
  S.tick(s, () => 0.99);
  expect(s.agents[0].busy).toBe(1);
  s.projects.shift();
  S.tick(s, () => 0.99);
  expect(s.agents[0].busy).toBe(2);
  expect(s.agents[0].target).toBe(null);
});

test('升级提示词缓存 降低 token 成本', () => {
  const s = S.newGame('code');
  const before = S.dailyCost(s, s.agents[0]);
  s.cash = 1e5;
  expect(S.buy(s, 'cache')).toBe(true);
  expect(S.dailyCost(s, s.agents[0])).toBeCloseTo(before * 0.75);
  expect(S.buy(s, 'cache')).toBe(false);
});

test('自动接单：只接质量够得上、做得完的单', () => {
  const s = S.newGame('code');
  s.auto.accept = true;
  const base = { type: 'code', name: 'x', work: 20, reward: 5000, days: 30, expires: 99 };
  s.offers = [{ ...base, id: 901, minQ: 0.8 }, { ...base, id: 902, minQ: 0.95 }, { ...base, id: 903, minQ: 0.6, work: 500 }];
  S.tick(s, () => 0.99);
  expect(s.projects.map(p => p.id)).toEqual([901]); // 902 质量不够（cs35=0.85），903 工期内做不完
});

test('半自动推进：遇到抉择事件停下，且不超过上限', () => {
  const s = S.newGame('code');
  s.offers = [];
  let r = S.runUntil(s, 7, () => 0.99);
  expect(r.days).toBe(7);
  expect(s.day).toBe(7);
  s.projects.push(bigProject(99));
  s.pending = { id: 'rush', ctx: { pid: 99 } };
  r = S.runUntil(s, 7, () => 0.99);
  expect(r.days).toBe(0);
  expect(s.day).toBe(7);
  S.choose(s, 1);
  s.cash = 300; // 一天烧 ¥360，跨入透支应停下
  r = S.runUntil(s, 7, () => 0.99);
  expect(r.days).toBe(1);
  expect(r.reason).toContain('透支');
});

test('低精力自动休息只替换当天，不改玩家选的行动', () => {
  const s = S.newGame('code');
  s.offers = [];
  s.auto.rest = true;
  s.energy = 25;
  S.setAction(s, 'sales');
  S.tick(s, () => 0.99);
  expect(s.energy).toBe(55);
  expect(s.action).toBe('sales');
});

test('冒烟：每条资讯、每个抉择的每个选项在中盘状态下都能跑通', () => {
  const base = autoplay(S.newGame('service', seeded(2)), seeded(5), 135); // 135 天：20 天内有新模型（内测事件可触发）
  expect(base.over).toBe(null);
  base.projects.push({ ...bigProject(999), type: 'service' });
  const fresh = () => { const s = JSON.parse(JSON.stringify(base)); s.pending = null; s.rep = 70; s.cash = 1e5; s.energy = 80; s.mrr = 1000; return s; };
  for (const e of S.NEWS) e.run(fresh(), seeded(3));
  for (const [id, e] of Object.entries(S.CHOICES)) {
    expect(e.cond(fresh())).toBe(true); // 中盘状态下每个事件都应该可能出现
    e.options.forEach((o, i) => {
      const s = fresh();
      s.pending = { id, ctx: e.init(s, seeded(4)) };
      expect(typeof S.pendingView(s).text).toBe('string');
      expect(S.choose(s, i, seeded(6))).toBe(true);
      S.tick(s, seeded(7));
    });
  }
});

test('#还我旧模型：复活的模型 30 天后再次下线', () => {
  const s = S.newGame('code');
  s.offers = [];
  while (s.day < 80) { s.cash = 1e5; S.tick(s, () => 0.99); }
  const revive = S.NEWS.find(e => e.id === 'revive');
  expect(revive.run(s, () => 0)).toContain('萤灯一号');
  expect(S.getModel(s, 'gpt4m').retire).toBe(110);
  while (s.day < 110) { s.cash = 1e5; S.tick(s, () => 0.99); }
  expect(S.getModel(s, 'gpt4m')).toBeUndefined();
});

test('创业日记：里程碑只触发一次，日常碎片不打断半自动推进', () => {
  const s = S.newGame('code');
  expect(s.popups.length).toBe(0);
  s.offers = [];
  s.cash = 120000;
  S.tick(s, () => 0.99);
  expect(s.milestones.map(m => m.id)).toEqual(['cash100k']);
  expect(s.popups.length).toBe(1);
  S.tick(s, () => 0.99);
  expect(s.milestones.length).toBe(1);
  // 日常碎片（rand 小于 0.3 时出现）不会让 runUntil 停下
  s.popups = [];
  let flavors = 0;
  const r = S.runUntil(s, 10, () => 0.25);
  flavors = s.log.filter(l => /^(🗞️|💬|🤖|💭)/.test(l.text)).length;
  expect(flavors).toBeGreaterThan(0);
  expect(r.days).toBe(10);
});

test('试单达标后收到街坊来信，搬家时回访一次，普通订单不会触发', () => {
  for (const dir of S.D.directions) {
    for (const scenario of ['通过', '低质量', '普通订单']) {
      const s = S.newGame(dir.id, seeded(5));
      const offer = s.offers[0];
      if (scenario === '普通订单') delete offer.sample;
      if (scenario === '低质量') S.setModel(s, s.agents[0].id, 'ds2');
      S.accept(s, offer.id);
      S.runUntil(s, 10, () => 0.99);
      expect(s.delivered).toBe(1);
      expect(s.log.some(l => l.text.includes(dir.letter))).toBe(scenario === '通过');
      const saved = JSON.parse(JSON.stringify(s));
      saved.cash = 100000;
      S.tick(saved, () => 0.99);
      expect(saved.popups.some(t => t.includes(dir.reunion))).toBe(scenario === '通过');
      saved.cash = 0;
      S.tick(saved, () => 0.99);
      expect(saved.milestones.filter(m => m.id === 'cash100k')).toHaveLength(1);
    }
  }
});
