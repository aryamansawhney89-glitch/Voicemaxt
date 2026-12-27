import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";
import { formatTime } from "../lib/scriptData";

interface ReferenceClipBarProps {
  src: string;
  label: string;
  onAudioPlay?: (el: HTMLAudioElement) => void;
}

export function ReferenceClipBar({ src, label, onAudioPlay }: ReferenceClipBarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setHasError(false);
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || hasError) return;
    if (audio.paused) {
      onAudioPlay?.(audio);
      void audio.play();
    } else {
      audio.pause();
    }
  };

  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap sm:flex-nowrap items-center gap-3">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onError={() => setHasError(true)}
      />

      <button
        type="button"
        disabled={hasError}
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause reference clip" : "Play reference clip"}
        className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 text-xs">
            <Volume2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="font-semibold text-slate-900 truncate">{label}</span>
            <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
              ·
            </span>
            <span className="text-slate-500 hidden sm:inline truncate">
              Matched via voice design
            </span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Reference clip timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const audio = audioRef.current;
            if (!audio || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            audio.currentTime = ratio * duration;
            setCurrentTime(ratio * duration);
          }}
          className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden cursor-pointer"
        >
          <div
            className="h-full bg-slate-700 transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
