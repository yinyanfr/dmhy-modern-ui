import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function releaseVersion(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)
  )
    throw new Error('Release version must be a stable x.y.z version');
  return value;
}

export function releaseSection(changelog: string, version: string): string {
  releaseVersion(version);
  const lines = changelog.split(/\r?\n/);
  const heading = `## [${version}]`;
  const matches = lines.flatMap((line, index) =>
    line === heading || line.startsWith(`${heading} `) ? [index] : [],
  );
  if (matches.length !== 1)
    throw new Error(`CHANGELOG.md must contain exactly one ${heading} section`);
  const start = matches[0] + 1;
  const next = lines.findIndex(
    (line, index) => index >= start && line.startsWith('## '),
  );
  const body = lines
    .slice(start, next < 0 ? undefined : next)
    .join('\n')
    .trim();
  if (!body) throw new Error(`CHANGELOG.md section ${version} is empty`);
  return body;
}

export function releaseImage(repository: string): string {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository))
    throw new Error('Invalid GitHub repository');
  return `ghcr.io/${repository.toLowerCase()}`;
}

export function shouldPublish({
  version,
  previousVersion,
  hasRelease,
  manual = false,
}: {
  version: string;
  previousVersion?: string;
  hasRelease: boolean;
  manual?: boolean;
}): boolean {
  releaseVersion(version);
  if (hasRelease) return false;
  // Bootstrap the already committed 2.0.0 once; later unchanged versions do
  // not publish. A manual main-branch run can retry an incomplete release.
  return manual || version === '2.0.0' || previousVersion !== version;
}

export function releaseNotes(
  changelog: string,
  version: string,
  repository: string,
): string {
  const body = releaseSection(changelog, version);
  const image = `${releaseImage(repository)}:${version}`;
  return `${body}\n\n### 容器镜像\n\n- 镜像：\`${image}\`\n- 架构：\`linux/amd64\`、\`linux/arm64\`（Docker 自动选择宿主架构）。\n- 部署与完整环境变量示例见 [部署文档](https://github.com/${repository}/blob/v${version}/docs/deployment.md)。\n\n\`\`\`sh\ndocker pull ${image}\n\`\`\`\n`;
}

export function releaseExistsFromResponse(
  exitCode: number | null,
  response: string,
): boolean {
  const status = response.match(/^HTTP\/[\d.]+\s+(\d+)/m)?.[1];
  if (exitCode === 0 && status === '200') {
    // A draft is not a completed release. Fail rather than silently skipping
    // it or rebuilding an image behind an existing draft.
    const separator = response.search(/\r?\n\r?\n/);
    if (separator < 0) throw new Error('Missing GitHub Release response body');
    const body = JSON.parse(response.slice(separator).trim());
    if (body.draft)
      throw new Error('Resolve existing draft release before retrying');
    return true;
  }
  if (status === '404') return false;
  throw new Error('Unable to check GitHub Release; refusing to publish');
}

function existingRelease(repository: string, tag: string): boolean {
  const result = spawnSync(
    'gh',
    ['api', `repos/${repository}/releases/tags/${tag}`, '--include'],
    { encoding: 'utf8' },
  );
  if (result.error) throw result.error;
  return releaseExistsFromResponse(result.status, result.stdout);
}

async function main() {
  const version = releaseVersion(
    JSON.parse(readFileSync('package.json', 'utf8')).version,
  );
  const repository = process.env.GITHUB_REPOSITORY ?? '';
  const image = releaseImage(repository);
  const changelog = readFileSync('CHANGELOG.md', 'utf8');
  if (process.argv[2] === 'notes') {
    process.stdout.write(releaseNotes(changelog, version, repository));
    return;
  }
  if (process.argv[2] !== 'plan') throw new Error('Expected plan or notes');
  if (process.env.GITHUB_REF !== 'refs/heads/main')
    throw new Error('Releases can only run on main');
  const before = process.env.RELEASE_BEFORE;
  let previousVersion: string | undefined;
  if (before && !/^0+$/.test(before)) {
    if (!/^[a-f0-9]{40}$/.test(before))
      throw new Error('Invalid before commit');
    previousVersion = JSON.parse(
      execFileSync('git', ['show', `${before}:package.json`], {
        encoding: 'utf8',
      }),
    ).version;
    if (typeof previousVersion !== 'string')
      throw new Error('Missing previous version');
  }
  const tag = `v${version}`;
  const publish = shouldPublish({
    version,
    previousVersion,
    hasRelease: existingRelease(repository, tag),
    manual: process.env.GITHUB_EVENT_NAME === 'workflow_dispatch',
  });
  if (publish) {
    // Fail before building or pushing anything if release notes are absent.
    releaseSection(changelog, version);
    const existingTag = spawnSync(
      'git',
      ['rev-parse', '--verify', `refs/tags/${tag}^{commit}`],
      { encoding: 'utf8' },
    );
    if (
      existingTag.status === 0 &&
      existingTag.stdout.trim() !== process.env.GITHUB_SHA
    )
      throw new Error(`Tag ${tag} already points to another commit`);
  }
  const output = process.env.GITHUB_OUTPUT;
  if (!output) throw new Error('Missing GITHUB_OUTPUT');
  appendFileSync(
    output,
    `publish=${publish}\nversion=${version}\ntag=${tag}\nimage=${image}\n`,
  );
  console.log(publish ? `Preparing ${tag}` : `No release needed for ${tag}`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
