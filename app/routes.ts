import { index, route } from '@react-router/dev/routes';

export default [index('routes/home.tsx'), route('*', 'routes/not-found.tsx')];
