import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  releaseImage,
  releaseExistsFromResponse,
  releaseNotes,
  releaseSection,
  releaseVersion,
  shouldPublish,
} from '../scripts/release.ts';

describe('release planning', () => {
  it.each([
    ['2.0.0', '2.0.0', false, false, true],
    ['2.0.0', '1.0.0', false, false, true],
    ['2.0.0', '2.0.0', true, false, false],
    ['2.0.1', '2.0.0', false, false, true],
    ['2.0.1', '2.0.1', false, false, false],
    ['2.0.1', '2.0.1', false, true, true],
    ['2.0.1', '2.0.0', true, true, false],
    ['3.0.0', undefined, false, false, true],
  ])(
    'plans version=%s previous=%s existing=%s manual=%s as publish=%s',
    (version, previousVersion, hasRelease, manual, expected) => {
      expect(
        shouldPublish({ version, previousVersion, hasRelease, manual }),
      ).toBe(expected);
    },
  );
  it.each([
    '',
    'v2.0.0',
    '02.0.0',
    '2.0',
    '2.0.0-rc.1',
    '2.0.0+build',
    '2.0.0\nbad',
  ])('rejects unsafe or unsupported version %s', (version) =>
    expect(() => releaseVersion(version)).toThrow(),
  );
  it('validates and normalizes the image repository', () => {
    expect(releaseImage('Owner/Project')).toBe('ghcr.io/owner/project');
    expect(() => releaseImage('owner/project/extra')).toThrow();
    expect(() => releaseImage('owner/project\ninjected=value')).toThrow();
  });
  it('distinguishes a published release from a missing release', () => {
    expect(
      releaseExistsFromResponse(
        0,
        'HTTP/2.0 200 OK\r\nContent-Type: application/json\r\n\r\n{"draft":false}',
      ),
    ).toBe(true);
    expect(
      releaseExistsFromResponse(
        1,
        'HTTP/2.0 404 Not Found\n\n{"message":"Not Found"}',
      ),
    ).toBe(false);
  });
  it.each([
    [0, 'HTTP/2.0 200 OK\n\n{"draft":true}'],
    [0, 'HTTP/2.0 200 OK\n\nnot-json'],
    [0, 'HTTP/2.0 200 OK'],
    [1, 'HTTP/2.0 401 Unauthorized\n\n{}'],
    [1, 'HTTP/2.0 500 Internal Server Error\n\n{}'],
    [null, ''],
  ] as const)(
    'fails closed for incomplete or failed GitHub lookup %#',
    (exitCode, response) => {
      expect(() => releaseExistsFromResponse(exitCode, response)).toThrow();
    },
  );
});

describe('changelog release notes', () => {
  const changelog =
    '# 更新日志\n\n## [Unreleased]\n\nNot released\n\n## [2.0.1] - 2026-12-01\n\n### 修复\n\n- Fixed a bug.\n\n## [2.0.0] - 2026-11-29\n\nOlder release.\n';
  it('extracts just the matching version and retains detailed subsections', () => {
    expect(releaseSection(changelog, '2.0.1')).toBe(
      '### 修复\n\n- Fixed a bug.',
    );
    expect(releaseSection(changelog.replaceAll('\n', '\r\n'), '2.0.0')).toBe(
      'Older release.',
    );
  });
  it('rejects missing, duplicate or empty sections', () => {
    expect(() => releaseSection(changelog, '3.0.0')).toThrow();
    expect(() =>
      releaseSection(changelog + '\n## [2.0.1]\nDuplicate\n', '2.0.1'),
    ).toThrow();
    expect(() =>
      releaseSection('## [2.0.1]\n\n## [2.0.0]\nOld\n', '2.0.1'),
    ).toThrow();
  });
  it('includes the versioned multi-platform image and tagged deployment docs', () => {
    const notes = releaseNotes(changelog, '2.0.1', 'Owner/Project');
    expect(notes).toContain('### 修复');
    expect(notes).not.toContain('Not released');
    expect(notes).not.toContain('Older release');
    expect(notes).toContain('ghcr.io/owner/project:2.0.1');
    expect(notes).toContain('linux/amd64');
    expect(notes).toContain('linux/arm64');
    expect(notes).toContain('/blob/v2.0.1/docs/deployment.md');
  });
  it('has detailed release notes for the actual package version', () => {
    const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
    const notes = releaseNotes(
      readFileSync('CHANGELOG.md', 'utf8'),
      version,
      'yinyanfr/dmhy-modern-ui',
    );
    expect(notes).toContain('### 新增');
    expect(notes).toContain('### 修复');
    expect(notes).toContain('### 变更');
    expect(notes).toContain(`ghcr.io/yinyanfr/dmhy-modern-ui:${version}`);
    expect(notes).toContain(`/blob/v${version}/docs/deployment.md`);
  });
});
