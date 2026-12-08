import {
  Bookmark,
  BookmarkCheck,
  Search,
  Sparkles,
  FolderOpen,
  Download,
  Play,
  Radio,
  ArrowRight,
  X,
  RefreshCw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AppView,
  BatchItem,
  HomeTab,
  SavedDownloadItem,
  WatchProgressEntry,
} from '../types';
import { formatDuration } from '../types';
import { SmartImg } from './SmartImg';
import { DownloadsView } from './DownloadsView';

interface HomeViewProps {
  tab: HomeTab;
  onTabChange: (tab: HomeTab) => void;
  newBatches: BatchItem[];
  oldBatches: BatchItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  enrolledIds: number[];
  onToggleEnroll: (courseId: number) => void;
  downloads: SavedDownloadItem[];
  onRemoveDownload: (id: string) => void;
  recentWatched: WatchProgressEntry[];
  onNavigate: (view: AppView) => void;
}

const STREAM_FILTERS = [
  'All',
  '12th',
  '11th',
  '10th',
  '9th',
  'CUET',
  'Science',
  'Commerce',
  'Humanities',
] as const;

function parseBatchMeta(title: string, category: string): string {
  const parts: string[] = [];
  if (/12th/i.test(title)) parts.push('Class 12th');
  else if (/11th/i.test(title)) parts.push('Class 11th');
  else if (/10th/i.test(title)) parts.push('Class 10th');
  else if (/9th/i.test(title)) parts.push('Class 9th');
  else if (/CUET/i.test(title)) parts.push('CUET Prep');

  if (/Science|PCMB/i.test(title)) parts.push('Science');
  else if (/Commerce/i.test(title)) parts.push('Commerce');
  else if (/Humanit/i.test(title)) parts.push('Humanities');

  if (/2026-27|26-27/i.test(title)) parts.push('2026–27');
  else if (/2025-26|25-26/i.test(title)) parts.push('2025–26');
  else if (category === 'old') parts.push('Archive');

  return parts.length > 0 ? parts.join(' · ') : category === 'old' ? 'Archive Batch' : 'Active Batch';
}

export function HomeView({
  tab,
  onTabChange,
  newBatches,
  oldBatches,
  loading,
  error,
  onRetry,
  enrolledIds,
  onToggleEnroll,
  downloads,
  onRemoveDownload,
  recentWatched,
  onNavigate,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [streamFilter, setStreamFilter] = useState<(typeof STREAM_FILTERS)[number]>('All');

  const allBatches = useMemo(() => [...newBatches, ...oldBatches], [newBatches, oldBatches]);

  const activeList = useMemo(() => {
    let base: BatchItem[] = [];
    if (tab === 'latest') base = newBatches;
    else if (tab === 'old') base = oldBatches;
    else if (tab === 'enrolled') {
      const idSet = new Set(enrolledIds);
      base = allBatches.filter((b) => idSet.has(b.id));
    }

    if (streamFilter !== 'All') {
      const rx = new RegExp(streamFilter, 'i');
      base = base.filter((b) => rx.test(b.title));
    }

    const q = query.trim().toLowerCase();
    if (q) {
      base = base.filter((b) => b.title.toLowerCase().includes(q));
    }
    return base;
  }, [tab, newBatches, oldBatches, allBatches, enrolledIds, streamFilter, query]);

  const tabs: { id: HomeTab; label: string; shortLabel: string; icon: typeof Sparkles; count?: number }[] = [
    { id: 'latest', label: 'Latest Batches', shortLabel: 'Latest', icon: Sparkles, count: newBatches.length },
    { id: 'enrolled', label: 'My Enrolled', shortLabel: 'Enrolled', icon: Bookmark, count: enrolledIds.length },
    { id: 'old', label: 'Old Batches', shortLabel: 'Archive', icon: FolderOpen, count: oldBatches.length },
    { id: 'downloads', label: 'Downloads', shortLabel: 'Downloads', icon: Download, count: downloads.length },
  ];

  return (
    <div className="relative z-10 mx-auto w-full max-w-[92rem] px-4 pt-8 pb-10 sm:px-6">
      {/* Compact Workspace Header */}
      <div className="mb-7 flex flex-col justify-between gap-5 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium text-zinc-500">
            Learning Portal · {newBatches.length + oldBatches.length || 70} Structured Batches
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl text-balance">
            {tab === 'latest' && 'Latest Academic Batches'}
            {tab === 'enrolled' && 'My Enrolled Batches'}
            {tab === 'old' && 'Previous Session Batches'}
            {tab === 'downloads' && 'Saved Library & Downloads'}
          </h1>
        </div>

        {/* Search Input */}
        {tab !== 'downloads' && (
          <div className="relative w-full lg:w-[360px]">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search batches, classes, streams..."
              aria-label="Search batches"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#121216] pl-10 pr-10 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-zinc-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Segmented Navigation Bar */}
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="hide-scroll flex items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#111114] p-1">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:text-sm ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.shortLabel}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-zinc-600' : 'text-zinc-500'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Stream Quick Filters */}
        {tab !== 'downloads' && (
          <div className="hide-scroll flex items-center gap-1.5 overflow-x-auto">
            {STREAM_FILTERS.map((f) => {
              const active = streamFilter === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStreamFilter(f)}
                  className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border border-white/30 bg-zinc-800 text-white'
                      : 'border border-white/[0.07] bg-[#111114] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Continue Watching Strip */}
      {tab === 'latest' && !query && streamFilter === 'All' && recentWatched.length > 0 && (
        <section className="mb-9">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-zinc-100">
              Continue Watching
            </h2>
            <span className="text-xs text-zinc-500 tabular-nums">
              {recentWatched.length} recent lectures
            </span>
          </div>
          <div className="hide-scroll grid grid-flow-col auto-cols-[270px] gap-4 overflow-x-auto pb-1 sm:auto-cols-[300px]">
            {recentWatched.map((entry) => {
              const pct =
                entry.duration > 0
                  ? Math.min(100, Math.round((entry.position / entry.duration) * 100))
                  : 0;
              return (
                <button
                  key={`${entry.courseId}:${entry.contentId}`}
                  type="button"
                  onClick={() =>
                    onNavigate({
                      name: 'player',
                      courseId: entry.courseId,
                      contentId: entry.contentId,
                      title: entry.title,
                      kind: 'video',
                    })
                  }
                  className="hiru-card group flex flex-col overflow-hidden rounded-xl text-left cursor-pointer"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-950">
                    <SmartImg
                      src={entry.thumbnail}
                      alt={entry.title}
                      fallbackTitle={entry.title}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-zinc-200">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Play className="h-3.5 w-3.5 fill-white text-white" />
                        Resume
                      </span>
                      <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
                        {formatDuration(entry.position)}
                        {entry.duration > 0 ? ` / ${formatDuration(entry.duration)}` : ''}
                      </span>
                    </div>
                    <div className="absolute bottom-0 inset-x-0 h-1 bg-zinc-800">
                      <div className="h-full bg-white" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="p-3.5">
                    <p className="line-clamp-1 text-sm font-semibold text-zinc-100">
                      {entry.title}
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs text-zinc-500">
                      {entry.courseTitle || `Batch #${entry.courseId}`} · {pct}% watched
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Content Area */}
      {tab === 'downloads' ? (
        <DownloadsView
          downloads={downloads}
          onRemove={onRemoveDownload}
          onNavigate={onNavigate}
        />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="hiru-card overflow-hidden rounded-xl">
              <div className="hiru-shimmer aspect-[16/9] w-full" />
              <div className="space-y-3 p-4">
                <div className="hiru-shimmer h-3 w-2/5 rounded" />
                <div className="hiru-shimmer h-4 w-4/5 rounded" />
                <div className="hiru-shimmer mt-4 h-10 w-full rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : error && activeList.length === 0 ? (
        <div className="hiru-surface mx-auto max-w-lg rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-white">Unable to load batches</p>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-5 text-sm font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Connection
          </button>
        </div>
      ) : activeList.length === 0 ? (
        <div className="hiru-surface mx-auto max-w-lg rounded-xl p-10 text-center">
          <p className="font-display text-lg font-semibold text-white">
            {tab === 'enrolled' ? 'No enrolled batches yet' : 'No matching batches found'}
          </p>
          <p className="mt-2 text-sm text-zinc-400">
            {tab === 'enrolled'
              ? 'Bookmark any batch from Latest Batches or Old Batches to keep it pinned here for instant access.'
              : 'Try clearing your search keyword or selecting All streams.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (tab === 'enrolled') {
                onTabChange('latest');
              } else {
                setQuery('');
                setStreamFilter('All');
              }
            }}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-5 text-sm font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            {tab === 'enrolled' ? 'Browse Latest Batches' : 'Reset Filters'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {activeList.map((batch) => {
            const isEnrolled = enrolledIds.includes(batch.id);
            const meta = parseBatchMeta(batch.title, batch.category);
            return (
              <article
                key={batch.id}
                className="hiru-card group flex flex-col overflow-hidden rounded-xl"
              >
                <div
                  onClick={() =>
                    onNavigate({ name: 'batch', courseId: batch.id, tab: 'content' })
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate({ name: 'batch', courseId: batch.id, tab: 'content' });
                    }
                  }}
                  className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden bg-[#0c0c0f]"
                >
                  <SmartImg
                    src={batch.thumbnail}
                    alt={batch.title}
                    fallbackTitle={batch.title}
                    className="transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-xs text-zinc-500">
                      {meta}
                      {isEnrolled ? ' · Enrolled' : ''}
                    </p>
                    <h3
                      onClick={() =>
                        onNavigate({ name: 'batch', courseId: batch.id, tab: 'content' })
                      }
                      className="font-display mt-1.5 line-clamp-2 cursor-pointer text-[15px] font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-white"
                    >
                      {batch.title}
                    </h3>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ name: 'batch', courseId: batch.id, tab: 'content' })
                      }
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Batch</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleEnroll(batch.id)}
                      aria-label={isEnrolled ? 'Remove from enrolled' : 'Enroll in batch'}
                      title={isEnrolled ? 'Enrolled' : 'Save to My Enrolled'}
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                        isEnrolled
                          ? 'border-white/30 bg-zinc-800 text-white'
                          : 'border-white/10 bg-[#17171b] text-zinc-400 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {isEnrolled ? (
                        <BookmarkCheck className="h-4 w-4" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Stream Access Trigger (matches original StudyMonkey/Bison layout) */}
      <div className="mt-12 flex justify-center">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'access' })}
          className="inline-flex h-10 items-center gap-2.5 rounded-lg border border-white/10 bg-[#111114] px-5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
        >
          <Radio className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          <span>Stream access & database status</span>
        </button>
      </div>
    </div>
  );
}
