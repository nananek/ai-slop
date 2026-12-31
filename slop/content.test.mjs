import test from 'node:test';
import { Script } from 'node:vm';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../scripts/public-panel.mjs';

const SLOP_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SLOP_DIR, '..');

const EXPECTED_SLOP_FILES = [
  'amazon-q.md',
  'claude-haiku.md',
  'claude-opus.md',
  'claude-sonnet.md',
  'claude.md',
  'codex-gpt5.md',
  'codex-refactor.md',
  'codex-review.md',
  'codex.md',
  'codex.test.mjs',
  'content.test.mjs',
  'copilot-agent.md',
  'copilot.md',
  'cursor-agent.md',
  'devin.md',
  'factory-droid.md',
  'gemini-autocomplete.md',
  'gemini-review.md',
  'gemini.md',
  'jiyuritsu-haiku.md',
  'muse.md',
  'openhands.md',
  'qwen-max.md',
  'qwen-turbo.md',
  'qwen.md',
  'qwen.zh.md',
  'windsurf.md',
].sort();

function read(relativePath) {
  return readFileSync(join(ROOT, relativePath), 'utf8');
}

function serviceNames(composeText) {
  const afterServices = composeText.split(/^services:\n/m)[1] ?? '';
  const section = afterServices.split(/^[a-z]+:\n/m)[0] ?? '';
  return [...section.matchAll(/^  ([a-z0-9][a-z0-9-]*):$/gm)].map((match) => match[1]);
}

test('slop/ のファイル一覧が期待どおり', () => {
  const actual = readdirSync(SLOP_DIR).sort();
  assert.deepEqual(actual, EXPECTED_SLOP_FILES);
});

test('すべての slop ファイルは見出しから始まり付録を持つ', () => {
  const markdownFiles = EXPECTED_SLOP_FILES.filter((name) => name.endsWith('.md'));
  assert.equal(markdownFiles.length, 25);

  for (const name of markdownFiles) {
    const text = read(join('slop', name));
    assert.match(text, /^# /, `${name} は見出しから始まる`);
    assert.match(text, /^## /m, `${name} には見出しがある`);
    assert.match(text, /^## (付録|附录)/m, `${name} には付録がある`);
    assert.ok(text.endsWith('\n'), `${name} は改行で終わる`);
    assert.ok(text.split('\n').length >= 30, `${name} はそれなりの文量がある`);
  }
});

test('フォルダと junk/ のファイルは文書に載っている', () => {
  const guide = read('AGENTS.md');
  const design = read('docs/ARCHITECTURE.md');
  const folders = readdirSync(ROOT, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  // エディタや道具が作る隠しフォルダは対象外
  for (const { name } of folders.filter(({ name }) => name === '.github' || !/^(\.|node_modules$)/.test(name))) {
    assert.ok(guide.includes(`\`${name}/\``), `AGENTS.md に ${name}/ がない`);
    assert.ok(design.includes(`${name}/`), `docs/ARCHITECTURE.md に ${name}/ がない`);
  }
  const notes = read('junk/NOTES.md');
  for (const name of readdirSync(join(ROOT, 'junk'))) {
    if (['NOTES.md', '.gitignore', 'excuses.db'].includes(name)) continue;
    assert.ok(notes.includes(`\`${name}`), `junk/NOTES.md に ${name} がない`);
  }
});

test('README は薄いまま', () => {
  const readme = read('README.md');
  assert.ok(readme.split('\n').length <= 21, 'README は 20 行以内');
  assert.doesNotMatch(readme, /\|/);
  assert.doesNotMatch(readme, /align="center"/);
  assert.match(readme, /^# ai-slop/m);
  assert.match(readme, /ai-slop\/stats\/lines\.svg/);
  assert.match(readme, /ai-slop-badge\/badges\/ai-slop-deluxe\.svg/);
});

test('Python の junk スクリプトが動作する', () => {
  const normal = execFileSync('python3', ['junk/slop.py'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(normal, /AI スロップ指数: \d+/);
  assert.match(normal, /判定: /);
  assert.match(normal, /内訳は公表しません/);

  const json = JSON.parse(
    execFileSync('python3', ['junk/slop.py', '--json'], { cwd: ROOT, encoding: 'utf8' }),
  );
  assert.equal(json.score, 8);
  assert.equal(json.verdict, '立派なスロップです');
  assert.equal(json.counts['スロップ'], 1);

  const verbose = execFileSync('python3', ['junk/slop.py', '--verbose'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(verbose, /内訳:/);
  assert.match(verbose, /スロップ: 1 回 × 2 点/);

  const custom = JSON.parse(
    execFileSync('python3', ['junk/slop.py', '--json', 'AI スロップ'], { cwd: ROOT, encoding: 'utf8' }),
  );
  assert.equal(custom.score, 3);
  assert.equal(custom.verdict, 'ちょっとしたスロップです');
});

test('shell の junk スクリプトが動作する', () => {
  const output = execFileSync('bash', ['junk/slop.sh', '-n', '2', '-w', 'テスト'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(output, /スロップ生成を開始します（2 回）/);
  assert.match(output, /1回目: テスト/);
  assert.match(output, /2回目: テスト/);

  const help = execFileSync('bash', ['junk/slop.sh', '--help'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(help, /使い方: slop\.sh/);
  assert.match(help, /実用性はありません/);

  assert.throws(
    () => execFileSync('bash', ['junk/slop.sh', '-n', 'abc'], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' }),
    (error) => /COUNT は 0 以上の整数/.test(String(error.stderr)),
  );
});

test('awk の junk スクリプトが動作する', () => {
  const run = (input) => execFileSync('awk', ['-f', 'junk/slop.awk'], { cwd: ROOT, encoding: 'utf8', input });
  assert.match(run('# 見出し\n\n- 箇条書き\n| 表 |\n本文\n'), /4 行中 3 行[^]*それっぽさ: 75%[^]*ほぼ骨組み/);
  assert.match(run('本文\n本文\n'), /それっぽさ: 0%[^]*人間が書いた疑い/);
  assert.match(run(''), /何も書かれていません/);
});

test('Brainfuck の junk スクリプトが動作する', () => {
  assert.equal(execFileSync('node', ['junk/bf.mjs', 'junk/slop.bf'], { cwd: ROOT, encoding: 'utf8' }), 'SLOP\n');
});

test('Kubernetes ではスクリプトごとに Job を分ける', () => {
  const jobs = [...read('k8s/slop.yaml').matchAll(/^kind: Job\nmetadata:\n  name: (\S+)$/gm)].map(([, name]) => name);
  assert.equal(new Set(jobs).size, jobs.length);
  for (const script of readdirSync(join(ROOT, 'junk')).filter((name) => /^slop\.\w+$/.test(name))) {
    const name = script.replace('slop.rs', 'slop.rust').replace('.', '-');
    assert.ok(jobs.includes(name), `${script} の Job がある`);
  }
  for (const name of ['test', 'tally', 'excuses', 'iikanji']) assert.ok(jobs.includes(name), `${name} の Job がある`);
});

test('CI の図に、すべてのワークフローと Job が載っている', () => {
  const figure = read('docs/ci.svg');
  assert.match(figure, /data-overlaps="0"/, 'docs/ci.svg の線が重なっている');
  for (const kind of ['太い実線', '細い実線', '破線', '一点鎖線', '先が ✕ の線', '先が ✓ の線', '実線の箱', '破線の箱', 'ひし形']) {
    assert.ok(figure.includes(`>${kind}: `), `docs/ci.svg の凡例に ${kind} の意味がない`);
  }
  assert.match(read('docs/ci.html'), /fetch\('ci\.svg'\)/);
  for (const file of readdirSync(join(ROOT, '.github', 'workflows'))) {
    const [, name] = read(join('.github', 'workflows', file)).match(/^name: (.+)$/m);
    assert.ok(figure.includes(`>${name}</text>`), `docs/ci.svg に ${name} がない`);
  }
  for (const [, job] of read('k8s/slop.yaml').matchAll(/^kind: Job\nmetadata:\n  name: (\S+)$/gm)) {
    assert.ok(figure.includes(`>${job}<`), `docs/ci.svg に Job の ${job} がない`);
    assert.match(read('docs/ci.dot'), new RegExp(`label="${job}", desc="[^"]+"`), `docs/ci.dot に ${job} の説明がない`);
  }
});

test('CI の図に、すべての Compose の部品とその説明が載っている', () => {
  const source = read('docs/ci.dot');
  const figure = read('docs/ci.svg');
  for (const file of ['compose.yaml', 'junk/compose.yaml', 'k8s/compose.yaml']) {
    for (const name of serviceNames(read(file))) {
      assert.match(source, new RegExp(`label="${name}", desc="[^"]+"`), `docs/ci.dot に ${name} の説明がない`);
      assert.ok(figure.includes(`>${name}<`), `docs/ci.svg に ${name} がない`);
    }
  }
});

test('CI の図に、監視盤のすべての区画が載っている', () => {
  const figure = read('docs/ci.svg');
  const panel = read('admin/index.html').split('id="panel"')[1];
  for (const [, title] of panel.matchAll(/<h2 class="plate"[^>]*>(?:<label[^>]*>)?([^<]+)/g)) {
    assert.match(figure, new RegExp(`>${title}(（本物）)?<`), `docs/ci.svg に監視盤の「${title}」がない`);
  }
});

test('CI の図に、すべての API とその説明が載っている', () => {
  const source = read('docs/ci.dot');
  const figure = read('docs/ci.svg');
  for (const entry of readdirSync(join(ROOT, 'api', 'v1'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const name = join(entry.parentPath, entry.name).slice(join(ROOT, 'api', 'v1').length + 1);
    assert.match(source, new RegExp(`label="${name}", desc="[^"]+"`), `docs/ci.dot に API の ${name} の説明がない`);
    assert.ok(figure.includes(`>${name}<`), `docs/ci.svg に API の ${name} がない`);
  }
});

test('Docker は Go / Rust をビルドしてから実行する', () => {
  const dockerfile = read('Dockerfile');
  assert.match(dockerfile, /FROM golang:[^\s]+ AS go-build/);
  assert.match(dockerfile, /FROM rust:[^\s]+ AS rust-build/);
  assert.match(dockerfile, /FROM node:[^\s]+ AS runtime/);
  assert.match(dockerfile, /go build .*slop-go/);
  assert.match(dockerfile, /rustc .*slop-rust/);
  assert.match(dockerfile, /COPY --from=go-build .*slop-go/);
  assert.match(dockerfile, /COPY --from=rust-build .*slop-rust/);
  assert.match(dockerfile, /cargo test .*--locked/);
  assert.match(dockerfile, /COPY --from=excuses-build .*excuses/);

  const junkCompose = read('junk/compose.yaml');
  assert.match(junkCompose, /target: runtime/);
  assert.match(junkCompose, /"slop-go"/);
  assert.match(junkCompose, /"slop-rust"/);
  assert.doesNotMatch(junkCompose, /go run/);
  assert.doesNotMatch(junkCompose, /rustc/);
});

test('Compose のコンポーネントは無駄に多い', () => {
  const rootServices = serviceNames(read('compose.yaml'));
  assert.ok(rootServices.includes('test'));
  assert.ok(rootServices.includes('tally'));
  assert.ok(rootServices.length >= 15, `root services: ${rootServices.length}`);
  for (const name of ['slop-db', 'slop-cache', 'slop-queue', 'slop-gateway', 'slop-metrics']) {
    assert.ok(rootServices.includes(name), `${name} がある`);
  }

  const junkServices = serviceNames(read('junk/compose.yaml'));
  for (const name of ['go', 'python', 'rust', 'shell']) {
    assert.ok(junkServices.includes(name), `${name} がある`);
  }
  assert.ok(junkServices.length >= 12, `junk services: ${junkServices.length}`);
});

test('Compose の公開ポートは localhost に限定する', () => {
  for (const path of ['compose.yaml', 'junk/compose.yaml', 'k8s/compose.yaml']) {
    const published = [...read(path).matchAll(/^      - "((?:[\d.]+:)?\d+:\d+)"$/gm)].map((match) => match[1]);
    assert.ok(published.length > 0, `${path} に公開ポートがある`);
    for (const port of published) {
      assert.match(port, /^127\.0\.0\.1:/, `${path} の ${port}`);
    }
  }
});

test('サーバーのない API が仕様どおりに存在する', () => {
  const paths = [...read('docs/openapi.yaml').matchAll(/^  \/(\S+):$/gm)].flatMap(([, path]) =>
    path.includes('{page}') ? [1, 2, 3].map((page) => path.replace('{page}', page)) : [path],
  );
  assert.equal(paths.length, 10);
  for (const path of paths) {
    assert.equal(typeof JSON.parse(read(`api/v1/${path}`)), 'object', path);
  }

  // 3 回めくると最初のページに戻る
  let page = 'slop/1';
  for (let i = 0; i < 3; i++) page = JSON.parse(read(`api/v1/${page}`)).next.split('/api/v1/')[1];
  assert.equal(page, 'slop/1');
});

test('管理画面は 1 ファイルで完結し、スクリプトの文法が正しい', () => {
  const html = read('admin/index.html');
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/);
  const [, script] = html.match(/<script>([^]*)<\/script>/i);
  assert.doesNotThrow(() => new Script(script));
  for (const [, id] of script.matchAll(/\$\('([\w-]+)'\)/g)) {
    assert.ok(html.includes(`id="${id}"`), `#${id} がある`);
  }
});

test('公開版の監視盤は最新で、localhost へのリンクがない', () => {
  const page = read('docs/admin.html');
  assert.ok(page === build(), 'node scripts/public-panel.mjs で docs/admin.html を作り直してください');
  assert.doesNotMatch(page, /https?:\/\/localhost/);
  for (const [, script] of page.matchAll(/<script>([^]*?)<\/script>/gi)) {
    assert.doesNotThrow(() => new Script(script));
    for (const [, id] of script.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(page.includes(`id="${id}"`), `#${id} がある`);
  }
});

test('予約フォームで選べる場所は、CI の図で人間の確認を待っている場所と同じ', () => {
  const page = read('docs/reserve.html');
  const listed = [...page.matchAll(/^ {4}\['(\w+)', '.+?', '.+', .+?(, '\d{4}-\d\d-\d\d')?\],$/gm)].map(([, id, done]) => `${id} ${done ? '済み' : 'まだ'}`);
  const drawn = [...read('docs/ci.dot').matchAll(/^ {2}\{?([\w ]+?)\}? -> x3 \[check="(まだ|済み)"/gm)].flatMap(([, ids, check]) => ids.split(' ').map((id) => `${id} ${check}`));
  assert.ok(drawn.length > 0);
  assert.deepEqual(listed.sort(), drawn.sort());
  for (const [, script] of page.matchAll(/<script>([^]*?)<\/script>/gi)) assert.doesNotThrow(() => new Script(script));
});

test('必要なワークフローが存在する', () => {
  const expected = ['ci.yml', 'codeql.yml', 'compose.yml', 'lint.yml', 'policy.yml', 'report.yml'];
  for (const name of expected) {
    const path = join('.github', 'workflows', name);
    assert.ok(existsSync(join(ROOT, path)), `${name} が存在する`);
    const text = read(path);
    assert.match(text, /^name: /m);
    assert.match(text, /^jobs:/m);
  }
});
