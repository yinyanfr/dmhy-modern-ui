import { useState } from 'react';
import {
  data,
  Link,
  isRouteErrorResponse,
  useLoaderData,
  useLocation,
  useNavigate,
  useRouteError,
} from 'react-router';
import type { Route } from './+types/topic';
import { hostContext } from '../context';
import { publicError } from '../../server/errors.ts';
import { Header } from '../components/header';
import { TopicContent } from '../components/topic-content';
import { bytes, date, safeMagnet } from '../lib/display';
import { useHydrated } from '../lib/use-hydrated';

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const { client, requestId } = context.get(hostContext);
  try {
    const result = await client.getTopic(params.slug, {
      signal: request.signal,
    });
    return data({ result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const failure = publicError(error);
    throw data(
      { ...failure.error, requestId },
      {
        status: failure.status,
        headers: {
          'Cache-Control': 'no-store',
          ...(failure.retryAfter ? { 'Retry-After': failure.retryAfter } : {}),
        },
      },
    );
  }
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return {
    'Cache-Control': 'no-store',
    ...(loaderHeaders.has('Retry-After')
      ? { 'Retry-After': loaderHeaders.get('Retry-After')! }
      : {}),
  };
}

function BackLink() {
  const location = useLocation();
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const from = hydrated ? location.state?.fromList : undefined;
  const fromList =
    typeof from === 'string' && (from === '/' || from.startsWith('/?'));
  return (
    <Link
      to={fromList ? from : '/'}
      onClick={(event) => {
        if (
          fromList &&
          event.button === 0 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          void navigate(-1);
        }
      }}
    >
      ← 返回列表
    </Link>
  );
}

export default function Topic() {
  const { result } = useLoaderData<typeof loader>();
  const topic = result.data;
  const magnet = safeMagnet(topic.magnet);
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      if (!magnet || !navigator.clipboard) throw new Error('Unavailable');
      await navigator.clipboard.writeText(magnet);
      setMessage('已复制磁力链接');
    } catch {
      setMessage('复制失败，请从下方手动复制磁力链接。');
    }
  }
  return (
    <div className="page">
      <Header />
      <main className="shell">
        <nav className="topic-nav" aria-label="详情导航">
          <BackLink />
        </nav>
        <article className="topic-panel">
          {result.meta.stale && (
            <p role="status">正在显示旧数据：上游暂不可用，请留意抓取时间。</p>
          )}
          <h1>{topic.title}</h1>
          <dl className="topic-meta">
            <dt>分类</dt>
            <dd>{topic.category ?? '未知'}</dd>
            <dt>发布组</dt>
            <dd>{topic.group ?? '未知'}</dd>
            <dt>发布人</dt>
            <dd>{topic.uploader ?? '未知'}</dd>
            <dt>发布时间</dt>
            <dd>
              <time dateTime={topic.time}>{date(topic.time)} UTC+8</time>
            </dd>
            <dt>文件大小</dt>
            <dd>{bytes(topic.size)}</dd>
          </dl>
          <div className="topic-actions">
            {magnet ? (
              <>
                <a href={magnet}>打开磁力</a>
                <button onClick={() => void copy()}>复制磁力链接</button>
              </>
            ) : (
              <span>暂无磁力链接</span>
            )}
            <a href={topic.url} target="_blank" rel="noopener noreferrer">
              查看原站
            </a>
            {topic.torrent && (
              <a
                href={topic.torrent.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                种子下载（
                {topic.torrent.access === 'members-only'
                  ? '会员专用'
                  : '访问权限未知'}
                ）
              </a>
            )}
          </div>
          {topic.torrent && (
            <p className="freshness">
              种子链接由原站提供，未验证可访问性；本站不代理下载或绕过访问限制。
            </p>
          )}
          <p role="status">{message}</p>
          {magnet && (
            <details>
              <summary>查看磁力链接</summary>
              <textarea
                aria-label="磁力链接"
                readOnly
                value={magnet}
                onFocus={(event) => event.target.select()}
              />
            </details>
          )}
          {topic.infoHash && (
            <p className="topic-hash">BTIH：{topic.infoHash}</p>
          )}
          <section className="topic-description" aria-label="资源简介">
            <h2>简介</h2>
            {topic.description.length ? (
              <TopicContent nodes={topic.description} />
            ) : (
              <p>暂无简介。</p>
            )}
          </section>
          <section aria-label="文件列表">
            <h2>文件列表</h2>
            {topic.filesUnavailableReason === 'missing-name' ? (
              <p>
                文件信息不完整：原站部分文件或目录缺少名称，暂无法显示文件列表。
              </p>
            ) : topic.files === undefined ? (
              <p>原站未提供文件列表。</p>
            ) : topic.files.length === 0 ? (
              <p>文件列表为空。</p>
            ) : (
              <ul className="topic-files">
                {topic.files.map((file, index) => (
                  <li key={index}>
                    <span>{file.path}</span>
                    <span>{bytes(file.size)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="freshness">
            抓取于 {date(result.meta.fetchedAt)} UTC+8 · 缓存十分钟
          </p>
        </article>
      </main>
    </div>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const failure = isRouteErrorResponse(error) ? error : undefined;
  return (
    <div className="page">
      <Header />
      <main className="shell error">
        <BackLink />
        <h1>
          {failure?.status === 404
            ? '资源不存在'
            : failure?.status === 400
              ? '资源地址无效'
              : '暂时无法加载'}
        </h1>
        <p>{failure?.data?.message ?? '服务暂不可用，请稍后手动重试。'}</p>
        {failure?.data?.requestId && (
          <small>请求编号：{failure.data.requestId}</small>
        )}
      </main>
    </div>
  );
}
