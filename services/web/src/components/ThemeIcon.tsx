import { Icon } from './Icon';

/** Sun when dark mode is on (pressing the button brings the light back), moon when it is off. Decorative: the button has a label. */
export function ThemeIcon({ dark }: { dark: boolean }) {
  return <Icon name={dark ? 'sun' : 'moon'} size={22} />;
}
