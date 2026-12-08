import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface SmartImgProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SmartImg({ src, alt, className = '', fallbackTitle }: SmartImgProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const cleanSrc = src?.trim();

  if (!cleanSrc || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#19191d] via-[#121215] to-[#0b0b0d] px-4 text-center ${className}`}
      >
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400">
          <BookOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <span className="line-clamp-2 max-w-[200px] text-xs font-medium text-zinc-400">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#121215]">
      {!loaded && <div className="hiru-shimmer absolute inset-0" />}
      <img
        src={cleanSrc}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
}
