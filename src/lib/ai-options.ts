// Languages the GameHub AI assistant can reply in (RC3).

export const AI_LANGUAGES = [
  { code: "en-IN", label: "English", name: "English" },
  { code: "ml-IN", label: "മലയാളം", name: "Malayalam" },
  { code: "hi-IN", label: "हिन्दी", name: "Hindi" },
  { code: "ta-IN", label: "தமிழ்", name: "Tamil" },
  { code: "te-IN", label: "తెలుగు", name: "Telugu" },
  { code: "kn-IN", label: "ಕನ್ನಡ", name: "Kannada" },
  { code: "bn-IN", label: "বাংলা", name: "Bengali" },
  { code: "mr-IN", label: "मराठी", name: "Marathi" },
  { code: "gu-IN", label: "ગુજરાતી", name: "Gujarati" }
] as const;

export type AiLanguage = (typeof AI_LANGUAGES)[number]["code"];
export const AI_LANGUAGE_CODES = AI_LANGUAGES.map((l) => l.code) as [AiLanguage, ...AiLanguage[]];

export function languageName(code: AiLanguage): string {
  return AI_LANGUAGES.find((l) => l.code === code)?.name ?? "English";
}

/** Languages accepted by Sarvam speech-to-text when transcribing voice input. */
export const SPEECH_LANGUAGES = ["unknown", ...AI_LANGUAGE_CODES] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number];
