import { test, expect } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
const S = require('../sim.js');
const play = require('./play.js');

// 运行实际入口，按画布上绘出的中文点击。两端只提供各自文档中的坐标。
function device(host, initial, support = true) {
  const labels = [],
    events = {},
    calls = [];
  let data = initial && JSON.stringify(initial);
  const noop = () => {};
  const ctx = {
    beginPath: noop,
    moveTo: noop,
    arcTo: noop,
    fill: noop,
    rect: noop,
    clip: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    drawImage: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    fillRect(x, y, w) {
      if (w >= 360) labels.length = 0;
    },
    fillText(t, x, y) {
      labels.push({ t, x, y });
    },
    measureText(t) {
      return { width: [...t].length * 12 };
    },
  };
  const api = {
    createCanvas: () => ({ getContext: () => ctx }),
    createImage: () => ({ set src(path) { this.onload(); } }),
    getSystemInfoSync: () => ({ windowWidth: 360, windowHeight: 800, pixelRatio: 2, statusBarHeight: 24 }),
    getStorageSync: () => data,
    setStorageSync: (k, v) => {
      data = v;
    },
    removeStorageSync: () => {
      data = null;
    },
    onTouchStart: f => (events.start = f),
    onTouchMove: f => (events.move = f),
    onTouchCancel: f => (events.cancel = f),
    onTouchEnd: f => (events.end = f),
    onShow: f => (events.show = f),
    onHide: f => (events.hide = f),
    checkScene: o => o.success({ isExist: support }),
    navigateToScene: o => calls.push(o.scene),
  };
  const douyin = host === 'tt';
  const file = douyin ? 'douyin.js' : 'wechat.js';
  runInNewContext(readFileSync(import.meta.dir + '/' + file, 'utf8'), {
    [host]: api,
    require: id => ({ './sim.js': S, './play.js': play })[id],
  });
  const point = (x, y) => (douyin ? { screenX: x, screenY: y } : { clientX: x, clientY: y });
  return {
    labels,
    events,
    api,
    calls,
    state: () => data && JSON.parse(data),
    has: t => labels.some(l => l.t.includes(t)),
    tap(t, drag = false) {
      const l = labels.find(l => l.t === t) || labels.find(l => l.t.includes(t));
      if (!l || l.y > 800) throw Error('无法点击 ' + t + ' / ' + labels.map(l => l.t).join(','));
      const touch = point(l.x, l.y);
      events.start({ touches: [touch] });
      if (drag) events.move({ touches: [point(l.x, l.y - 65)] });
      events.end({ changedTouches: [touch] });
    },
  };
}

for (const host of ['wx', 'tt']) {
  test(host + ' 三方向试单、取消滑动点击、后台恢复、读档与取消覆盖', () => {
    for (const d of S.D.directions) {
      const p = device(host);
      expect(p.has('首单 · ' + d.sample)).toBe(true);
      p.tap(d.name);
      expect(p.has('先接下方试单')).toBe(true);
      p.tap('接单', true);
      expect(p.state().projects).toHaveLength(0);
      p.tap('订单');
      p.tap('接单');
      expect(p.has('试单进行中')).toBe(true);
      p.tap('快进  ▶▶');
      expect(p.state().day).toBe(3);
      expect(p.state().cash).toBe(d.cash + 1640);
      expect(p.has('街坊来信')).toBe(true);
      expect(p.has('✦1,640')).toBe(true);
      p.events.hide();
      const q = device(host, p.state());
      q.tap('继续上局');
      q.tap('继续经营');
      q.tap('存档返回');
      q.tap(d.name);
      q.tap('返回');
      q.tap('继续上局');
      expect(q.state().delivered).toBe(1);
    }
  });
}
test('试单无人可做时提示招募，不能引导快进', () => {
  const s = S.newGame('code');
  S.fire(s, s.agents[0].id);
  const p = device('wx', s);
  p.tap('继续上局');
  p.tap('接单');
  expect(p.has('点空工位招募')).toBe(true);
  expect(p.has('试单进行中')).toBe(false);
});
test('抖音短屏开局和续玩都能完整看到忠告，不遮挡第三张试单', () => {
  expect(device('wx').has('健康游戏忠告')).toBe(false);
  for (const saved of [null, S.newGame('code')]) {
    const p = device('tt', saved, false);
    p.api.getSystemInfoSync = () => ({
      windowWidth: 360, windowHeight: 600, statusBarHeight: 44, safeArea: { top: 44, bottom: 566 },
    });
    p.events.show({});
    const lines = p.labels.filter(l => l.t.endsWith('。'));
    expect(lines.map(l => l.t).join('')).toBe(
      '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
    );
    expect(p.has('健康游戏忠告')).toBe(true);
    expect(p.labels.filter(l => l.t.startsWith('首单 ·')).at(-1).y + 18).toBeLessThan(lines[0].y - 14);
    expect(lines.at(-1).y + 7).toBeLessThan(566);
    expect(p.has('继续上局')).toBe(!!saved);
  }
});
test('抖音仅从首页侧边栏返回可领奖，普通唤起清除来源，不重复领奖', () => {
  expect(device('wx').has('星标工牌')).toBe(false);
  const off = device('tt', null, false);
  off.tap('编程外包');
  expect(off.has('星标工牌')).toBe(false);
  const p = device('tt');
  p.tap('编程外包');
  p.tap('星标工牌');
  p.tap('去首页侧边栏');
  expect(p.calls).toEqual(['sidebar']);
  const visit = { launch_from: 'homepage', location: 'sidebar_card' };
  p.events.show(visit);
  p.events.show({});
  p.tap('星标工牌');
  expect(p.has('领取星标工牌')).toBe(false);
  p.events.show(visit);
  p.tap('领取星标工牌');
  expect(p.state().badge).toBe(true);
  expect(p.has('星标工牌')).toBe(false);
  expect(p.state().cash).toBe(30000);
});
test('消息优先于抉择，选完收购可看纪念卡并重新开局', () => {
  const s = S.newGame('code');
  for (let i = 0; i < 90; i++) S.tick(s, () => 0.99);
  s.rep = 65;
  s.pending = { id: 'acquire', ctx: { price: 425000 } };
  s.popups = ['今日有新消息'];
  const p = device('wx', s);
  p.tap('继续上局');
  p.tap('继续经营');
  expect(p.has('抉择时刻')).toBe(true);
  expect(p.has('下一天')).toBe(false);
  p.tap('接受收购');
  expect(p.state()).toBe(null);
  p.tap('查看结局纪念卡');
  expect(p.has('425,000')).toBe(true);
  p.tap('返回');
  p.tap('再来一局');
  expect(p.has('继续上局')).toBe(false);
});
test('存储拒绝写入时可在本次启动中续玩，恢复后继续保存', () => {
  const p = device('tt');
  const original = p.api.setStorageSync;
  p.api.setStorageSync = () => {
    throw Error('storage full');
  };
  p.tap('内容工作室');
  p.tap('接单');
  expect(p.has('存档未写入')).toBe(true);
  p.tap('返回标题');
  p.tap('继续上局');
  p.api.setStorageSync = original;
  p.tap('下一天  ▶');
  expect(p.state().day).toBe(1);
  expect(p.state().projects).toHaveLength(1);
});

test('不兼容存档需要确认后才能覆盖', () => {
  const original = { v: 0, day: 140 };
  const p = device('wx', original);
  p.tap('编程外包');
  p.tap('返回');
  expect(p.state()).toEqual(original);
  p.tap('内容工作室');
  p.tap('确定新开一局');
  expect(p.state().dir).toBe('content');
});

test('资金达标或透支的两个结局可以重开，不保留续玩入口', () => {
  for (const [cash, title] of [
    [S.GOAL + 1, '百万星币达成'],
    [-S.CREDIT - 1, '关灯前的最后一晚'],
  ]) {
    const s = S.newGame('code');
    s.cash = cash;
    const p = device('tt', s);
    p.tap('继续上局');
    p.tap('下一天  ▶');
    expect(p.has(title)).toBe(true);
    expect(p.state()).toBe(null);
    p.tap('再来一局');
    expect(p.has('继续上局')).toBe(false);
  }
});
