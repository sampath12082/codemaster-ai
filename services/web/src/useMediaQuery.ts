import { useEffect, useState } from 'react';

/** True while the media query matches, and follows it as the window changes. False where matchMedia is missing. */
export function useMediaQuery(query: string): boolean {
  const read = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** The width at which the page switches to the phone layout (tab bar, filters in a sheet). Keep in step with the styles. */
export const PHONE_QUERY = '(max-width: 640px)';
