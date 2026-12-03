import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { api, signedInEmail } from '../api';
import { countActiveFilters, distinct, EMPTY_FILTERS, filterQuestions, skillsOf, type Filters } from '../filter';
import {
  buildSections,
  fromQuery,
  isSearchShortcut,
  latestTechnology,
  loadListMode,
  loadSavedFilters,
  loadSort,
  optionCounts,
  queryOfHash,
  SORT_OPTIONS,
  sortQuestions,
  storeListMode,
  storeSavedFilters,
  storeSort,
  toQuery,
  withSaved,
  type ListMode,
  type SavedFilter,
  type SortKey,
} from '../libraryModel';
import { loadFilters, saveFilters, saveLibraryView, takeLibraryView } from '../navigation';
import { loadOnboarding, pathById, shouldOnboard } from '../paths';
import { statusOf, type ProgressMap } from '../progress';
import { preloadEditor } from '../components/Editor';
import { EmptyState } from '../components/EmptyState';
import { CardSkeletons, SkeletonRegion } from '../components/Skeleton';
import { FilterPanel, type FilterCounts } from '../components/FilterPanel';
import { LibrarySections } from '../components/LibrarySections';
import { Onboarding } from '../components/Onboarding';
import { QuestionCard } from '../components/QuestionCard';
import { whenIdle } from '../prefetch';
import { bookmarkedIn, loadSavedOnly, storeSavedOnly } from '../saved';
import { useSaved } from '../useSaved';
import { useDaily, useReview } from '../useReview';
import { Modal } from '../components/Modal';
import { PHONE_QUERY, useMediaQuery } from '../useMediaQuery';
import { LibraryHero } from '../components/Today';
import { copy } from '../copy';
import { Icon } from '../components/Icon';
import { useSummaries } from '../useSummaries';
import '../library.css';

/** Cards drawn at first, and added each time the learner reaches the end of the list (or presses the button). */
export const PAGE_SIZE = 48;

export function Library() {
  const { questions, error, stale } = useSummaries();
  const [progress, setProgress] = useState<ProgressMap>({});
  // True once the progress has loaded. The review queue and the daily challenge wait for it.
  const [progressReady, setProgressReady] = useState(false);
  // The first-run panel opens once the progress has loaded and shows there is none. `pathId` follows a choice made now.
  const [onboarding, setOnboarding] = useState(false);
  const [pathId, setPathId] = useState<string | null>(() => loadOnboarding(signedInEmail())?.path ?? null);
  // The address wins (a shared or bookmarked link), then the filters kept for this tab.
  const [initial] = useState(() => fromQuery(queryOfHash(window.location.hash)));
  const [filters, setFilters] = useState<Filters>(() => initial?.filters ?? loadFilters());
  const [sort, setSort] = useState<SortKey>(() => (initial ? initial.sort : loadSort()));
  const [mode, setMode] = useState<ListMode>(loadListMode);
  const [saved, setSaved] = useState<SavedFilter[]>(loadSavedFilters);
  // Bookmarks and notes are kept on this device. "Saved only" narrows the list to the bookmarked questions.
  const marks = useSaved();
  const [savedOnly, setSavedOnly] = useState(loadSavedOnly);
  // Coming back from a question restores the cards shown and the scroll position. A fresh visit starts at the top.
  const [restore] = useState(() => takeLibraryView());
  const [shown, setShown] = useState(() => Math.max(PAGE_SIZE, restore?.shown ?? 0));
  const restored = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  // On a phone the filters sit in a sheet that slides up, so the first screen shows questions, not five dropdowns.
  const phone = useMediaQuery(PHONE_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Widening the window past the phone layout closes the sheet, so it does not reappear on the way back.
  useEffect(() => {
    if (!phone) setSheetOpen(false);
  }, [phone]);

  // Filters and sort are kept for the tab and written into the address, so the page can be shared or bookmarked.
  // replaceState does not add history entries and does not fire hashchange.
  useEffect(() => {
    saveFilters(filters);
    const query = toQuery(filters, sort);
    window.history.replaceState(window.history.state, '', `#/library${query ? `?${query}` : ''}`);
  }, [filters, sort]);

  // Completion marks are an extra: the library still works if they cannot be loaded.
  useEffect(() => {
    api
      .progress()
      .then((d) => {
        const loaded = d.questions ?? {};
        setProgress(loaded);
        setProgressReady(true);
        // Coming back from a question is not a first run: the panel stays closed so the scroll position holds.
        if (!restore && shouldOnboard(loadOnboarding(signedInEmail()), loaded)) setOnboarding(true);
      })
      .catch(() => {});
  }, []);

  // The editor is the largest chunk a learner will need next. Fetch it when the list has settled.
  useEffect(() => {
    if (!questions) return;
    return whenIdle(preloadEditor);
  }, [questions]);

  // "/" jumps to the search box, as long as the learner is not typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isSearchShortcut(e) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      searchBox.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const visible = useMemo(
    () => {
      if (!questions) return [];
      const sorted = sortQuestions(filterQuestions(questions, filters, progress), sort, progress);
      return savedOnly ? bookmarkedIn(sorted, marks.saved) : sorted;
    },
    [questions, filters, progress, sort, savedOnly, marks.saved],
  );
  const drawn = visible.slice(0, shown);
  const more = visible.length - drawn.length;

  // Counts on every option, given the other filters. Five passes over the list: a few milliseconds for 350 questions.
  const counts = useMemo<FilterCounts | undefined>(() => {
    if (!questions) return undefined;
    const of = (which: keyof FilterCounts) => optionCounts(questions, filters, progress, which);
    return { technology: of('technology'), difficulty: of('difficulty'), format: of('format'), status: of('status'), skill: of('skill') };
  }, [questions, filters, progress]);

  const solvedCount = useMemo(() => (questions ?? []).filter((q) => statusOf(progress, q.id) === 'solved').length, [questions, progress]);
  const review = useReview(questions, progress, progressReady);
  const daily = useDaily(questions, progress, progressReady);

  // The sections at the top show on the plain library only: a search or filter shows just the results.
  const sections = useMemo(() => {
    if (!questions || active || savedOnly) return null;
    const pathTech = pathById(pathId)?.technology ?? null;
    return buildSections(questions, progress, pathTech ?? latestTechnology(questions, progress));
  }, [questions, progress, active, savedOnly, pathId]);

  // A changed filter or search starts again from the first page.
  const changeFilters = useCallback((next: Filters) => {
    setFilters(next);
    setShown(PAGE_SIZE);
  }, []);

  function changeSort(next: SortKey) {
    setSort(next);
    storeSort(next);
    setShown(PAGE_SIZE);
  }

  function changeSavedOnly(on: boolean) {
    setSavedOnly(on);
    storeSavedOnly(on);
    setShown(PAGE_SIZE);
  }

  function changeMode(next: ListMode) {
    setMode(next);
    storeListMode(next);
  }

  function saveCurrent(name: string) {
    const next = withSaved(saved, { name, filters, sort });
    setSaved(next);
    storeSavedFilters(next);
  }

  function removeSaved(entry: SavedFilter) {
    const next = saved.filter((s) => s.name !== entry.name);
    setSaved(next);
    storeSavedFilters(next);
  }

  // Load the next page when the end of the list comes into view. The button does the same for keyboard users
  // and for browsers without IntersectionObserver.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || more <= 0 || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE_SIZE);
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [more > 0, shown]);

  useEffect(() => {
    if (!questions || !restore || restored.current) return;
    restored.current = true;
    window.scrollTo(0, restore.scrollY);
  }, [questions, restore]);

  // Opening a card (mouse, touch or keyboard) records where the list was.
  function rememberView(e: MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('a.card')) {
      saveLibraryView({ shown, scrollY: window.scrollY });
    }
  }

  if (!questions && error) return <p role="alert" className="error">{copy.library.loadError(error)}</p>;
  if (!questions) {
    return (
      <SkeletonRegion label={copy.library.loading} className="library">
        <span className="skeleton block" style={{ height: 420, borderRadius: 22 }} />
        <div className="grid"><CardSkeletons count={9} /></div>
      </SkeletonRegion>
    );
  }

  // The same panel on a desktop (with its search box) and inside the phone sheet (the search box stays above the list).
  const filterPanel = (withSearch: boolean) => (
    <FilterPanel
      filters={filters}
      onChange={changeFilters}
      technologies={distinct(questions.map((q) => q.technology))}
      skills={skillsOf(questions)}
      resultCount={visible.length}
      totalCount={questions.length}
      counts={counts}
      searchRef={searchBox}
      showSearch={withSearch}
      saved={saved}
      onSave={saveCurrent}
      onApplySaved={(s) => {
        changeFilters(s.filters);
        changeSort(s.sort);
      }}
      onRemoveSaved={removeSaved}
    />
  );

  return (
    <div className="library">
      {onboarding && (
        <Onboarding
          questions={questions}
          progress={progress}
          onChosen={setPathId}
          onClose={() => {
            setOnboarding(false);
            searchBox.current?.focus();
          }}
        />
      )}
      {phone ? (
        <div className="phone-filters">
          <input
            ref={searchBox}
            type="search"
            placeholder="Search by title or skill"
            value={filters.search}
            onChange={(e) => changeFilters({ ...filters, search: e.target.value })}
            aria-label="Search questions"
          />
          <button type="button" className="secondary" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
            Filters{countActiveFilters(filters) > 0 ? ` (${countActiveFilters(filters)})` : ''}
          </button>
          <p className="phone-count" role="status">{visible.length} of {questions.length} questions</p>
        </div>
      ) : (
        filterPanel(true)
      )}
      {phone && sheetOpen && (
        <Modal title="Filters" variant="sheet" onClose={() => setSheetOpen(false)}>
          {filterPanel(false)}
          <div className="modal-actions">
            <button type="button" onClick={() => setSheetOpen(false)}>Show {visible.length} questions</button>
          </div>
        </Modal>
      )}
      <div className="library-main">
        {stale && (
          <p role="status" className="library-note">Showing the saved list. Could not refresh it: {error}</p>
        )}
        <LibraryHero
          daily={daily}
          progress={progress}
          dueCount={review.due.length}
          total={questions.length}
          solved={solvedCount}
          showDaily={Boolean(sections) && progressReady}
        />
        {sections && <LibrarySections sections={sections} progress={progress} />}
        <div className="library-toolbar">
          <label className="sort-label">
            {copy.library.sortBy}
            <select value={sort} onChange={(e) => changeSort(e.target.value as SortKey)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <div className="toolbar-group" role="group" aria-label={copy.library.viewGroup}>
            <button
              type="button"
              className="secondary compact"
              aria-pressed={mode === 'compact'}
              onClick={() => changeMode(mode === 'compact' ? 'cards' : 'compact')}
            >
              {copy.library.compact}
            </button>
            <button
              type="button"
              className="secondary compact"
              aria-pressed={savedOnly}
              onClick={() => changeSavedOnly(!savedOnly)}
            >
              {copy.library.saved(marks.saved.bookmarks.length)}
            </button>
          </div>
          <a href="#/tracks" className="library-tracks-link">{copy.library.browseTracks} <Icon name="arrow" size={16} /></a>
        </div>
        <section className={`grid${mode === 'compact' ? ' compact' : ''}`} aria-label="Question results" onClick={rememberView}>
          {visible.length === 0 && savedOnly && marks.saved.bookmarks.length === 0 && (
            <EmptyState art="saved" title={copy.library.emptySavedTitle} action={{ label: copy.library.emptySavedAction, onClick: () => changeSavedOnly(false) }}>
              {copy.library.emptySaved}
            </EmptyState>
          )}
          {visible.length === 0 && !(savedOnly && marks.saved.bookmarks.length === 0) && (
            <EmptyState art="search" title={copy.library.emptyMatchTitle} action={active ? { label: copy.library.emptyMatchAction, onClick: () => changeFilters(EMPTY_FILTERS) } : undefined}>
              {copy.library.emptyMatch}
            </EmptyState>
          )}
          {drawn.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              status={statusOf(progress, q.id)}
              compact={mode === 'compact'}
              bookmarked={marks.saved.bookmarks.includes(q.id)}
              hasNote={q.id in marks.saved.notes}
              onToggleBookmark={() => marks.toggle(q.id)}
            />
          ))}
        </section>
        {more > 0 && (
          <div className="library-more">
            <div ref={sentinel} className="library-sentinel" aria-hidden="true" />
            <button type="button" className="show-more" onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show more ({drawn.length} of {visible.length} shown)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
