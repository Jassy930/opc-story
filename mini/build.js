// bun mini/build.js <新的输出目录>
import { mkdirSync, copyFileSync, statSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dest = process.argv[2];
if (!dest) throw Error('请指定新的输出目录，例如 bun mini/build.js build/mini');
const root = resolve(import.meta.dir, '..');
const write = (dir, name, value) => writeFileSync(resolve(dir, name), JSON.stringify(value, null, 2) + '\n');
const images = ['cover', 'office', 'studio', 'hq', 'staff'];
const platforms = [
  ['wechat', process.env.WX_APPID || 'touristappid'],
  ['douyin', process.env.TT_APPID || ''],
];

mkdirSync(dest, { recursive: true });
for (const [platform, appid] of platforms) {
  const dir = resolve(dest, platform);
  // 开发工具可能在工程内保存真实配置，不覆盖已经导入的工程。
  mkdirSync(dir);
  mkdirSync(resolve(dir, 'assets'));
  for (const name of ['sim.js', 'data.js']) copyFileSync(resolve(root, name), resolve(dir, name));
  copyFileSync(resolve(import.meta.dir, 'play.js'), resolve(dir, 'play.js'));
  copyFileSync(resolve(import.meta.dir, platform + '.js'), resolve(dir, 'game.js'));
  write(dir, 'game.json', { deviceOrientation: 'portrait', showStatusBar: false });
  write(dir, 'project.config.json', {
    projectname: 'opc-story',
    description: '一人公司物语',
    compileType: 'game',
    appid,
    setting: { es6: true },
  });
  let size = 0;
  for (const id of images) {
    const sprite = id === 'staff';
    const name = 'assets/' + id + (sprite ? '.png' : '.jpg');
    const file = resolve(dir, name);
    if (platform === 'wechat') {
      const result = Bun.spawnSync([
        'ffmpeg',
        '-loglevel',
        'error',
        '-i',
        resolve(root, 'assets/' + id + '.webp'),
        '-vf',
        sprite ? 'scale=960:640:flags=lanczos,format=rgba' : 'scale=1280:720:flags=lanczos,format=yuvj444p',
        ...(sprite ? [] : ['-q:v', '3']),
        '-frames:v',
        '1',
        file,
      ]);
      if (!result.success) throw Error('图片转码失败，请检查 ffmpeg。' + result.stderr.toString());
    } else copyFileSync(resolve(dest, 'wechat', name), file);
    size += statSync(file).size;
  }
  for (const name of readdirSync(dir)) if (name !== 'assets') size += statSync(resolve(dir, name)).size;
  if (size > 4 * 1024 * 1024) throw Error('工程超过 4 MiB，请复核包体。');
  console.log(platform, size, 'bytes');
}
