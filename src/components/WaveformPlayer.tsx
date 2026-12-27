import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw } from "lucide-react";
import { formatTime, slugifyFilename, type GeneratedTake } from "../lib/scriptData";

interface WaveformPlayerProps {
  take: GeneratedTake;
  onAudioElementReady?: (el: HTMLAudioElement | null) => void;
  onDurationResolved?: (id: string, durationSec: number) => void;
  onPlay?: () => void;
}

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.25, 1.5];
const BAR_COUNT = 96;

export function WaveformPlayer({
  take,
  onAudioElementReady,
  onDurationResolved,
  onPlay,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(take.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take.durationSec || 0);

    let cancelled = false;
    const decodePeaks = async () => {
      try {
        const arrayBuffer = await take.audioBlob.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        if (cancelled) {
          void ctx.close();
          return;
        }
        const channel = decoded.getChannelData(0);
        const step = Math.max(1, Math.floor(channel.length / BAR_COUNT));
        const nextPeaks: number[] = [];
        let maxPeak = 0.01;
        for (let i = 0; i < BAR_COUNT; i++) {
          const start = i * step;
          const end = Math.min(channel.length, start + step);
          let sum = 0;
          for (let j = start; j < end; j++) {
            const abs = Math.abs(channel[j]);
            if (abs > sum) sum = abs;
          }
          if (sum > maxPeak) maxPeak = sum;
          nextPeaks.push(sum);
        }
        const normalized = nextPeaks.map((p) => Math.max(0.08, p / maxPeak));
        setPeaks(normalized);
        setDuration(decoded.duration);
        onDurationResolved?.(take.id, decoded.duration);
        void ctx.close();
      } catch {
        // Fallback waveform if browser cannot decode buffer for preview.
        if (!cancelled) {
          setPeaks(
            Array.from({ length: BAR_COUNT }, (_, idx) =>
              Math.max(0.14, 0.35 + Math.abs(Math.sin(idx * 0.43)) * 0.55),
            ),
          );
        }
      }
    };

    void decodePeaks();
    return () => {
      cancelled = true;
    };
  }, [take.id, take.audioBlob, take.durationSec, onDurationResolved]);

  useEffect(() => {
    const audio = audioRef.current;
    if (onAudioElementReady) {
      onAudioElementReady(audio);
    }
    return () => {
      if (onAudioElementReady) onAudioElementReady(null);
    };
  }, [onAudioElementReady, take.blobUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, take.blobUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || peaks.length === 0) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(200, Math.floor(rect.width));
      const height = 72;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (peaks.length - 1)) / peaks.length);
      const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
      const activeBars = Math.floor(progress * peaks.length);

      for (let i = 0; i < peaks.length; i++) {
        const amp = peaks[i];
        const barHeight = Math.max(6, Math.round(amp * (height - 12)));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        ctx.fillStyle = i <= activeBars && (currentTime > 0 || isPlaying) ? "#2451D1" : "#CBD5E1";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, Math.min(2, barWidth / 2));
        ctx.fill();
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [peaks, currentTime, duration, isPlaying]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  };

  const restart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    void audio.play();
  };

  const seekAtClientX = (clientX: number) => {
    const container = containerRef.current;
    const audio = audioRef.current;
    if (!container || !audio || !duration) return;
    const rect = container.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  };

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = take.blobUrl;
    link.download = `${slugifyFilename(take.label)}-${take.voice.toLowerCase()}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <audio
        ref={audioRef}
        src={take.blobUrl}
        preload="metadata"
        onPlay={() => {
          setIsPlaying(true);
          onPlay?.();
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            onDurationResolved?.(take.id, d);
          }
        }}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 truncate">{take.label}</h3>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>{take.presetName}</span>
            <span aria-hidden="true">·</span>
            <span>{take.voice}</span>
            <span aria-hidden="true">·</span>
            <span>{take.model === "gemini-3.8-flash-tts" ? "Expressive" : "Fast"}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">24 kHz WAV</span>
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
          {formatTime(currentTime)} <span className="text-slate-300">/</span> {formatTime(duration)}
        </div>
      </div>

      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Audio playback timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={(e) => seekAtClientX(e.clientX)}
        onKeyDown={(e) => {
          const audio = audioRef.current;
          if (!audio || !duration) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            audio.currentTime = Math.min(duration, audio.currentTime + 2);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            audio.currentTime = Math.max(0, audio.currentTime - 2);
          }
        }}
        className="w-full h-[72px] cursor-pointer rounded-lg bg-slate-50 px-3 flex items-center select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
      >
        <canvas ref={canvasRef} className="block w-full h-[72px]" />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2451D1] text-white text-sm font-medium hover:bg-[#1E44B3] active:scale-[0.99] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? "Pause" : "Play Take"}</span>
          </button>

          <button
            type="button"
            onClick={restart}
            aria-label="Restart playback"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            title="Change playback speed"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-mono tabular-nums font-medium text-slate-700 hover:border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
          >
            {playbackRate}×
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
        >
          <Download className="w-4 h-4" />
          <span>Download WAV</span>
        </button>
      </div>
    </div>
  );
}
