import { useEffect, useRef, useState } from 'react';
import { elapsedMs, readTimerHidden, stopwatch, writeTimerHidden } from '../timing';

// Count-up stopwatch for practice. It never blocks or submits. It starts when the question is shown
// (the parent gives it a key per question, so it resets for each one) and can be hidden.
export function PracticeTimer({ targetMinutes }: { targetMinutes: number }) {
  const [startedAt] = useState(() => Date.now());
  const [hidden, setHidden] = useState(() => readTimerHidden());
  const [now, setNow] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');
  const announcedOver = useRef(false);

  useEffect(() => {
    if (hidden) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [hidden]);

  const view = stopwatch(elapsedMs(startedAt, now), targetMinutes);

  // Going over is announced once, not on every second.
  useEffect(() => {
    if (view.over && !announcedOver.current) {
      announcedOver.current = true;
      setAnnouncement(`Past the ${targetMinutes} minute target`);
    }
  }, [view.over, targetMinutes]);

  function toggle(nextHidden: boolean) {
    writeTimerHidden(nextHidden);
    setHidden(nextHidden);
  }

  return (
    <div className={`practice-timer ${view.over && !hidden ? 'over' : ''}`}>
      {hidden ? (
        <button type="button" className="link" aria-expanded={false} onClick={() => toggle(false)}>
          Show timer
        </button>
      ) : (
        <>
          <span>Target {targetMinutes} min</span>
          <span role="timer" aria-label="Elapsed time" className="stopwatch">{view.elapsed}</span>
          {view.overBy && <span className="over-label">Over target by {view.overBy}</span>}
          <button type="button" className="link" aria-expanded={true} onClick={() => toggle(true)}>
            Hide timer
          </button>
        </>
      )}
      <div role="status" aria-live="polite" className="visually-hidden">{announcement}</div>
    </div>
  );
}
