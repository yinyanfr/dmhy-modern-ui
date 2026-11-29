import { useState } from 'react';
import { useMounted } from '@mantine/hooks';
import { Alert, useMantineColorScheme } from '@mantine/core';
import {
  data,
  Form,
  Link,
  isRouteErrorResponse,
  useLoaderData,
  useLocation,
  useNavigation,
  useRevalidator,
  useRouteError,
} from 'react-router';
import type {
  DMHYItem,
  NormalizedQuery,
  SearchOption,
} from 'dmhy-get-api-unofficial';
import type { Route } from './+types/home';
import { hostContext } from '../context';
import { parseQuery } from '../../server/query.ts';
import { publicError } from '../../server/errors.ts';
import {
  bytes,
  date,
  queryHref,
  safeMagnet,
  sortedItems,
} from '../lib/display.ts';
import type { LocalSort } from '../lib/display.ts';
import { Icon } from '../components/icon';

export async function loader({ request, context }: Route.LoaderArgs) {
  const { client, requestId } = context.get(hostContext);
  try {
    const query = parseQuery(request.url);
    const [result, options] = await Promise.all([
      client.getList(query, { signal: request.signal }),
      client.getOptions(),
    ]);
    return data(
      { query, result, options },
      { headers: { 'Cache-Control': 'no-store' } },
    );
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

function ThemeToggle() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const mounted = useMounted();
  return (
    <label className="theme-toggle" title="切换浅色、深色或跟随系统">
      <span aria-hidden="true" className="theme-scenery">
        ☀ <span>☾</span>
      </span>
      <select
        aria-label="主题"
        value={mounted ? colorScheme : 'auto'}
        onChange={(event) =>
          setColorScheme(event.target.value as 'auto' | 'dark' | 'light')
        }
      >
        <option value="auto">跟随系统</option>
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </label>
  );
}
function Header() {
  return (
    <header className="header">
      <Link to="/" className="brand">
        <img src="/android-chrome-192x192.png" alt="" width="32" height="32" />
        冻鳗花园
      </Link>
      <ThemeToggle />
    </header>
  );
}
function OptionSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: SearchOption[];
}) {
  const hasValue = options.some((item) => item.value === value);
  return (
    <label>
      {label}：
      <select name={name} defaultValue={value}>
        {!options.some((item) => item.value === '0') && (
          <option value="0">全部</option>
        )}
        {!hasValue && value !== '0' && (
          <option value={value}>ID {value}</option>
        )}
        {options.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function Pager({
  query,
  disabled,
  empty,
}: {
  query: NormalizedQuery;
  disabled: boolean;
  empty: boolean;
}) {
  return (
    <nav className="pager" aria-label="分页">
      <Link
        aria-disabled={disabled || query.page <= 1}
        to={queryHref(query, { page: Math.max(1, query.page - 1) })}
      >
        上一页
      </Link>
      <span>第 {query.page} 页</span>
      <Link
        aria-disabled={disabled || query.page >= 1000 || empty}
        to={queryHref(query, { page: Math.min(1000, query.page + 1) })}
      >
        尝试下一页
      </Link>
      <Form method="get" className="jump">
        {Object.entries(query)
          .filter(([key]) => key !== 'page')
          .map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
        <label>
          跳至{' '}
          <input
            aria-label="跳转页码"
            name="page"
            type="number"
            min="1"
            max="1000"
            required
            defaultValue={query.page}
            key={query.page}
          />
        </label>
        <button disabled={disabled}>跳转</button>
      </Form>
    </nav>
  );
}
function Results({
  items,
  query,
  busy,
  refresh,
}: {
  items: DMHYItem[];
  query: NormalizedQuery;
  busy: boolean;
  refresh: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<LocalSort>('upstream');
  const [message, setMessage] = useState('');
  const [manualLinks, setManualLinks] = useState('');
  const selectable = items.filter((item) => safeMagnet(item.magnet));
  async function copy(values: string[]) {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(values.join('\n'));
      setManualLinks('');
      setMessage(`已复制 ${values.length} 条磁力链接`);
    } catch {
      setManualLinks(values.join('\n'));
      setMessage(
        '复制失败，请使用 HTTPS 并允许剪贴板权限，或手动复制磁力链接。',
      );
    }
  }
  function changeSort(key: 'size' | 'time') {
    setSort((previous) =>
      previous === `${key}-desc` ? `${key}-asc` : `${key}-desc`,
    );
  }
  function toggle(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  return (
    <>
      <div className="toolbar">
        <h1>最新资源</h1>
        <div className="list-controls">
          <button
            onClick={() =>
              setSelected(new Set(selectable.map((item) => item.id)))
            }
          >
            全选
          </button>
          <button
            onClick={() =>
              setSelected(
                new Set(
                  selectable
                    .filter((item) => !selected.has(item.id))
                    .map((item) => item.id),
                ),
              )
            }
          >
            反选
          </button>
          <button
            className={selected.size ? 'copy-selected' : 'visually-hidden'}
            disabled={!selected.size}
            onClick={() =>
              void copy(
                selectable
                  .filter((item) => selected.has(item.id))
                  .map((item) => item.magnet!),
              )
            }
          >
            复制已选（{selected.size}）
          </button>
          <button
            onClick={() => changeSort('size')}
            aria-label={`大小排序${sort === 'size-desc' ? '：降序' : sort === 'size-asc' ? '：升序' : ''}`}
          >
            大小{' '}
            <span className="sort-arrow">
              {sort.startsWith('size')
                ? sort.endsWith('desc')
                  ? '▾'
                  : '▴'
                : ''}
            </span>
          </button>
          <button
            onClick={() => changeSort('time')}
            aria-label={`时间排序${sort === 'time-desc' ? '：降序' : sort === 'time-asc' ? '：升序' : ''}`}
          >
            时间{' '}
            <span className="sort-arrow">
              {sort.startsWith('time')
                ? sort.endsWith('desc')
                  ? '▾'
                  : '▴'
                : ''}
            </span>
          </button>
          {sort !== 'upstream' && (
            <button
              className="restore-sort"
              onClick={() => setSort('upstream')}
            >
              原序
            </button>
          )}
          <button
            disabled={busy}
            onClick={refresh}
            aria-label="刷新"
            title="刷新（读取共享缓存）"
          >
            <Icon name="refresh" />
            <span className="desktop-only">刷新</span>
          </button>
        </div>
      </div>
      <p role="status" className={message ? 'copy-status' : 'visually-hidden'}>
        {message}
      </p>
      {manualLinks && (
        <details className="manual-links" open>
          <summary>查看链接</summary>
          <textarea
            aria-label="磁力链接"
            readOnly
            value={manualLinks}
            onFocus={(event) => event.target.select()}
          />
        </details>
      )}
      <div className="results">
        {sortedItems(items, sort).map((item) => {
          const magnet = safeMagnet(item.magnet);
          return (
            <article className="item" key={item.id}>
              <input
                aria-label={`选择 ${item.title}`}
                type="checkbox"
                checked={selected.has(item.id)}
                disabled={!magnet}
                onChange={() => toggle(item.id)}
              />
              <div className="item-main">
                <div className="item-heading">
                  <span className="category-slot">
                    {item.category &&
                      (item.categoryId ? (
                        <Link
                          className="category-tag"
                          to={queryHref(query, {
                            sort_id: item.categoryId,
                            page: 1,
                          })}
                        >
                          {item.category}
                        </Link>
                      ) : (
                        <span className="category-tag">{item.category}</span>
                      ))}
                  </span>
                  {item.group &&
                    (item.groupId ? (
                      <Link
                        className="group-tag"
                        to={queryHref(query, {
                          team_id: item.groupId,
                          page: 1,
                        })}
                      >
                        {item.group}
                      </Link>
                    ) : (
                      <span className="group-tag">{item.group}</span>
                    ))}
                  <a
                    className="title"
                    href={`https://share.dmhy.org/topics/view/${encodeURIComponent(item.id)}.html`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.title}
                  </a>
                </div>
                <div className="metadata">
                  <span>
                    <Icon name="file" />
                    {bytes(item.size)}
                  </span>
                  <time dateTime={item.time} title="UTC+8">
                    <Icon name="clock" />
                    {date(item.time)}
                  </time>
                  <span
                    className="counts desktop-only"
                    title="做种 / 下载 / 完成"
                  >
                    ↑ {item.seeder ?? '—'} · ↓ {item.leecher ?? '—'} · ✓{' '}
                    {item.completed ?? '—'}
                  </span>
                  {item.uploader &&
                    (item.uploaderId ? (
                      <Link
                        className="uploader desktop-only"
                        to={queryHref(query, {
                          user_id: item.uploaderId,
                          page: 1,
                        })}
                      >
                        <Icon name="user" />
                        {item.uploader}
                      </Link>
                    ) : (
                      <span className="desktop-only">{item.uploader}</span>
                    ))}
                </div>
              </div>
              <div className="item-actions">
                {magnet ? (
                  <>
                    <a
                      className="desktop-only"
                      href={magnet}
                      aria-label="打开磁力"
                      title="打开磁力"
                    >
                      <Icon name="download" />
                    </a>
                    <button
                      aria-label="复制"
                      title="复制链接"
                      onClick={() => void copy([magnet])}
                    >
                      <Icon name="share" />
                      <span className="mobile-only">复制链接</span>
                    </button>
                  </>
                ) : (
                  <span>无磁力</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
export default function Home() {
  const { query, result, options } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const location = useLocation();
  const busy = navigation.state !== 'idle' || revalidator.state !== 'idle';
  return (
    <div className="page" aria-busy={busy}>
      <Header />
      <main className="shell">
        <Form
          method="get"
          key={location.search}
          className="search"
          role="search"
        >
          <div className="keyword">
            <Icon name="search" />
            <input
              aria-label="关键词"
              name="keyword"
              defaultValue={query.keyword}
              placeholder="搜索关键词"
            />
            <button
              className="search-submit"
              type="submit"
              disabled={busy}
              aria-label="搜索"
            >
              <Icon name="search" />
            </button>
          </div>
          <div className="filters">
            <OptionSelect
              name="sort_id"
              label="分类"
              value={query.sort_id}
              options={options.data.categories}
            />
            <OptionSelect
              name="team_id"
              label="联盟"
              value={query.team_id}
              options={options.data.groups}
            />
            {query.user_id !== '0' && (
              <label className="uploader-filter">
                上传者：
                <input
                  name="user_id"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  defaultValue={query.user_id === '0' ? '' : query.user_id}
                  placeholder="全部"
                />
              </label>
            )}
            <label>
              顺序：
              <select name="order" defaultValue={query.order}>
                {options.data.orders.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <Link className="reset" to="/" aria-label="重置">
              <Icon name="refresh" />
              全部重置
            </Link>
          </div>
        </Form>
        <section className="results-panel" aria-label="资源列表">
          {result.meta.stale && (
            <Alert color="yellow" title="正在显示旧数据" role="status">
              上游暂不可用，当前为缓存结果，请留意抓取时间。
            </Alert>
          )}
          {busy && <p role="status">正在加载，请稍候…</p>}
          <Results
            key={`${location.search}:${result.meta.fetchedAt}`}
            items={result.data}
            query={query}
            busy={busy}
            refresh={() => void revalidator.revalidate()}
          />
          {!result.data.length && (
            <Alert title="没有找到结果">
              试试更短的关键词，或清空筛选条件。
            </Alert>
          )}
          <Pager query={query} disabled={busy} empty={!result.data.length} />
          <p className="freshness">
            抓取于 {date(result.meta.fetchedAt)} UTC+8 · {result.data.length} 条
            · 缓存十分钟，刷新不强制抓取
          </p>
        </section>
      </main>
      <footer>
        本网站仅使用动漫花园数据，与动漫花园没有任何关联。{' '}
        <a href="https://share.dmhy.org/" rel="noreferrer">
          动漫花园
        </a>
        <p>
          搜索选项为 {options.meta.snapshot}{' '}
          静态快照，可能不完整；支持快照外合法 ID。没有总页数，下一页可能为空。
        </p>
      </footer>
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
        <h1>{failure?.status === 400 ? '查询无效' : '暂时无法加载'}</h1>
        <p>{failure?.data?.message ?? '服务暂不可用，请稍后手动重试。'}</p>
        {failure?.data?.requestId && (
          <small>请求编号：{failure.data.requestId}</small>
        )}
        <p>
          <Link to="/">清空条件，返回首页</Link>
        </p>
      </main>
    </div>
  );
}
