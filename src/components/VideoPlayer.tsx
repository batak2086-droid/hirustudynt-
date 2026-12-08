import Hls from 'hls.js';
import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDuration } from '../types';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title: string;
  initialTime?: number;
  isYouTube?: boolean;
  onProgress?: (currentTime: number, duration: number) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function extractYouTubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

export function VideoPlayer({
  src,
  poster,
  title,
  initialTime = 0,
  isYouTube,
  onProgress,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [levels, setLevels] = useState<{ index: number; height: number }[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = Auto
  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ytId = isYouTube || /youtube\.com|youtu\.be/i.test(src) ? extractYouTubeId(src) : null;

  // Attach HLS or direct source
  useEffect(() => {
    if (ytId) return;
    const video = videoRef.current;
    if (!video || !src) return;

    setErrorMsg(null);
    setBuffering(true);
    setLevels([]);
    setCurrentLevel(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls = /\.m3u8(\?|$)/i.test(src);

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const parsedLevels = data.levels
          .map((l, idx) => ({ index: idx, height: l.height }))
          .filter((l) => l.height > 0)
          .sort((a, b) => b.height - a.height);
        setLevels(parsedLevels);
        setBuffering(false);
        if (initialTime > 5) {
          video.currentTime = initialTime;
        }
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setErrorMsg('Stream playback encountered an error. Try refreshing the lecture.');
            setBuffering(false);
          }
        }
      });
    } else {
      video.src = src;
      const onLoaded = () => {
        setBuffering(false);
        if (initialTime > 5) {
          video.currentTime = initialTime;
        }
      };
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, ytId, initialTime]);

  // Report progress periodically
  useEffect(() => {
    if (!onProgress || duration <= 0) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (v && !v.paused && v.currentTime > 0) {
        onProgress(v.currentTime, v.duration || duration);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [onProgress, duration]);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
        setShowSettings(false);
      }
    }, 3200);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      revealControls();
    },
    [revealControls]
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (ytId) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.muted = !v.muted;
          setMuted(v.muted);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ytId, togglePlay, seekBy, toggleFullscreen]);

  if (ytId) {
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`}
          title={title}
          className="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  }

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => {
        if (playing) {
          setShowControls(false);
          setShowSettings(false);
        }
      }}
      className="group relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black select-none"
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
          if (onProgress && videoRef.current && videoRef.current.duration > 0) {
            onProgress(videoRef.current.currentTime, videoRef.current.duration);
          }
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBuffered(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onDurationChange={() => {
          const v = videoRef.current;
          if (v && Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        className="h-full w-full cursor-pointer object-contain bg-black"
      />

      {/* Buffering Spinner */}
      {buffering && !errorMsg && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
          <Loader2 className="h-10 w-10 animate-spin text-white" />
        </div>
      )}

      {/* Center Play Overlay when paused */}
      {!playing && !buffering && !errorMsg && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35 cursor-pointer"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/75 text-white backdrop-blur-md transition-transform hover:scale-105">
            <Play className="ml-1 h-7 w-7 fill-white text-white" />
          </span>
        </button>
      )}

      {/* Error State */}
      {errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 p-6 text-center">
          <p className="text-sm font-medium text-zinc-200">{errorMsg}</p>
        </div>
      )}

      {/* Controls Overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pt-10 pb-3 transition-opacity duration-200 ${
          showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Scrubber */}
        <div className="relative mb-3 flex h-4 cursor-pointer items-center">
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-zinc-700/80">
            <div
              className="absolute inset-y-0 left-0 bg-zinc-500"
              style={{ width: `${Math.min(100, bufferedPct)}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-white"
              style={{ width: `${Math.min(100, progressPct)}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            aria-label="Seek timeline"
            onChange={(e) => {
              const t = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Bottom Control Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-white" />}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Back 10s"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Forward 10s"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCw className="h-4 w-4" />
            </button>

            {/* Volume */}
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  v.muted = !v.muted;
                  setMuted(v.muted);
                }}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                aria-label="Volume"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (videoRef.current) {
                    videoRef.current.volume = val;
                    videoRef.current.muted = val === 0;
                    setMuted(val === 0);
                  }
                }}
                className="w-16 accent-white cursor-pointer"
              />
            </div>

            <span className="ml-1 font-mono text-xs text-zinc-200 tabular-nums whitespace-nowrap">
              {formatDuration(currentTime) || '0:00'} / {formatDuration(duration) || '0:00'}
            </span>
          </div>

          <div className="relative flex items-center gap-1">
            {/* Speed & Quality Menu */}
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-mono font-medium text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{playbackRate}x</span>
              {currentLevel >= 0 && levels.find((l) => l.index === currentLevel) && (
                <span className="hidden sm:inline text-zinc-400">
                  · {levels.find((l) => l.index === currentLevel)?.height}p
                </span>
              )}
            </button>

            {showSettings && (
              <div className="absolute right-0 bottom-12 z-30 w-56 rounded-xl border border-white/15 bg-[#121215]/95 p-3 shadow-2xl backdrop-blur-lg">
                <p className="mb-2 text-[11px] font-semibold text-zinc-400">Playback Speed</p>
                <div className="grid grid-cols-4 gap-1">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setPlaybackRate(sp);
                        if (videoRef.current) videoRef.current.playbackRate = sp;
                      }}
                      className={`h-7 rounded-md font-mono text-xs transition-colors cursor-pointer ${
                        playbackRate === sp
                          ? 'bg-zinc-100 font-semibold text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                {levels.length > 0 && (
                  <>
                    <p className="mt-3 mb-2 text-[11px] font-semibold text-zinc-400">
                      Video Quality
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentLevel(-1);
                          if (hlsRef.current) hlsRef.current.currentLevel = -1;
                        }}
                        className={`h-7 rounded-md px-2.5 text-xs cursor-pointer ${
                          currentLevel === -1
                            ? 'bg-zinc-100 font-semibold text-zinc-950'
                            : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        Auto
                      </button>
                      {levels.map((lvl) => (
                        <button
                          key={lvl.index}
                          type="button"
                          onClick={() => {
                            setCurrentLevel(lvl.index);
                            if (hlsRef.current) hlsRef.current.currentLevel = lvl.index;
                          }}
                          className={`h-7 rounded-md px-2.5 font-mono text-xs cursor-pointer ${
                            currentLevel === lvl.index
                              ? 'bg-zinc-100 font-semibold text-zinc-950'
                              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                          }`}
                        >
                          {lvl.height}p
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* PiP */}
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (v && document.pictureInPictureEnabled) {
                  if (document.pictureInPictureElement) {
                    document.exitPictureInPicture().catch(() => {});
                  } else {
                    v.requestPictureInPicture().catch(() => {});
                  }
                }
              }}
              title="Picture in Picture"
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
