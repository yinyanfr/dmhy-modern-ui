import { index, route } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('topics/:slug', 'routes/topic.tsx'),
  route('*', 'routes/not-found.tsx'),
];
