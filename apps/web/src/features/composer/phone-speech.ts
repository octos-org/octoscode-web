// Browsers also ship this API under webkitSpeechRecognition. Both use the
// browser's recognizer; Octos voice turns already submit a prompt.
export interface Recognizer {
  lang: string;
  continuous: boolean;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechService {
  new (): Recognizer;
  available?(options: {
    langs: string[];
    processLocally: boolean;
  }): Promise<string>;
}
export interface DictationService {
  Recognition: SpeechService;
  local: boolean;
}

export async function phoneSpeechService(
  language: string,
): Promise<DictationService | null> {
  const browser = window as Window & {
    SpeechRecognition?: SpeechService;
    webkitSpeechRecognition?: SpeechService;
  };
  const Recognition =
    browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  if (!window.isSecureContext || !Recognition) return null;
  const permission = await navigator.permissions
    ?.query({ name: "microphone" })
    .catch(() => null);
  if (permission?.state === "denied") return null;
  // Some browsers expose the speech API even on machines with no microphone.
  // Checking device kinds doesn't open a stream or request permission.
  const devices = await navigator.mediaDevices?.enumerateDevices();
  if (!devices?.some((device) => device.kind === "audioinput")) return null;
  // Older mobile engines expose only the recognizer. They report service and
  // permission failures on the first user-initiated start.
  if (!Recognition.available) return { Recognition, local: false };
  const langs = [language];
  if (
    "processLocally" in Recognition.prototype &&
    (await Recognition.available({ langs, processLocally: true })) ===
      "available"
  )
    return { Recognition, local: true };
  if (
    (await Recognition.available({ langs, processLocally: false })) ===
    "available"
  )
    return { Recognition, local: false };
  return null;
}
