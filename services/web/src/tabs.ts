// The bottom tab bar on a phone: four places the learner goes to most. The top menu keeps every link.

export interface Tab {
  id: 'library' | 'tracks' | 'progress' | 'interview';
  label: string;
  href: string;
}

export const TABS: Tab[] = [
  { id: 'library', label: 'Library', href: '#/library' },
  { id: 'tracks', label: 'Tracks', href: '#/tracks' },
  { id: 'progress', label: 'Progress', href: '#/progress' },
  { id: 'interview', label: 'Interview', href: '#/interview' },
];

/** The tab a route belongs to, or null when none does. */
export function tabForRoute(route: string): Tab['id'] | null {
  switch (route) {
    case 'library':
      return 'library';
    case 'tracks':
    case 'track':
      return 'tracks';
    case 'progress':
    case 'review':
      return 'progress';
    case 'interview':
    case 'resume':
      return 'interview';
    default:
      return null;
  }
}

/**
 * The bar shows on the pages a learner browses from. It is left off the practice page, which has its own Run and
 * Submit bar at the bottom, and off the sign-in pages.
 */
export function showsTabBar(route: string, signedIn: boolean): boolean {
  return signedIn && tabForRoute(route) !== null;
}
