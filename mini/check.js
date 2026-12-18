// 比对开发者工具实际导入的目录，不重建工程或改写本机配置。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const output = process.argv[2] ? resolve(process.argv[2]) : resolve(root, 'build/mini');
const read = (platform, file) => readFileSync(resolve(output, platform, file));
for (const platform of ['wechat', 'douyin']) {
  const sources = { 'game.js': `mini/${platform}.js`, 'play.js': 'mini/play.js', 'data.js': 'data.js', 'sim.js': 'sim.js' };
  for (const [file, source] of Object.entries(sources)) {
    if (!read(platform, file).equals(readFileSync(resolve(root, source)))) {
      throw Error(`${platform}/${file} 与当前源码 ${source} 不一致`);
    }
  }
  const config = JSON.parse(read(platform, 'project.config.json'));
  if (config.compileType !== 'game') throw Error(`${platform} 工程类型不是小游戏`);
  const tourist = !config.appid || config.appid === 'touristappid' || config.isGameTourist;
  console.log(platform, '脚本一致', tourist ? '游客或空 AppID，仅供本地调试' : '已配置 AppID，权限须在平台核验');
}
for (const file of ['game.json', 'assets/cover.jpg', 'assets/office.jpg', 'assets/studio.jpg', 'assets/hq.jpg', 'assets/staff.png']) {
  const wx = read('wechat', file);
  if (!wx.length || !wx.equals(read('douyin', file))) throw Error(`双端资源为空或不一致，检查 ${file}`);
}
console.log('双端游戏配置和美术文件一致');
