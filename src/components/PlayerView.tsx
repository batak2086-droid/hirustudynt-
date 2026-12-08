import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Share2,
  ThumbsUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppView,
  ContentEntry,
  LectureComment,
  RelatedPdf,
  ResolveResponse,
  SavedDownloadItem,
} from '../types';
import { formatDuration } from '../types';
import {
  getLikedCommentIds,
  getStudentName,
  getWatchProgress,
  saveWatchProgress,
  setStudentName,
  toggleLikedComment,
} from '../lib/storage';
import { VideoPlayer } from './VideoPlayer';

interface PlayerViewProps {
  courseId: number;
  contentId: number;
  initialTitle?: string;
  initialKind?: 'video' | 'pdf';
  folderId?: number;
  courseTitle?: string;
  downloads: SavedDownloadItem[];
  onSaveDownload: (item: SavedDownloadItem) => void;
  onProgressUpdated: () => void;
  onNavigate: (view: AppView) => void;
  onShare: (title: string) => void;
}

export function PlayerView({
  courseId,
  contentId,
  initialTitle,
  initialKind,
  folderId: propFolderId,
  courseTitle,
  downloads,
  onSaveDownload,
  onProgressUpdated,
  onNavigate,
  onShare,
}: PlayerViewProps) {
  const [resolved, setResolved] = useState<ResolveResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [playlist, setPlaylist] = useState<ContentEntry[]>([]);
  const [comments, setComments] = useState<LectureComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [likedIds, setLikedIds] = useState<number[]>(() => getLikedCommentIds());
  const [commentBody, setCommentBody] = useState('');
  const [authorName, setAuthorName] = useState(() => getStudentName() || 'Student');
  const [posting, setPosting] = useState(false);

  const [activePdfPreview, setActivePdfPreview] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const [loadingPdfId, setLoadingPdfId] = useState<number | null>(null);

  const resolveMedia = useCallback(() => {
    setLoading(true);
    setError(null);
    setActivePdfPreview(null);
    fetch(`/api/resolve?courseId=${courseId}&contentId=${contentId}&extras=1`)
      .then((r) => r.json())
      .then((json: ResolveResponse) => {
        if (!json?.ok || !json?.media?.fileUrl) {
          setError(json?.reason || 'Could not resolve this lecture stream right now.');
          setResolved(null);
        } else {
          setResolved(json);
        }
      })
      .catch(() => {
        setError('Network error while resolving media stream.');
        setResolved(null);
      })
      .finally(() => setLoading(false));
  }, [courseId, contentId]);

  useEffect(() => {
    resolveMedia();
  }, [resolveMedia]);

  // Load sibling playlist items from folderId
  const activeFolderId = resolved?.folderId || propFolderId;
  useEffect(() => {
    if (!activeFolderId) return;
    let mounted = true;
    fetch(`/api/content?courseId=${courseId}&folderId=${activeFolderId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!mounted) return;
        if (Array.isArray(json?.data)) {
          setPlaylist(json.data.filter((item: ContentEntry) => item.type !== 'folder'));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [courseId, activeFolderId]);

  // Load comments
  useEffect(() => {
    let mounted = true;
    setCommentsLoading(true);
    fetch(`/api/comments?contentId=${contentId}&courseId=${courseId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!mounted) return;
        setComments(Array.isArray(json?.data) ? json.data : []);
      })
      .catch(() => {
        if (mounted) setComments([]);
      })
      .finally(() => {
        if (mounted) setCommentsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [courseId, contentId]);

  const title = resolved?.media?.title || initialTitle || `Lesson #${contentId}`;
  const isPdf = Boolean(resolved?.media?.isPdf || initialKind === 'pdf');
  const fileUrl = resolved?.media?.fileUrl || '';
  const relatedPdfs: RelatedPdf[] = resolved?.relatedPdfs || [];

  const savedId = `${courseId}:${contentId}`;
  const isSaved = useMemo(() => downloads.some((d) => d.id === savedId), [downloads, savedId]);

  const savedProgress = useMemo(
    () => getWatchProgress(courseId, contentId),
    [courseId, contentId]
  );

  const handleVideoProgress = useCallback(
    (pos: number, dur: number) => {
      saveWatchProgress({
        courseId,
        courseTitle,
        contentId,
        title,
        thumbnail: resolved?.media?.thumbnail,
        position: pos,
        duration: dur,
        completed: dur > 0 && pos / dur >= 0.9,
        updatedAt: Date.now(),
      });
      onProgressUpdated();
    },
    [courseId, courseTitle, contentId, title, resolved?.media?.thumbnail, onProgressUpdated]
  );

  const handleOpenRelatedPdf = async (pdf: RelatedPdf) => {
    setLoadingPdfId(pdf.contentId);
    try {
      const res = await fetch(`/api/resolve?courseId=${courseId}&contentId=${pdf.contentId}`);
      const json: ResolveResponse = await res.json();
      if (json?.ok && json.media?.fileUrl) {
        setActivePdfPreview({ title: pdf.title, url: json.media.fileUrl });
      } else {
        onNavigate({
          name: 'player',
          courseId,
          contentId: pdf.contentId,
          title: pdf.title,
          kind: 'pdf',
          folderId: activeFolderId,
        });
      }
    } catch {
      onNavigate({
        name: 'player',
        courseId,
        contentId: pdf.contentId,
        title: pdf.title,
        kind: 'pdf',
        folderId: activeFolderId,
      });
    } finally {
      setLoadingPdfId(null);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentBody.trim();
    if (!clean || posting) return;
    setPosting(true);
    setStudentName(authorName.trim() || 'Student');
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          contentId,
          authorName: authorName.trim() || 'Student',
          body: clean,
        }),
      });
      const json = await res.json();
      if (json?.success && json?.data) {
        setComments((prev) => [json.data, ...prev]);
        setCommentBody('');
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="relative z-10 mx-auto w-full max-w-[92rem] px-4 pt-6 pb-14 sm:px-6">
      {/* Top Back Bar */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'batch', courseId, tab: 'content' })}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Batch</span>
        </button>

        <span className="truncate text-xs text-zinc-500">
          {courseTitle || `Batch #${courseId}`}
        </span>
      </div>

      {/* Main Two-Column Study Stage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Media + Meta + Related Notes + Comments */}
        <div className="space-y-6 lg:col-span-8">
          {/* Player / PDF Stage */}
          {loading ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0d0d10]">
              <Loader2 className="h-8 w-8 animate-spin text-zinc-200" />
              <p className="mt-3 text-xs text-zinc-400">Resolving HD stream from database...</p>
            </div>
          ) : error ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0d0d10] p-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Stream Temporarily Unavailable
              </p>
              <p className="mt-2 max-w-md text-xs text-zinc-400">{error}</p>
              <button
                type="button"
                onClick={resolveMedia}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry Stream</span>
              </button>
            </div>
          ) : isPdf ? (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0d0d10]">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#141418] px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <FileText className="h-4 w-4 text-zinc-400" />
                  <span className="truncate">{title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/pdf-proxy?url=${encodeURIComponent(fileUrl)}&download=1&name=${encodeURIComponent(title)}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 hover:bg-white whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF</span>
                  </a>
                  <a
                    href={fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 bg-zinc-900 px-3 text-xs text-zinc-200 hover:text-white whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>New Tab</span>
                  </a>
                </div>
              </div>
              <iframe
                src={`/api/pdf-proxy?url=${encodeURIComponent(fileUrl)}`}
                title={title}
                className="h-[68vh] min-h-[460px] w-full bg-zinc-950"
              />
            </div>
          ) : (
            <VideoPlayer
              src={fileUrl}
              poster={resolved?.media?.thumbnail}
              title={title}
              isYouTube={resolved?.media?.isYouTube}
              initialTime={savedProgress?.position || 0}
              onProgress={handleVideoProgress}
            />
          )}

          {/* Title & Action Bar */}
          <div className="hiru-surface rounded-xl p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs text-zinc-500">
                  {isPdf ? 'PDF Study Notes' : 'HD Video Lecture'}
                  {resolved?.media?.isLive ? ' · Live Stream' : ''}
                  {savedProgress?.position ? ` · Last watched at ${formatDuration(savedProgress.position)}` : ''}
                </p>
                <h1 className="font-display mt-1 text-lg font-bold text-white sm:text-xl">
                  {title}
                </h1>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSaveDownload({
                      id: savedId,
                      courseId,
                      courseTitle: courseTitle || `Batch #${courseId}`,
                      contentId,
                      title,
                      kind: isPdf ? 'pdf' : 'video',
                      thumbnail: resolved?.media?.thumbnail,
                      fileUrl: fileUrl || undefined,
                      savedAt: Date.now(),
                    })
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSaved
                      ? 'border-white/25 bg-zinc-800 text-white'
                      : 'bg-zinc-100 border-transparent text-zinc-950 hover:bg-white'
                  }`}
                >
                  {isSaved ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  <span>{isSaved ? 'Saved' : 'Save to Library'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onShare(title)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#17171b] px-3.5 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            {/* Related Class Notes / PDFs */}
            {relatedPdfs.length > 0 && (
              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <h2 className="text-xs font-semibold text-zinc-400">
                  Attached & Related Class Notes ({relatedPdfs.length})
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {relatedPdfs.map((pdf) => (
                    <button
                      key={pdf.contentId}
                      type="button"
                      onClick={() => handleOpenRelatedPdf(pdf)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#16161a] px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate">{pdf.title}</span>
                      </span>
                      {loadingPdfId === pdf.contentId ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-400" />
                      ) : (
                        <span className="shrink-0 text-[11px] text-zinc-400">Open</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Inline Related PDF Drawer if opened */}
          {activePdfPreview && (
            <div className="overflow-hidden rounded-xl border border-white/15 bg-[#111114]">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <span className="truncate text-xs font-semibold text-white">
                  Notes Preview · {activePdfPreview.title}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/pdf-proxy?url=${encodeURIComponent(activePdfPreview.url)}&download=1&name=${encodeURIComponent(activePdfPreview.title)}`}
                    className="rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setActivePdfPreview(null)}
                    className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
              <iframe
                src={`/api/pdf-proxy?url=${encodeURIComponent(activePdfPreview.url)}`}
                title={activePdfPreview.title}
                className="h-[520px] w-full bg-zinc-950"
              />
            </div>
          )}

          {/* Student Comments & Doubts */}
          <section className="hiru-surface rounded-xl p-5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-zinc-400" />
                <h2 className="font-display text-base font-semibold text-white">
                  Doubts & Discussion
                </h2>
              </div>
              <span className="font-mono text-xs text-zinc-500 tabular-nums">
                {comments.length} comments
              </span>
            </div>

            {/* Post Comment Form */}
            <form onSubmit={handlePostComment} className="mt-4 space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Your name"
                  aria-label="Your name"
                  className="h-10 rounded-lg border border-white/10 bg-[#0b0b0e] px-3 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-zinc-400 sm:w-44"
                />
                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Ask a doubt or share a timestamp note..."
                    aria-label="Write a comment"
                    className="h-10 flex-1 rounded-lg border border-white/10 bg-[#0b0b0e] px-3.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-zinc-400"
                  />
                  <button
                    type="submit"
                    disabled={posting || !commentBody.trim()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Post</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Comments Feed */}
            <div className="mt-5 divide-y divide-white/[0.06]">
              {commentsLoading ? (
                <div className="space-y-3 py-3">
                  <div className="hiru-shimmer h-12 w-full rounded-lg" />
                  <div className="hiru-shimmer h-12 w-full rounded-lg" />
                </div>
              ) : comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No doubts posted yet. Start the discussion for this lecture.
                </p>
              ) : (
                comments.map((c) => {
                  const liked = likedIds.includes(c.id);
                  return (
                    <div key={c.id} className="flex items-start gap-3 py-3.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-zinc-900 text-xs font-semibold text-zinc-300">
                        {c.authorName?.slice(0, 1).toUpperCase() || 'S'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-zinc-200">{c.authorName}</span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-500">
                            {new Date(c.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-zinc-300">{c.body}</p>
                        <button
                          type="button"
                          onClick={() => setLikedIds(toggleLikedComment(c.id))}
                          className={`mt-2 inline-flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${
                            liked ? 'text-white font-semibold' : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span className="font-mono tabular-nums">
                            {(c.likes || 0) + (liked ? 1 : 0)}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Right 4 Columns: Folder Playlist Sidebar */}
        <aside className="lg:col-span-4">
          <div className="hiru-surface sticky top-20 overflow-hidden rounded-xl">
            <div className="border-b border-white/[0.08] px-4 py-3.5">
              <h2 className="font-display text-sm font-semibold text-white">
                Chapter Playlist
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                {playlist.length > 0
                  ? `${playlist.length} items in this folder`
                  : 'Browse lectures in this batch'}
              </p>
            </div>

            <div className="max-h-[70vh] divide-y divide-white/[0.06] overflow-y-auto">
              {playlist.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  Return to the batch folder to switch between subjects and chapters.
                </div>
              ) : (
                playlist.map((item, idx) => {
                  const id = Number(item.entity_id || item.data?.id);
                  const active = id === contentId;
                  const itemIsPdf = item.data?.file_type === 1;
                  return (
                    <button
                      key={`${id}-${idx}`}
                      type="button"
                      onClick={() =>
                        onNavigate({
                          name: 'player',
                          courseId,
                          contentId: id,
                          title: item.title,
                          kind: itemIsPdf ? 'pdf' : 'video',
                          folderId: activeFolderId,
                        })
                      }
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.08] text-white'
                          : 'text-zinc-300 hover:bg-white/[0.03]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] tabular-nums ${
                          active
                            ? 'bg-zinc-100 font-bold text-zinc-950'
                            : 'bg-zinc-900 text-zinc-500'
                        }`}
                      >
                        {itemIsPdf ? <FileText className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-medium leading-snug">
                          {item.title}
                        </p>
                        {item.data?.duration ? (
                          <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                            {formatDuration(item.data.duration)}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
