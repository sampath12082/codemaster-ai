import { TABS, tabForRoute } from '../tabs';

const ICONS: Record<string, string> = { library: '☰', tracks: '⇢', progress: '◔', interview: '✎' };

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
          <span className="tab-icon" aria-hidden="true">{ICONS[tab.id]}</span>
          <span>{tab.label}</span>
        </a>
      ))}
    </nav>
  );
}
