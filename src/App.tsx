import { Check, Copy, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessView } from './components/AccessView';
import { BatchView } from './components/BatchView';
import { HomeView } from './components/HomeView';
import { HIRU_LOGO_SRC, Navbar } from './components/Navbar';
import { PlayerView } from './components/PlayerView';
import { TestView } from './components/TestView';
import {
  getAllWatchProgress,
  getEnrolledIds,
  getRecentWatched,
  getSavedDownloads,
  removeDownloadItem,
  saveDownloadItem,
  toggleEnrolledId,
} from './lib/storage';
import type {
  AppView,
  BatchesResponse,
  BatchItem,
  HomeTab,
  SavedDownloadItem,
  WatchProgressEntry,
} from './types';
import { hashToView, viewToHash } from './types';

export default function App() {
  const [view, setView] = useState<AppView>(() => hashToView(window.location.hash));
  const [newBatches, setNewBatches] = useState<BatchItem[]>([]);
  const [oldBatches, setOldBatches] = useState<BatchItem[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);

  const [enrolledIds, setEnrolledIds] = useState<number[]>(() => getEnrolledIds());
  const [downloads, setDownloads] = useState<SavedDownloadItem[]>(() => getSavedDownloads());
  const [progressMap, setProgressMap] = useState<Record<string, WatchProgressEntry>>(() =>
    getAllWatchProgress()
  );
  const [recentWatched, setRecentWatched] = useState<WatchProgressEntry[]>(() =>
    getRecentWatched(6)
  );

  const [shareModal, setShareModal] = useState<{ title: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const fetchBatches = useCallback((force = false) => {
    setBatchesLoading(true);
    setBatchesError(null);
    fetch(`/api/batches${force ? '?refresh=1' : ''}`)
      .then((r) => r.json())
      .then((data: BatchesResponse) => {
        setNewBatches(Array.isArray(data?.new) ? data.new : []);
        setOldBatches(Array.isArray(data?.old) ? data.old : []);
        if (data?.error && (!data.new || data.new.length === 0)) {
          setBatchesError(data.error);
        }
      })
      .catch(() => {
        setBatchesError('Could not connect to the HIRU STYDY batch catalog.');
      })
      .finally(() => setBatchesLoading(false));
  }, []);

  useEffect(() => {
    fetchBatches(false);
  }, [fetchBatches]);

  // Sync URL hash navigation
  const navigate = useCallback((next: AppView) => {
    setView(next);
    const nextHash = viewToHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHash = () => setView(hashToView(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const allBatches = useMemo(() => [...newBatches, ...oldBatches], [newBatches, oldBatches]);

  const findBatch = useCallback(
    (courseId: number) => allBatches.find((b) => b.id === courseId),
    [allBatches]
  );

  const handleToggleEnroll = useCallback(
    (courseId: number) => {
      const next = toggleEnrolledId(courseId);
      setEnrolledIds(next);
      showToast(next.includes(courseId) ? 'Added to My Enrolled' : 'Removed from My Enrolled');
    },
    [showToast]
  );

  const handleSaveDownload = useCallback(
    (item: SavedDownloadItem) => {
      const next = saveDownloadItem(item);
      setDownloads(next);
      showToast(`Saved "${item.title}" to Downloads`);
    },
    [showToast]
  );

  const handleRemoveDownload = useCallback(
    (id: string) => {
      setDownloads(removeDownloadItem(id));
      showToast('Removed from Downloads');
    },
    [showToast]
  );

  const handleProgressUpdated = useCallback(() => {
    setProgressMap(getAllWatchProgress());
    setRecentWatched(getRecentWatched(6));
  }, []);

  const openShare = useCallback((title?: string) => {
    setCopied(false);
    setShareModal({
      title: title ? `${title} — HIRU STYDY` : 'HIRU STYDY — Learning Batches Portal',
      url: window.location.href,
    });
  }, []);

  const copyShareUrl = async () => {
    if (!shareModal) return;
    try {
      await navigator.clipboard.writeText(`${shareModal.title}\n${shareModal.url}`);
      setCopied(true);
      showToast('Link copied to clipboard');
    } catch {
      setCopied(false);
    }
  };

  const activeHomeTab: HomeTab = view.name === 'home' ? view.tab || 'latest' : 'latest';

  return (
    <div className="relative flex min-h-screen flex-col bg-[#08080a] text-[#f4f4f5]">
      <div className="hiru-ambient" aria-hidden="true" />

      <Navbar
        view={view}
        activeHomeTab={activeHomeTab}
        enrolledCount={enrolledIds.length}
        downloadsCount={downloads.length}
        onNavigate={navigate}
        onOpenShare={() => openShare()}
      />

      <main className="flex flex-1 flex-col">
        {view.name === 'home' && (
          <HomeView
            tab={activeHomeTab}
            onTabChange={(tab) => navigate({ name: 'home', tab })}
            newBatches={newBatches}
            oldBatches={oldBatches}
            loading={batchesLoading}
            error={batchesError}
            onRetry={() => fetchBatches(true)}
            enrolledIds={enrolledIds}
            onToggleEnroll={handleToggleEnroll}
            downloads={downloads}
            onRemoveDownload={handleRemoveDownload}
            recentWatched={recentWatched}
            onNavigate={navigate}
          />
        )}

        {view.name === 'batch' && (
          <BatchView
            courseId={view.courseId}
            tab={view.tab}
            batchInfo={findBatch(view.courseId)}
            isEnrolled={enrolledIds.includes(view.courseId)}
            onToggleEnroll={handleToggleEnroll}
            downloads={downloads}
            onSaveDownload={handleSaveDownload}
            progressMap={progressMap}
            onTabChange={(tab) => navigate({ name: 'batch', courseId: view.courseId, tab })}
            onNavigate={navigate}
            onShare={(title) => openShare(title)}
          />
        )}

        {view.name === 'player' && (
          <PlayerView
            courseId={view.courseId}
            contentId={view.contentId}
            initialTitle={view.title}
            initialKind={view.kind}
            folderId={view.folderId}
            courseTitle={findBatch(view.courseId)?.title}
            downloads={downloads}
            onSaveDownload={handleSaveDownload}
            onProgressUpdated={handleProgressUpdated}
            onNavigate={navigate}
            onShare={(title) => openShare(title)}
          />
        )}

        {view.name === 'test' && (
          <TestView
            courseId={view.courseId}
            contentId={view.contentId}
            initialTitle={view.title}
            onNavigate={navigate}
          />
        )}

        {view.name === 'access' && (
          <AccessView
            onNavigate={navigate}
            onRefreshCatalog={() => fetchBatches(true)}
          />
        )}
      </main>

      {/* Clean Minimal Monochrome Footer */}
      <footer className="relative z-10 mt-auto border-t border-white/[0.07] bg-[#0a0a0d]">
        <div className="mx-auto flex w-full max-w-[92rem] flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-black">
              <img
                src={HIRU_LOGO_SRC}
                alt="HIRU STYDY"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </span>
            <div className="text-xs">
              <p className="font-display font-bold tracking-wide text-white">
                HIRU <span className="text-zinc-400">STYDY</span>
              </p>
              <p className="text-zinc-500">Structured Batches, HD Lectures & Class Notes</p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-xs text-zinc-500">
            <button
              type="button"
              onClick={() => navigate({ name: 'home', tab: 'latest' })}
              className="hover:text-zinc-200 cursor-pointer"
            >
              Batches
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'home', tab: 'downloads' })}
              className="hover:text-zinc-200 cursor-pointer"
            >
              Downloads
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'access' })}
              className="hover:text-zinc-200 cursor-pointer"
            >
              Database Status
            </button>
          </div>
        </div>
      </footer>

      {/* Share Dialog Modal */}
      {shareModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShareModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121216] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Share HIRU STYDY
              </h2>
              <button
                type="button"
                onClick={() => setShareModal(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-zinc-400">{shareModal.title}</p>

            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareModal.url}
                className="h-10 flex-1 rounded-lg border border-white/10 bg-[#09090c] px-3 font-mono text-xs text-zinc-300 outline-none"
              />
              <button
                type="button"
                onClick={copyShareUrl}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-white/15 bg-[#18181d] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
