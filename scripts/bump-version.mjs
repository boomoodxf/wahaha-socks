import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const packageJsonPath = path.join(root, 'package.json');
const packageLockPath = path.join(root, 'package-lock.json');
const gradlePath = path.join(root, 'android/app/build.gradle');
const readmePath = path.join(root, 'README.md');

const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
const packageLock = JSON.parse(readFileSync(packageLockPath, 'utf8'));
const gradle = readFileSync(gradlePath, 'utf8');
const readme = readFileSync(readmePath, 'utf8');

const parseVersion = (value) => {
  const match = String(value).trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) throw new Error(`无效版本号: ${value}，必须使用 x.y.z 格式`);
  return match.slice(1).map(Number);
};

const compareVersions = (left, right) => {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
};

const current = parseVersion(packageJson.version || '0.0.0');
const requested = process.argv[2] || 'patch';
let next;

if (requested === 'major') next = [current[0] + 1, 0, 0];
else if (requested === 'minor') next = [current[0], current[1] + 1, 0];
else if (requested === 'patch') next = [current[0], current[1], current[2] + 1];
else next = parseVersion(requested.replace(/^v/i, ''));

if (compareVersions(next, current) <= 0) {
  throw new Error(`新版本必须高于当前版本 ${current.join('.')}`);
}

const nextVersion = next.join('.');
packageJson.version = nextVersion;
packageLock.version = nextVersion;
if (packageLock.packages?.['']) packageLock.packages[''].version = nextVersion;

const versionCodeMatch = gradle.match(/versionCode\s+(\d+)/);
if (!versionCodeMatch) throw new Error('android/app/build.gradle 中未找到 versionCode');

const nextGradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${Number(versionCodeMatch[1]) + 1}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);

const nextReadme = readme.replace(/当前版本：\*\*[^*]+\*\*/, `当前版本：**${nextVersion}**`);

writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
writeFileSync(packageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`);
writeFileSync(gradlePath, nextGradle);
writeFileSync(readmePath, nextReadme);

process.stdout.write(`${nextVersion}\n`);
