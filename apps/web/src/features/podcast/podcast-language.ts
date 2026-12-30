export type PodcastSpeechLanguage =
  "auto" | "chinese" | "english" | "japanese" | "korean";

const STORAGE_KEY = "octos.podcast.speech-lang";

export const PODCAST_LANGUAGE_OPTIONS: readonly {
  value: PodcastSpeechLanguage;
  labelEn: string;
  labelZh: string;
}[] = [
  { value: "auto", labelEn: "Auto-detect", labelZh: "自动识别" },
  { value: "chinese", labelEn: "Chinese (中文)", labelZh: "中文" },
  { value: "english", labelEn: "English", labelZh: "English" },
  { value: "japanese", labelEn: "Japanese (日本語)", labelZh: "日本語" },
  { value: "korean", labelEn: "Korean (한국어)", labelZh: "한국어" },
];

export function readStoredPodcastLanguage(): PodcastSpeechLanguage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (
      raw === "auto" ||
      raw === "chinese" ||
      raw === "english" ||
      raw === "japanese" ||
      raw === "korean"
    ) {
      return raw;
    }
  } catch {
    // ignore storage access errors
  }
  return "auto";
}

export function writeStoredPodcastLanguage(lang: PodcastSpeechLanguage): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage access errors
  }
}

export function resolveDraftLanguage(
  speechLang: PodcastSpeechLanguage,
  content: string,
  uiLanguage: "en" | "zh",
): "en" | "zh" {
  if (speechLang === "chinese") return "zh";
  if (speechLang === "english") return "en";
  if (/[\u4e00-\u9fff]/.test(content)) return "zh";
  if (content.trim().length > 0 && /[A-Za-z]{4,}/.test(content)) return "en";
  return uiLanguage;
}

export function cleanSpokenText(raw: string): string {
  return raw
    .replace(/\[[0-9:,\s-]+\]/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trimAtSentence(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastStop = Math.max(
    slice.lastIndexOf("。"),
    slice.lastIndexOf("！"),
    slice.lastIndexOf("？"),
    slice.lastIndexOf(". "),
    slice.lastIndexOf("; "),
    slice.lastIndexOf("；"),
    slice.lastIndexOf("，"),
  );
  if (lastStop >= Math.floor(maxChars * 0.45)) {
    return slice.slice(0, lastStop + 1).trim();
  }
  return `${slice.trim()}…`;
}

export function draftDialogueFromMarkdown(
  title: string,
  markdown: string,
  speechLang: PodcastSpeechLanguage,
  uiLanguage: "en" | "zh",
): string {
  const lang = resolveDraftLanguage(
    speechLang,
    `${title}\n${markdown}`,
    uiLanguage,
  );
  const lines = markdown
    .split(/\n+/)
    .map((line) => cleanSpokenText(line))
    .filter((line) => line.length >= 16);
  const picks = lines.slice(0, 3);

  if (lang === "zh") {
    const out = [
      `Host A: 欢迎收听本期调研播客，今天我们来聊聊《${trimAtSentence(title, 28)}》。`,
      `Host B: 直接看最核心的发现：${trimAtSentence(picks[0] ?? "这份报告梳理了最关键的事实脉络、数据对比与风险结论。", 68)}`,
    ];
    if (picks[1]) {
      out.push(`Host A: 还有一个关键细节：${trimAtSentence(picks[1], 68)}`);
    }
    if (picks[2]) {
      out.push(`Host B: 总结来看，${trimAtSentence(picks[2], 68)}`);
    }
    out.push("Host A: 完整报告和引用来源可以在工作台随时查看，下期见！");
    return out.join("\n");
  }

  const out = [
    `Host A: Welcome to today's Research Podcast on ${trimAtSentence(title, 48)}.`,
    `Host B: Let's jump into the headline takeaway. ${trimAtSentence(picks[0] ?? "This report breaks down the main evidence, key metrics, and operational risks.", 110)}`,
  ];
  if (picks[1]) {
    out.push(
      `Host A: Another detail worth noting: ${trimAtSentence(picks[1], 110)}`,
    );
  }
  if (picks[2]) {
    out.push(`Host B: To sum it up, ${trimAtSentence(picks[2], 110)}`);
  }
  out.push(
    "Host A: Check the workspace to explore the full report and citations.",
  );
  return out.join("\n");
}
