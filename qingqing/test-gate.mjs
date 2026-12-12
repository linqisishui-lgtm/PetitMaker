// 部署门槛：跑全部单元测试，只有 known-failures.txt 里登记过的原版失败可以放行。
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'petit-test-'));
const report = join(dir, 'report.json');
const run = spawnSync(
  'npm',
  // 时限放宽到 15 分钟：2 核 2G 的机器上，正确的重型用例也会超过默认的 2 分钟。
  ['run', 'test:run', '--', '--testTimeout=900000', '--hookTimeout=900000', '--reporter=default', '--reporter=json', `--outputFile.json=${report}`],
  { stdio: 'inherit' },
);

if (!existsSync(report)) {
  console.error('测试没有产出报告，按失败处理。');
  process.exit(1);
}
const result = JSON.parse(readFileSync(report, 'utf8'));
rmSync(dir, { recursive: true, force: true });

const failed = result.testResults.flatMap((file) => {
  const name = relative(process.cwd(), file.name);
  const cases = file.assertionResults
    .filter((t) => t.status === 'failed')
    .map((t) => `${name} > ${t.fullName}`);
  // 文件整个加载失败时没有单条用例，也要算。
  return cases.length === 0 && file.status === 'failed' ? [`${name} > (整个文件)`] : cases;
});

const known = new Set(
  readFileSync(new URL('./known-failures.txt', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#')),
);
const fresh = failed.filter((name) => !known.has(name));

if (fresh.length > 0) {
  console.error(`\n新的测试失败 ${fresh.length} 条，不部署：\n${fresh.join('\n')}`);
  process.exit(1);
}
if (run.status !== 0 && failed.length === 0) {
  console.error('\n测试进程异常退出但没有记录到失败用例（可能是未捕获错误或内存不够），不部署。');
  process.exit(1);
}
console.log(`\n测试通过（忽略已登记的原版失败 ${failed.length} 条）。`);
