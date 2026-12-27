import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Trash2,
  Volume2,
} from "lucide-react";
import { ReferenceClipBar } from "./components/ReferenceClipBar";
import { WaveformPlayer } from "./components/WaveformPlayer";
import {
  BASE_VOICES,
  EXPRESSIVE_SCRIPT,
  ORIGINAL_SCRIPT,
  REFERENCE_CLIP_URL,
  SCRIPT_BEATS,
  VOCAL_TAGS,
  VOICE_PRESETS,
  base64ToBlob,
  countWords,
  estimateDurationSeconds,
  formatTime,
  slugifyFilename,
  type BaseVoice,
  type GeneratedTake,
  type TtsModel,
} from "./lib/scriptData";

const HERO_ART_URL = "/src/assets/images/cartoon_skydiver_hero_1798346033764.jpg";

export default function App() {
  const [scriptText, setScriptText] = useState(ORIGINAL_SCRIPT);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(VOICE_PRESETS[0].id);
  const [voice, setVoice] = useState<BaseVoice>(VOICE_PRESETS[0].voice);
  const [model, setModel] = useState<TtsModel>(VOICE_PRESETS[0].recommendedModel);
  const [stylePrompt, setStylePrompt] = useState<string>(VOICE_PRESETS[0].stylePrompt);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingLabel, setGeneratingLabel] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [takes, setTakes] = useState<GeneratedTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const referenceAudioRef = useRef<HTMLAudioElement | null>(null);
  const takesRef = useRef<GeneratedTake[]>([]);

  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);

  // Revoke object URLs on unmount to avoid leaking decoded WAV blobs.
  useEffect(() => {
    return () => {
      for (const take of takesRef.current) {
        URL.revokeObjectURL(take.blobUrl);
      }
    };
  }, []);

  const selectedPreset = useMemo(
    () => VOICE_PRESETS.find((p) => p.id === selectedPresetId) ?? VOICE_PRESETS[0],
    [selectedPresetId],
  );

  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? takes[0] ?? null,
    [takes, activeTakeId],
  );

  const wordCount = useMemo(() => countWords(scriptText), [scriptText]);
  const estimatedSeconds = useMemo(() => estimateDurationSeconds(scriptText), [scriptText]);

  const handleSelectPreset = (presetId: string) => {
    const preset = VOICE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setVoice(preset.voice);
    setStylePrompt(preset.stylePrompt);
    setModel(preset.recommendedModel);
  };

  const handleInsertTag = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScriptText((prev) => `${prev.trimEnd()} ${tag} `);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const before = scriptText.slice(0, start);
    const after = scriptText.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);
    const insertion = `${needsLeadingSpace ? " " : ""}${tag}${needsTrailingSpace ? " " : ""}`;
    const updated = before + insertion + after;
    setScriptText(updated);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = before.length + insertion.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const generateAudio = useCallback(
    async (overrideText?: string, overrideLabel?: string) => {
      const targetText = (overrideText ?? scriptText).trim();
      if (!targetText) {
        setErrorMessage("Please enter a script before generating audio.");
        return;
      }
      if (isGenerating) return;

      setIsGenerating(true);
      setGeneratingLabel(overrideLabel ?? "Full Script");
      setErrorMessage(null);

      try {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: targetText,
            style: stylePrompt.trim(),
            voice,
            model,
            language: "en-US",
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        if (!response.ok || !data.audioBase64) {
          throw new Error(data.error || "Failed to generate voiceover audio.");
        }

        const audioBlob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
        const blobUrl = URL.createObjectURL(audioBlob);
        const takeNumber = takesRef.current.length + 1;

        const newTake: GeneratedTake = {
          id: `${Date.now()}-${takeNumber}`,
          label: overrideLabel
            ? `Take ${takeNumber} · ${overrideLabel}`
            : `Take ${takeNumber} · Full Script`,
          presetName: selectedPreset.name,
          voice,
          model,
          stylePrompt: stylePrompt.trim(),
          text: targetText,
          blobUrl,
          audioBlob,
          durationSec: estimateDurationSeconds(targetText),
          createdAt: Date.now(),
        };

        setTakes((prev) => [newTake, ...prev]);
        setActiveTakeId(newTake.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Something went wrong generating audio.";
        setErrorMessage(msg);
      } finally {
        setIsGenerating(false);
        setGeneratingLabel(null);
      }
    },
    [isGenerating, model, scriptText, selectedPreset.name, stylePrompt, voice],
  );

  // Keyboard shortcuts: Cmd/Ctrl + Enter generates audio; Space toggles play/pause outside inputs.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void generateAudio();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        e.code === "Space" &&
        tag !== "TEXTAREA" &&
        tag !== "INPUT" &&
        tag !== "BUTTON" &&
        activeAudioRef.current
      ) {
        e.preventDefault();
        const audio = activeAudioRef.current;
        if (audio.paused) {
          void audio.play();
        } else {
          audio.pause();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [generateAudio]);

  const handleDurationResolved = useCallback((id: string, durationSec: number) => {
    setTakes((prev) =>
      prev.map((t) => (t.id === id && Math.abs(t.durationSec - durationSec) > 0.2 ? { ...t, durationSec } : t)),
    );
  }, []);

  const handleDeleteTake = (id: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) {
        URL.revokeObjectURL(target.blobUrl);
      }
      const next = prev.filter((t) => t.id !== id);
      if (activeTakeId === id) {
        setActiveTakeId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleDownloadTake = (take: GeneratedTake) => {
    const link = document.createElement("a");
    link.href = take.blobUrl;
    link.download = `${slugifyFilename(take.label)}-${take.voice.toLowerCase()}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleAudioElementReady = useCallback((el: HTMLAudioElement | null) => {
    activeAudioRef.current = el;
  }, []);

  const handleTakePlay = useCallback(() => {
    if (referenceAudioRef.current && !referenceAudioRef.current.paused) {
      referenceAudioRef.current.pause();
    }
  }, []);

  const handleReferencePlay = useCallback((el: HTMLAudioElement) => {
    referenceAudioRef.current = el;
    if (activeAudioRef.current && !activeAudioRef.current.paused) {
      activeAudioRef.current.pause();
    }
  }, []);

  const isExpressiveVersion = scriptText.trim() === EXPRESSIVE_SCRIPT.trim();

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900">
      {/* Top Navigation — strict 3-zone contract */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#script"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ToonVox
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#script"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Script
            </a>
            <a
              href="#player"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Preview
            </a>
            <a
              href="#beats"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Beats
            </a>
            <a
              href="#takes"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Takes
            </a>
          </nav>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void generateAudio()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2451D1] text-white text-sm font-medium hover:bg-[#1E44B3] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>{isGenerating ? "Generating..." : "Generate Audio"}</span>
          </button>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-6 py-8">
        {/* Main two-column workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 items-start">
          {/* Left column: Hero context strip, script editor, player, beats */}
          <div className="space-y-6 min-w-0">
            {/* Editorial Script Header */}
            <section
              id="script"
              className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] items-stretch"
            >
              <div className="p-6 flex flex-col justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
                    Parachute Survival Guide
                  </h1>
                  <p className="text-sm text-slate-600 mt-2 max-w-[54ch] leading-relaxed">
                    Your cartoon script is loaded and ready to voice. Choose a character delivery on
                    the right, preview individual beats, or export the complete take as a WAV file.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                  <span>{SCRIPT_BEATS.length} beats</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{wordCount} words</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    ~{formatTime(estimatedSeconds)} estimated
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedPreset.name}</span>
                </div>
              </div>

              <div className="relative bg-[#1E4A9E] min-h-[168px] md:min-h-full overflow-hidden">
                {!heroImageFailed ? (
                  <img
                    src={HERO_ART_URL}
                    alt="Calm cartoon skydiver wearing blue sneakers on their hands like tiny wings beside fluffy clouds"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-white/90 text-center">
                    <Volume2 className="w-8 h-8 mb-2 opacity-80" />
                    <span className="text-xs font-medium">Cartoon Voiceover Session</span>
                  </div>
                )}
              </div>
            </section>

            {/* Uploaded Style Reference Clip */}
            <ReferenceClipBar
              src={REFERENCE_CLIP_URL}
              label="Reference Clip · Little Dude Storyteller"
              onAudioPlay={handleReferencePlay}
            />

            {/* Error Alert (only rendered on failure) */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm"
              >
                <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">Unable to generate audio</p>
                  <p className="text-red-700 mt-0.5">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-xs font-medium text-red-700 hover:text-red-900 underline cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Script Editor */}
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <label
                  htmlFor="script-editor"
                  className="text-sm font-semibold text-slate-900"
                >
                  Voiceover Script
                </label>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setScriptText(ORIGINAL_SCRIPT)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      !isExpressiveVersion
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptText(EXPRESSIVE_SCRIPT)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isExpressiveVersion
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    With Vocal Cues
                  </button>
                </div>
              </div>

              <textarea
                id="script-editor"
                ref={textareaRef}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                rows={11}
                placeholder="Type or paste the script you want to voice..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2451D1] focus:outline-none focus:ring-2 focus:ring-[#2451D1]/15 resize-y transition-colors"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">Insert cue:</span>
                  {VOCAL_TAGS.map((item) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => handleInsertTag(item.tag)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
                  <span>{scriptText.length}/6000 chars</span>
                  {scriptText !== ORIGINAL_SCRIPT && (
                    <button
                      type="button"
                      onClick={() => setScriptText(ORIGINAL_SCRIPT)}
                      className="inline-flex items-center gap-1 font-sans text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Audio Preview Stage */}
            <section id="player" className="scroll-mt-24">
              {isGenerating ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-full bg-[#2451D1]/10 text-[#2451D1] flex items-center justify-center shrink-0">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      Recording {generatingLabel ?? "voiceover"} as {selectedPreset.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Synthesizing 24 kHz WAV audio with {voice} ({model === "gemini-3.8-flash-tts" ? "Expressive" : "Fast"}).
                    </p>
                  </div>
                </div>
              ) : activeTake ? (
                <WaveformPlayer
                  take={activeTake}
                  onAudioElementReady={handleAudioElementReady}
                  onDurationResolved={handleDurationResolved}
                  onPlay={handleTakePlay}
                />
              ) : (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Ready to generate your first take
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Your generated waveform, speed controls, and WAV download will appear here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void generateAudio()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2451D1] text-white text-sm font-medium hover:bg-[#1E44B3] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" />
                    <span>Generate Take 1</span>
                  </button>
                </div>
              )}
            </section>

            {/* Scene Beats */}
            <section id="beats" className="scroll-mt-24 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900">Script Beats</h2>
                <p className="text-xs text-slate-500">
                  Preview a single section before rendering the full read
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                {SCRIPT_BEATS.map((beat) => (
                  <div
                    key={beat.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{beat.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-900">{beat.title}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {countWords(beat.text)} words
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                        {beat.text}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => void generateAudio(beat.text, beat.title)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-[#2451D1] hover:text-[#2451D1] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Voice Beat</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Takes History */}
            <section id="takes" className="scroll-mt-24 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900">Recorded Takes</h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {takes.length} {takes.length === 1 ? "take" : "takes"}
                </span>
              </div>

              {takes.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <p className="text-sm text-slate-600">No takes recorded yet in this session.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Compare different cartoon voices side by side after generating your first take.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {takes.map((take) => {
                    const isActive = activeTake?.id === take.id;
                    return (
                      <div
                        key={take.id}
                        className={`px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors ${
                          isActive ? "bg-[#2451D1]/[0.04]" : "hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveTakeId(take.id)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              isActive
                                ? "bg-[#2451D1] text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-slate-900 truncate">
                              {take.label}
                            </span>
                            <span className="block text-xs text-slate-500 truncate mt-0.5">
                              {take.presetName} · {take.voice} ·{" "}
                              {take.model === "gemini-3.8-flash-tts" ? "Expressive" : "Fast"}
                            </span>
                          </span>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono tabular-nums text-slate-500 mr-1">
                            {formatTime(take.durationSec)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadTake(take)}
                            aria-label={`Download ${take.label}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTake(take.id)}
                            aria-label={`Delete ${take.label}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right control rail: Voice Direction & Settings */}
          <aside className="bg-white border border-slate-200 rounded-xl p-5 lg:sticky lg:top-24 space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Character Presets</h2>
              <div className="space-y-2">
                {VOICE_PRESETS.map((preset) => {
                  const active = preset.id === selectedPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1] ${
                        active
                          ? "border-[#2451D1] bg-[#2451D1]/[0.05]"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            active ? "text-[#1E44B3]" : "text-slate-900"
                          }`}
                        >
                          {preset.name}
                        </span>
                        <span className="text-xs font-mono text-slate-500 shrink-0">
                          {preset.voice}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{preset.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200 space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">Base Voice</span>
                <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-lg">
                  {BASE_VOICES.map((item) => {
                    const active = voice === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={`${item.id} (${item.note})`}
                        onClick={() => setVoice(item.id)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {item.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">Engine</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setModel("gemini-3.8-flash-tts")}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      model === "gemini-3.8-flash-tts"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Expressive
                  </button>
                  <button
                    type="button"
                    onClick={() => setModel("gemini-3.8-flash-lite-tts")}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      model === "gemini-3.8-flash-lite-tts"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Fast
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="style-direction"
                  className="block text-xs font-medium text-slate-700 mb-2"
                >
                  Voice Direction
                </label>
                <textarea
                  id="style-direction"
                  value={stylePrompt}
                  onChange={(e) => setStylePrompt(e.target.value)}
                  rows={6}
                  placeholder="Describe pitch, pace, energy, or comic timing..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#2451D1] focus:outline-none focus:ring-2 focus:ring-[#2451D1]/15 resize-y transition-colors"
                />
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void generateAudio()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2451D1] text-white text-sm font-medium hover:bg-[#1E44B3] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451D1]"
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                <span>{isGenerating ? "Generating..." : "Generate Cartoon Audio"}</span>
              </button>
              <p className="text-[11px] text-center text-slate-500">
                Tip: press <span className="font-mono">Ctrl+Enter</span> to record a take,{" "}
                <span className="font-mono">Space</span> to play or pause.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
