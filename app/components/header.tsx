import { useMounted } from '@mantine/hooks';
import { useMantineColorScheme } from '@mantine/core';
import { Link } from 'react-router';

export function Header() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const mounted = useMounted();
  return (
    <header className="header">
      <Link to="/" className="brand">
        <img src="/android-chrome-192x192.png" alt="" width="32" height="32" />
        冻鳗花园
      </Link>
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
    </header>
  );
}
