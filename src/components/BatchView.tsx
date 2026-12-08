import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Folder,
  Play,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Check,
  BookOpen,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppView,
  BatchItem,
  BatchOverview,
  BatchTab,
  ContentEntry,
  SavedDownloadItem,
  WatchProgressEntry,
} from '../types';
import { formatDuration } from '../types';
import { SmartImg } from './SmartImg';

interface BatchViewProps {
  courseId: number;
  tab: BatchTab;
  batchInfo?: BatchItem;
  isEnrolled: boolean;
  onToggleEnroll: (courseId: number) => void;
  downloads: SavedDownloadItem[];
  onSaveDownload: (item: SavedDownloadItem) => void;
  progressMap: Record<string, WatchProgressEntry>;
  onTabChange: (tab: BatchTab) => void;
  onNavigate: (view: AppView) => void;
  onShare: (title: string) => void;
}

interface BreadcrumbNode {
  id: number;
  title: string;
}

function classifyItem(entry: ContentEntry): 'folder' | 'video' | 'pdf' | 'test' {
  if (entry.type === 'folder') return 'folder';
  if (entry.type === 'test') return 'test';
  const ft = entry.data?.file_type;
  if (ft === 2 || entry.data?.video_type || entry.data?.vdc_id) return 'video';
  if (ft === 1) return 'pdf';
  if (/test|quiz|exam/i.test(entry.title)) return 'test';
  return 'video';
}

function formatDescriptionParagraphs(html?: string): string[] {
  if (!html) return [];
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function BatchView({
  courseId,
  tab,
  batchInfo,
  isEnrolled,
  onToggleEnroll,
  downloads,
  onSaveDownload,
  progressMap,
  onTabChange,
  onNavigate,
  onShare,
}: BatchViewProps) {
  const [overview, setOverview] = useState<BatchOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { id: 0, title: 'All Subjects' },
  ]);
  const [items, setItems] = useState<ContentEntry[]>([]);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentError, setContentError] = useState<string | null>(null);
  const [contentQuery, setContentQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'folder' | 'video' | 'pdf' | 'test'>('all');

  const [liveSubTab, setLiveSubTab] = useState<'1' | '2' | '3'>('1');
  const [liveItems, setLiveItems] = useState<ContentEntry[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? 0;

  // Reset breadcrumbs when courseId changes
  useEffect(() => {
    setBreadcrumbs([{ id: 0, title: 'All Subjects' }]);
    setContentQuery('');
    setTypeFilter('all');
  }, [courseId]);

  // Fetch Overview
  useEffect(() => {
    let active = true;
    setOverviewLoading(true);
    fetch(`/api/overview?courseId=${courseId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (json?.data) setOverview(json.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setOverviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId]);

  // Fetch Folder Content
  const loadFolder = useCallback(
    (folderId: number, force = false) => {
      setContentLoading(true);
      setContentError(null);
      fetch(`/api/content?courseId=${courseId}&folderId=${folderId}${force ? '&refresh=1' : ''}`)
        .then((r) => r.json())
        .then((json) => {
          if (Array.isArray(json?.data)) {
            setItems(json.data);
          } else {
            setItems([]);
            if (json?.error) setContentError(json.error);
          }
        })
        .catch(() => {
          setItems([]);
          setContentError('Could not load folder contents. Please retry.');
        })
        .finally(() => setContentLoading(false));
    },
    [courseId]
  );

  useEffect(() => {
    loadFolder(currentFolderId);
  }, [currentFolderId, loadFolder]);

  // Fetch Live classes when on Live tab
  useEffect(() => {
    if (tab !== 'live') return;
    let active = true;
    setLiveLoading(true);
    fetch(`/api/live?courseId=${courseId}&type=${liveSubTab}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        setLiveItems(Array.isArray(json?.data) ? json.data : []);
      })
      .catch(() => {
        if (active) setLiveItems([]);
      })
      .finally(() => {
        if (active) setLiveLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId, tab, liveSubTab]);

  const title = overview?.title || batchInfo?.title || `Batch #${courseId}`;
  const thumbnail = overview?.thumbnail || batchInfo?.thumbnail;
  const savedSet = useMemo(() => new Set(downloads.map((d) => d.id)), [downloads]);

  const filteredItems = useMemo(() => {
    const q = contentQuery.trim().toLowerCase();
    return items.filter((entry) => {
      const kind = classifyItem(entry);
      if (typeFilter !== 'all' && kind !== typeFilter) return false;
      if (q && !entry.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, contentQuery, typeFilter]);

  const counts = useMemo(() => {
    let folders = 0;
    let videos = 0;
    let pdfs = 0;
    let tests = 0;
    for (const item of items) {
      const k = classifyItem(item);
      if (k === 'folder') folders++;
      else if (k === 'video') videos++;
      else if (k === 'pdf') pdfs++;
      else if (k === 'test') tests++;
    }
    return { folders, videos, pdfs, tests };
  }, [items]);

  const openFolder = (id: number, folderTitle: string) => {
    setBreadcrumbs((prev) => [...prev, { id, title: folderTitle }]);
    setContentQuery('');
    setTypeFilter('all');
  };

  const jumpToBreadcrumb = (index: number) => {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
    setContentQuery('');
    setTypeFilter('all');
  };

  const handleOpenEntry = (entry: ContentEntry) => {
    const kind = classifyItem(entry);
    const entityId = Number(entry.entity_id || entry.data?.id);
    if (kind === 'folder') {
      openFolder(entityId, entry.title);
      return;
    }
    if (kind === 'test') {
      onNavigate({
        name: 'test',
        courseId,
        contentId: entityId,
        title: entry.title,
      });
      return;
    }
    onNavigate({
      name: 'player',
      courseId,
      contentId: entityId,
      title: entry.title,
      kind,
      folderId: currentFolderId,
    });
  };

  const descriptionLines = useMemo(
    () => formatDescriptionParagraphs(overview?.description),
    [overview?.description]
  );

  return (
    <div className="relative z-10 mx-auto w-full max-w-[92rem] px-4 pt-6 pb-12 sm:px-6">
      {/* Back Button */}
      <button
        type="button"
        onClick={() => onNavigate({ name: 'home', tab: 'latest' })}
        className="mb-5 inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>All Batches</span>
      </button>

      {/* Batch Header Card */}
      <section className="hiru-surface mb-7 overflow-hidden rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-950 sm:w-52">
              <SmartImg src={thumbnail} alt={title} fallbackTitle={title} />
            </div>
            <div>
              <p className="text-xs text-zinc-500">
                HIRU STYDY Batch · ID #{courseId}
                {overview?.sections?.length ? ` · ${overview.sections.length} Subjects` : ''}
              </p>
              <h1 className="font-display mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl text-balance">
                {title}
              </h1>
              <p className="mt-2 text-xs text-zinc-400">
                Full structured folders, HD video lectures, downloadable class PDFs, and mock tests.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleEnroll(courseId)}
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isEnrolled
                  ? 'border border-white/25 bg-zinc-800 text-white hover:bg-zinc-700'
                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
              }`}
            >
              {isEnrolled ? (
                <>
                  <BookmarkCheck className="h-4 w-4" />
                  <span>Enrolled</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4" />
                  <span>Enroll Batch</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onShare(title)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#17171b] px-4 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>

        {/* Batch Section Tabs */}
        <div className="mt-6 flex items-center gap-1 border-t border-white/[0.08] pt-4">
          {(
            [
              { id: 'content', label: 'Course Content', icon: Folder },
              { id: 'live', label: 'Live & Replays', icon: Radio },
              { id: 'overview', label: 'Batch Overview', icon: BookOpen },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:text-sm ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: CONTENT EXPLORER */}
      {tab === 'content' && (
        <div>
          {/* Breadcrumbs + Toolbar */}
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <nav
              aria-label="Folder breadcrumbs"
              className="hide-scroll flex items-center gap-1.5 overflow-x-auto text-sm"
            >
              {breadcrumbs.map((node, i) => {
                const isLast = i === breadcrumbs.length - 1;
                return (
                  <div key={`${node.id}-${i}`} className="flex shrink-0 items-center gap-1.5">
                    {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />}
                    <button
                      type="button"
                      onClick={() => jumpToBreadcrumb(i)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer sm:text-sm ${
                        isLast
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                      }`}
                    >
                      {node.title}
                    </button>
                  </div>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={contentQuery}
                  onChange={(e) => setContentQuery(e.target.value)}
                  placeholder="Filter this folder..."
                  className="h-10 w-full rounded-lg border border-white/10 bg-[#111114] pl-9 pr-8 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-zinc-400"
                />
                {contentQuery && (
                  <button
                    type="button"
                    onClick={() => setContentQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => loadFolder(currentFolderId, true)}
                title="Refresh folder"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#111114] text-zinc-400 hover:border-white/25 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${contentLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Type Filter Bar (only when mixed types exist) */}
          {items.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all' as const, label: `All (${items.length})` },
                  ...(counts.folders > 0 ? [{ id: 'folder' as const, label: `Folders (${counts.folders})` }] : []),
                  ...(counts.videos > 0 ? [{ id: 'video' as const, label: `Videos (${counts.videos})` }] : []),
                  ...(counts.pdfs > 0 ? [{ id: 'pdf' as const, label: `PDFs (${counts.pdfs})` }] : []),
                  ...(counts.tests > 0 ? [{ id: 'test' as const, label: `Tests (${counts.tests})` }] : []),
                ]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    typeFilter === f.id
                      ? 'border border-white/30 bg-zinc-800 text-white'
                      : 'border border-white/[0.07] bg-[#111114] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {/* Content Grid / List */}
          {contentLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="hiru-card flex items-center gap-4 rounded-xl p-4">
                  <div className="hiru-shimmer h-14 w-14 shrink-0 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="hiru-shimmer h-4 w-3/4 rounded" />
                    <div className="hiru-shimmer h-3 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : contentError ? (
            <div className="hiru-surface rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-white">{contentError}</p>
              <button
                type="button"
                onClick={() => loadFolder(currentFolderId, true)}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="hiru-surface rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-zinc-300">
                No study materials found in this folder.
              </p>
              {breadcrumbs.length > 1 && (
                <button
                  type="button"
                  onClick={() => jumpToBreadcrumb(breadcrumbs.length - 2)}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Go Back Up
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Folders Grid */}
              {filteredItems.some((i) => classifyItem(i) === 'folder') && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredItems
                    .filter((i) => classifyItem(i) === 'folder')
                    .map((entry) => {
                      const cc = entry.data?.content_counts;
                      const vids = (cc?.video?.free || 0) + (cc?.video?.paid || 0);
                      const pdfs = (cc?.pdf?.free || 0) + (cc?.pdf?.paid || 0);
                      const tests = (cc?.test?.free || 0) + (cc?.test?.paid || 0);
                      const sub = cc?.folders?.total || cc?.folders?.direct || 0;
                      const metaParts: string[] = [];
                      if (vids > 0) metaParts.push(`${vids} Videos`);
                      if (pdfs > 0) metaParts.push(`${pdfs} PDFs`);
                      if (tests > 0) metaParts.push(`${tests} Tests`);
                      if (sub > 0 && metaParts.length < 3) metaParts.push(`${sub} Folders`);

                      return (
                        <button
                          key={`folder-${entry.entity_id}`}
                          type="button"
                          onClick={() => handleOpenEntry(entry)}
                          className="hiru-card group flex items-center gap-4 rounded-xl p-4 text-left cursor-pointer"
                        >
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#18181d]">
                            {entry.data?.thumbnail?.trim() ? (
                              <SmartImg
                                src={entry.data.thumbnail}
                                alt={entry.title}
                                fallbackTitle={entry.title}
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-zinc-400 group-hover:text-white transition-colors">
                                <Folder className="h-6 w-6" aria-hidden="true" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <h3 className="font-display line-clamp-1 text-[15px] font-semibold text-zinc-100 group-hover:text-white">
                              {entry.title}
                            </h3>
                            <p className="mt-1 line-clamp-1 text-xs text-zinc-500 tabular-nums">
                              {metaParts.length > 0 ? metaParts.join(' · ') : 'Open folder'}
                            </p>
                          </div>

                          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-200" />
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Files List (Videos, PDFs, Tests) */}
              {filteredItems.some((i) => classifyItem(i) !== 'folder') && (
                <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-[#111114]">
                  {filteredItems
                    .filter((i) => classifyItem(i) !== 'folder')
                    .map((entry) => {
                      const kind = classifyItem(entry);
                      const entityId = Number(entry.entity_id || entry.data?.id);
                      const progress = progressMap[`${courseId}:${entityId}`];
                      const pct =
                        progress && progress.duration > 0
                          ? Math.min(100, Math.round((progress.position / progress.duration) * 100))
                          : 0;
                      const downloadId = `${courseId}:${entityId}`;
                      const isSaved = savedSet.has(downloadId);
                      const durationLabel = formatDuration(entry.data?.duration);

                      return (
                        <div
                          key={`file-${entry.entity_id}`}
                          className="group flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center"
                        >
                          <div
                            onClick={() => handleOpenEntry(entry)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenEntry(entry);
                              }
                            }}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5"
                          >
                            <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#18181c]">
                              {kind === 'video' && entry.data?.thumbnail?.trim() ? (
                                <>
                                  <SmartImg
                                    src={entry.data.thumbnail}
                                    alt={entry.title}
                                    fallbackTitle={entry.title}
                                  />
                                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                    <Play className="h-4 w-4 fill-white text-white" />
                                  </div>
                                </>
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-zinc-300">
                                  {kind === 'pdf' && <FileText className="h-5 w-5" />}
                                  {kind === 'test' && <ClipboardList className="h-5 w-5" />}
                                  {kind === 'video' && <Play className="h-5 w-5" />}
                                </div>
                              )}
                              {pct > 0 && (
                                <div className="absolute bottom-0 inset-x-0 h-1 bg-zinc-800">
                                  <div className="h-full bg-white" style={{ width: `${pct}%` }} />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-xs text-zinc-500 tabular-nums">
                                {kind === 'video' && 'Video Lecture'}
                                {kind === 'pdf' && 'PDF Document'}
                                {kind === 'test' && 'Mock Test'}
                                {durationLabel ? ` · ${durationLabel}` : ''}
                                {pct > 0 ? ` · ${pct}% completed` : ''}
                              </p>
                              <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-white">
                                {entry.title}
                              </h3>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2 sm:pl-4">
                            {(kind === 'video' || kind === 'pdf') && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSaveDownload({
                                    id: downloadId,
                                    courseId,
                                    courseTitle: title,
                                    contentId: entityId,
                                    title: entry.title,
                                    kind,
                                    thumbnail: entry.data?.thumbnail?.trim() || thumbnail || undefined,
                                    duration: entry.data?.duration,
                                    savedAt: Date.now(),
                                  })
                                }
                                title={isSaved ? 'Saved in Downloads' : 'Save to Downloads'}
                                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  isSaved
                                    ? 'border-white/25 bg-zinc-800 text-white'
                                    : 'border-white/10 bg-[#17171b] text-zinc-400 hover:border-white/25 hover:text-white'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Saved</span>
                                  </>
                                ) : (
                                  <>
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Save</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenEntry(entry)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white cursor-pointer whitespace-nowrap"
                            >
                              {kind === 'video' && 'Watch'}
                              {kind === 'pdf' && 'View PDF'}
                              {kind === 'test' && 'Start Test'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE & UPCOMING */}
      {tab === 'live' && (
        <div>
          <div className="mb-5 flex items-center gap-1.5">
            {(
              [
                { id: '1', label: 'Live Now' },
                { id: '2', label: 'Upcoming' },
                { id: '3', label: 'Completed Replays' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setLiveSubTab(st.id)}
                className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  liveSubTab === st.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-white/10 bg-[#111114] text-zinc-400 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {liveLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="hiru-card overflow-hidden rounded-xl">
                  <div className="hiru-shimmer aspect-[16/9] w-full" />
                  <div className="space-y-2 p-4">
                    <div className="hiru-shimmer h-4 w-3/4 rounded" />
                    <div className="hiru-shimmer h-3 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : liveItems.length === 0 ? (
            <div className="hiru-surface rounded-xl p-10 text-center">
              <Radio className="mx-auto mb-3 h-7 w-7 text-zinc-500" aria-hidden="true" />
              <p className="font-display text-base font-semibold text-white">
                No {liveSubTab === '1' ? 'active live sessions' : liveSubTab === '2' ? 'upcoming classes' : 'recent replays'} right now
              </p>
              <p className="mt-1.5 text-sm text-zinc-400">
                All recorded lectures and class notes are available inside the Course Content tab.
              </p>
              <button
                type="button"
                onClick={() => onTabChange('content')}
                className="mt-5 inline-flex h-9 items-center rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
              >
                Open Course Content
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {liveItems.map((entry, idx) => {
                const entityId = Number(entry.entity_id || entry.data?.id);
                return (
                  <div
                    key={`${entityId}-${idx}`}
                    className="hiru-card flex flex-col overflow-hidden rounded-xl"
                  >
                    <div className="aspect-[16/9] w-full bg-zinc-950">
                      <SmartImg
                        src={entry.data?.thumbnail || thumbnail}
                        alt={entry.title}
                        fallbackTitle={entry.title}
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="text-xs text-zinc-500">
                          {liveSubTab === '1' ? 'Live Class' : liveSubTab === '2' ? 'Scheduled' : 'Replay'}
                        </p>
                        <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-zinc-100">
                          {entry.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            name: 'player',
                            courseId,
                            contentId: entityId,
                            title: entry.title,
                            kind: 'video',
                            live: liveSubTab === '1',
                          })
                        }
                        className="mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-100 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{liveSubTab === '1' ? 'Join Live Stream' : 'Open Session'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="hiru-surface rounded-2xl p-6 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold text-white">
              About This Batch
            </h2>
            {overviewLoading ? (
              <div className="mt-4 space-y-3">
                <div className="hiru-shimmer h-4 w-full rounded" />
                <div className="hiru-shimmer h-4 w-5/6 rounded" />
                <div className="hiru-shimmer h-4 w-4/6 rounded" />
              </div>
            ) : descriptionLines.length > 0 ? (
              <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-zinc-300">
                {descriptionLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-400">
                Complete syllabus coverage with HD recorded lectures, chapter-wise PDF notes, and regular assessment tests.
              </p>
            )}
          </div>

          <div className="hiru-surface rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold text-white">
              Subjects Covered
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Select any subject to open its chapter folders directly.
            </p>
            <div className="mt-4 space-y-2">
              {overview?.sections && overview.sections.length > 0 ? (
                overview.sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setBreadcrumbs([
                        { id: 0, title: 'All Subjects' },
                        { id: sec.id, title: sec.title },
                      ]);
                      onTabChange('content');
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-[#16161a] px-3.5 py-2.5 text-left text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
                  >
                    <span className="truncate">{sec.title}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                  </button>
                ))
              ) : (
                <p className="text-xs text-zinc-500">
                  Switch to Course Content to browse all subject folders.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
