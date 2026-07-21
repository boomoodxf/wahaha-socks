import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const bumpType = process.argv[2] || 'patch';
const version = execFileSync(process.execPath, ['scripts/bump-version.mjs', bumpType], {
  cwd: root,
  encoding: 'utf8',
}).trim();

execFileSync('npm', ['run', 'android'], { cwd: root, stdio: 'inherit' });
execFileSync('./gradlew', [':app:assembleRelease', '--no-daemon'], {
  cwd: path.join(root, 'android'),
  stdio: 'inherit',
});

const sourceApk = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
if (!existsSync(sourceApk)) {
  throw new Error('未找到已签名的 app-release.apk；请检查 android/keystore.properties');
}

const outputDir = path.join(root, 'release-artifacts');
const outputApk = path.join(outputDir, `wahaha-release-${version}.apk`);
mkdirSync(outputDir, { recursive: true });
copyFileSync(sourceApk, outputApk);

const hash = createHash('sha256');
await new Promise((resolve, reject) => {
  const stream = createReadStream(outputApk);
  stream.on('data', (chunk) => hash.update(chunk));
  stream.on('end', resolve);
  stream.on('error', reject);
});
const digest = hash.digest('hex');
writeFileSync(`${outputApk}.sha256`, `${digest}  ${path.basename(outputApk)}\n`);

const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
if (packageJson.version !== version) throw new Error('版本文件更新不一致');

process.stdout.write(`\n正式 APK 已生成:\n${outputApk}\nSHA-256: ${digest}\n`);
