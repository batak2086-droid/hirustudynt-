import { Download, FileText, Play, Trash2 } from 'lucide-react';
import type { AppView, SavedDownloadItem } from '../types';
import { formatDuration } from '../types';
import { SmartImg } from './SmartImg';

interface DownloadsViewProps {
  downloads: SavedDownloadItem[];
  onRemove: (id: string) => void;
  onNavigate: (view: AppView) => void;
}

export function DownloadsView({ downloads, onRemove, onNavigate }: DownloadsViewProps) {
  if (downloads.length === 0) {
    return (
      <div className="hiru-surface mx-auto max-w-xl rounded-xl p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-400">
          <Download className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="font-display text-lg font-semibold text-white">
          Your Downloads Library is Empty
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Save video lectures or PDF notes from any batch to access them quickly from here anytime.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home', tab: 'latest' })}
          className="mt-5 inline-flex h-10 items-center rounded-lg bg-zinc-100 px-5 text-sm font-semibold text-zinc-950 hover:bg-white cursor-pointer"
        >
          Explore Batches
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {downloads.map((item) => {
        const isPdf = item.kind === 'pdf';
        return (
          <div
            key={item.id}
            className="hiru-card flex flex-col justify-between overflow-hidden rounded-xl p-4"
          >
            <div className="flex gap-3.5">
              <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-zinc-950">
                {isPdf ? (
                  <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-300">
                    <FileText className="h-6 w-6" aria-hidden="true" />
                  </div>
                ) : (
                  <SmartImg src={item.thumbnail} alt={item.title} fallbackTitle={item.title} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs text-zinc-500">
                  {isPdf ? 'PDF Notes' : 'Video Lecture'}
                  {item.duration ? ` · ${formatDuration(item.duration)}` : ''}
                </p>
                <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-zinc-100">
                  {item.title}
                </h3>
                <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{item.courseTitle}</p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'player',
                    courseId: item.courseId,
                    contentId: item.contentId,
                    title: item.title,
                    kind: item.kind,
                  })
                }
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
              >
                {isPdf ? <FileText className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPdf ? 'Open PDF' : 'Watch Now'}</span>
              </button>

              {isPdf && item.fileUrl && (
                <a
                  href={`/api/pdf-proxy?url=${encodeURIComponent(item.fileUrl)}&download=1&name=${encodeURIComponent(item.title)}`}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white"
                >
                  Download
                </a>
              )}

              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label="Remove from downloads"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-400 hover:border-white/25 hover:text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
