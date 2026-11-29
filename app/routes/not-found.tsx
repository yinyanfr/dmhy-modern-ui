import { data, Link } from 'react-router';

export function loader() {
  throw data('页面不存在', { status: 404 });
}
export function ErrorBoundary() {
  return (
    <main className="shell">
      <h1>404 · 页面不存在</h1>
      <Link to="/">返回首页</Link>
    </main>
  );
}
export default ErrorBoundary;
