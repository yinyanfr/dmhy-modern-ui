import { DMHYError, normalizeQuery } from 'dmhy-get-api-unofficial';
import type { DMHYQuery } from 'dmhy-get-api-unofficial';

// The library's raw query parser is private; reuse its public normalization
// after rejecting ambiguous encoding/duplicates at the host boundary.
export function parseQuery(url: string) {
  const raw = url.split('?').slice(1).join('?');
  const query: Record<string, string> = Object.create(null);
  try {
    for (const pair of raw.split('&')) {
      if (!pair) continue;
      const split = pair.indexOf('=');
      const key = decodeURIComponent(
        (split < 0 ? pair : pair.slice(0, split)).replace(/\+/g, ' '),
      );
      const value = decodeURIComponent(
        (split < 0 ? '' : pair.slice(split + 1)).replace(/\+/g, ' '),
      );
      if (Object.hasOwn(query, key)) throw new Error('duplicate');
      query[key] = value;
    }
    // React Router adds this only to its own single-fetch requests.
    if (new URL(url, 'http://localhost').pathname.endsWith('.data'))
      delete query._routes;
    return normalizeQuery(query as DMHYQuery);
  } catch {
    throw new DMHYError('INVALID_QUERY', '查询参数格式或范围无效');
  }
}
