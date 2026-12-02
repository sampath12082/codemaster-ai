import { TABS, tabForRoute } from '../tabs';
import { Icon, type IconName } from './Icon';

const ICONS: Record<string, IconName> = { library: 'library', tracks: 'tracks', progress: 'progress', interview: 'interview' };

/** The bottom tab bar for phones. The stylesheet hides it above 640 px, so it is not in the page there. */
export function TabBar({ route }: { route: string }) {
  const current = tabForRoute(route);
  return (
    <nav className="tabbar" aria-label="Quick links">
      {TABS.map((tab) => (
        <a
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === current ? 'page' : undefined}
          className={tab.id === current ? 'active' : undefined}
        >
          <span className="tab-icon" aria-hidden="true"><Icon name={ICONS[tab.id]} size={22} /></span>
          <span>{tab.label}</span>
        </a>
      ))}
    </nav>
  );
}
