export type TtsModel = "gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts";

export type BaseVoice = "Puck" | "Fenrir" | "Charon" | "Kore" | "Zephyr";

export interface VoicePreset {
  id: string;
  name: string;
  voice: BaseVoice;
  summary: string;
  stylePrompt: string;
  recommendedModel: TtsModel;
}

export interface ScriptBeat {
  id: string;
  label: string;
  title: string;
  text: string;
}

export interface GeneratedTake {
  id: string;
  label: string;
  presetName: string;
  voice: BaseVoice;
  model: TtsModel;
  stylePrompt: string;
  text: string;
  blobUrl: string;
  audioBlob: Blob;
  durationSec: number;
  createdAt: number;
}

export const ORIGINAL_SCRIPT = `Everyone always wonders what to do if you jump out of a plane and your parachute refuses to open. First of all, screaming is a complete waste of oxygen. Stay calm and follow these three simple steps.

Step one. Calmly take off both of your shoes, slip them onto your hands like tiny wings, and start flapping with total confidence. Then yell at the clouds, "I am switching to creative mode!" Physics gets deeply confused when you announce it loudly, so it will immediately slow your fall down to a gentle breeze.

Step two. If the ground still refuses to cooperate, simply miss the Earth completely. One second before impact, just lean slightly to the left so the entire planet slides harmlessly past your shoulder.

Step three. Land casually on your feet, brush off your jacket, and leave your skydiving instructor a one star review for bad customer service.

So next time someone asks...`;

export const REFERENCE_CLIP_URL =
  "/assets/aistudio/ElevenLabs_2026-12-25T08_08_24_Little_Dude_II_-_Cartoon_Character_pvc_s50_sim75_v4_fc241547.mp3";

export const EXPRESSIVE_SCRIPT = `Everyone always wonders what to do if you jump out of a plane and your parachute refuses to open. First of all, screaming is a complete waste of oxygen. Stay calm and follow these three simple steps.

Step one. <breath> Calmly take off both of your shoes, slip them onto your hands like tiny wings, and start flapping with total confidence. Then yell at the clouds, "I am switching to creative mode!" Physics gets deeply confused when you announce it loudly, so it will immediately slow your fall down to a gentle breeze.

Step two. If the ground still refuses to cooperate, simply miss the Earth completely. <gasp> One second before impact, just lean slightly to the left so the entire planet slides harmlessly past your shoulder.

Step three. Land casually on your feet, brush off your jacket, and leave your skydiving instructor a one star review for bad customer service.

So next time someone asks...`;

export const SCRIPT_BEATS: ScriptBeat[] = [
  {
    id: "intro",
    label: "Beat 1",
    title: "The Setup",
    text: `Everyone always wonders what to do if you jump out of a plane and your parachute refuses to open. First of all, screaming is a complete waste of oxygen. Stay calm and follow these three simple steps.`,
  },
  {
    id: "step-1",
    label: "Beat 2",
    title: "Step One: Creative Mode",
    text: `Step one. Calmly take off both of your shoes, slip them onto your hands like tiny wings, and start flapping with total confidence. Then yell at the clouds, "I am switching to creative mode!" Physics gets deeply confused when you announce it loudly, so it will immediately slow your fall down to a gentle breeze.`,
  },
  {
    id: "step-2",
    label: "Beat 3",
    title: "Step Two: Miss the Earth",
    text: `Step two. If the ground still refuses to cooperate, simply miss the Earth completely. One second before impact, just lean slightly to the left so the entire planet slides harmlessly past your shoulder.`,
  },
  {
    id: "step-3",
    label: "Beat 4",
    title: "Step Three: One-Star Review",
    text: `Step three. Land casually on your feet, brush off your jacket, and leave your skydiving instructor a one star review for bad customer service.`,
  },
  {
    id: "outro",
    label: "Beat 5",
    title: "The Sign-Off",
    text: `So next time someone asks...`,
  },
];

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: "little-dude-reference",
    name: "Little Dude Storyteller",
    voice: "Puck",
    summary: "Reference match · Fast punchy · Bright cartoon",
    stylePrompt:
      "Fast, hyper-expressive young animated male cartoon storyteller with a bright, slightly nasal, cheeky 'little dude' voice. Deliver at a brisk, snappy short-form storytelling pace with razor-sharp forward diction, tight comedic pauses right before punchlines, and lively pitch bounce on every phrase. Keep the narration brisk and animated with deadpan absurdity, explode into a loud, wide-eyed, high-energy cartoon shout on \"I am switching to creative mode!\", then immediately snap back to breezy matter-of-fact confidence for \"Physics gets deeply confused when you announce it loudly.\" End \"So next time someone asks...\" with a brisk, cheeky upward cliffhanger cutoff.",
    recommendedModel: "gemini-3.8-flash-tts",
  },
  {
    id: "saturday-host",
    name: "Saturday Cartoon Host",
    voice: "Puck",
    summary: "Bouncy · Theatrical · Fast comic timing",
    stylePrompt:
      "Upbeat, animated Saturday-morning cartoon voice with crisp exaggerated diction, bouncy pitch swings, playful smug confidence, and snappy comic timing. Shout 'I am switching to creative mode!' with dramatic cartoon energy, then relax into a breezy casual tone.",
    recommendedModel: "gemini-3.8-flash-tts",
  },
  {
    id: "hyper-sidekick",
    name: "Hyper Sidekick",
    voice: "Fenrir",
    summary: "High energy · Wildly expressive · Shouty punchlines",
    stylePrompt:
      "Excited, goofy animated sidekick cartoon voice bursting with frantic optimism and comical confidence. Crisp pauses before punchlines, big vocal lifts on key words, and a loud triumphant yell on 'I am switching to creative mode!'",
    recommendedModel: "gemini-3.8-flash-tts",
  },
  {
    id: "deadpan-professor",
    name: "Deadpan Cartoon Professor",
    voice: "Charon",
    summary: "Pompous · Dry comedy · Mock-serious",
    stylePrompt:
      "Exaggerated, pompous vintage cartoon professor voice delivering completely absurd skydiving advice with absolute academic seriousness and dry comedic timing. Treat 'miss the Earth completely' like a textbook fact.",
    recommendedModel: "gemini-3.8-flash-tts",
  },
  {
    id: "peppy-mascot",
    name: "Peppy Animated Mascot",
    voice: "Zephyr",
    summary: "Bright · Bubbly · Cheerful",
    stylePrompt:
      "Bright, bubbly, endlessly cheerful cartoon mascot giving wildly unrealistic safety instructions like a sunny infomercial host. Enthusiastic, crisp, playful smile in the voice throughout.",
    recommendedModel: "gemini-3.8-flash-tts",
  },
];

export const BASE_VOICES: { id: BaseVoice; note: string }[] = [
  { id: "Puck", note: "Lively" },
  { id: "Fenrir", note: "Bold" },
  { id: "Charon", note: "Deep" },
  { id: "Kore", note: "Crisp" },
  { id: "Zephyr", note: "Bright" },
];

export const VOCAL_TAGS: { tag: string; label: string }[] = [
  { tag: "<laugh>", label: "Laugh" },
  { tag: "<gasp>", label: "Gasp" },
  { tag: "<breath>", label: "Breath" },
  { tag: "<sigh>", label: "Sigh" },
];

export function countWords(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function estimateDurationSeconds(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  // ~172 words/minute for snappy cartoon storytelling pace
  return Math.max(2, Math.round((words / 172) * 60));
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function base64ToBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function slugifyFilename(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "cartoon-voiceover"
  );
}
