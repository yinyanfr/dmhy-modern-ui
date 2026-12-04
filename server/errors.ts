import { DMHYError } from 'dmhy-get-api-unofficial';

const statuses = {
  INVALID_QUERY: 400,
  TOPIC_NOT_FOUND: 404,
  NETWORK_ERROR: 502,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_STATUS: 502,
  UPSTREAM_BLOCKED: 502,
  RESPONSE_TOO_LARGE: 502,
  PARSE_ERROR: 502,
  OVERLOADED: 503,
  COOLDOWN: 503,
  ABORTED: 499,
  CLOSED: 503,
};
export function publicError(error: unknown) {
  const known = error instanceof DMHYError;
  const code = known ? error.code : 'INTERNAL_ERROR';
  return {
    status: known ? statuses[error.code] : 500,
    error: {
      code,
      message:
        code === 'INVALID_QUERY'
          ? '查询参数格式或范围无效'
          : code === 'TOPIC_NOT_FOUND'
            ? '资源不存在或已被删除。'
            : '数据暂时不可用，请稍后手动重试。',
    },
    retryAfter:
      known && error.retryAfterMs !== undefined
        ? String(Math.max(1, Math.ceil(error.retryAfterMs / 1000)))
        : undefined,
  };
}
