import { useEffect, useState } from "react";
import type { LipSyncViseme } from "./aec3-audio.ts";
import hanliBlinkUrl from "./assets/hanli-blink.webp";
import hanliRestUrl from "./assets/hanli-rest.webp";
import hanliSpeakUrl from "./assets/hanli-speak.webp";
import modernBlinkUrl from "./assets/modern-blink.webp";
import modernRestUrl from "./assets/modern-rest.webp";
import modernSpeakUrl from "./assets/modern-speak.webp";
import nangongBlinkUrl from "./assets/nangong-blink.webp";
import nangongRestUrl from "./assets/nangong-rest.webp";
import nangongSpeakUrl from "./assets/nangong-speak.webp";
import yinyueBlinkUrl from "./assets/yinyue-blink.webp";
import yinyueRestUrl from "./assets/yinyue-rest.webp";
import yinyueSpeakUrl from "./assets/yinyue-speak.webp";
import zilingBlinkUrl from "./assets/ziling-blink.webp";
import zilingRestUrl from "./assets/ziling-rest.webp";
import zilingSpeakUrl from "./assets/ziling-speak.webp";
import styles from "./VoiceCallView.module.css";

export type VoiceAvatarState =
  | "idle"
  | "connecting"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "interrupted";

export type VoiceAvatarPersona =
  "nangong" | "hanli" | "ziling" | "yinyue" | "modern" | "orb";

export interface VoicePersonaMeta {
  id: VoiceAvatarPersona;
  nameZh: string;
  nameEn: string;
  titleZh: string;
  titleEn: string;
  restUrl?: string;
  speakUrl?: string;
  blinkUrl?: string;
}

export const VOICE_PERSONAS: readonly VoicePersonaMeta[] = [
  {
    id: "nangong",
    nameZh: "南宫婉",
    nameEn: "Nangong Wan",
    titleZh: "掩月仙子",
    titleEn: "Moon Maiden",
    restUrl: nangongRestUrl,
    speakUrl: nangongSpeakUrl,
    blinkUrl: nangongBlinkUrl,
  },
  {
    id: "hanli",
    nameZh: "韩立",
    nameEn: "Han Li",
    titleZh: "青衫剑修",
    titleEn: "Jade Cultivator",
    restUrl: hanliRestUrl,
    speakUrl: hanliSpeakUrl,
    blinkUrl: hanliBlinkUrl,
  },
  {
    id: "ziling",
    nameZh: "紫灵",
    nameEn: "Zi Ling",
    titleZh: "紫衣妙音",
    titleEn: "Amethyst Fairy",
    restUrl: zilingRestUrl,
    speakUrl: zilingSpeakUrl,
    blinkUrl: zilingBlinkUrl,
  },
  {
    id: "yinyue",
    nameZh: "银月",
    nameEn: "Yin Yue",
    titleZh: "银发器灵",
    titleEn: "Silver Spirit",
    restUrl: yinyueRestUrl,
    speakUrl: yinyueSpeakUrl,
    blinkUrl: yinyueBlinkUrl,
  },
  {
    id: "modern",
    nameZh: "灵犀",
    nameEn: "Modern",
    titleZh: "现代助手",
    titleEn: "Studio Host",
    restUrl: modernRestUrl,
    speakUrl: modernSpeakUrl,
    blinkUrl: modernBlinkUrl,
  },
  {
    id: "orb",
    nameZh: "流光球",
    nameEn: "Orb",
    titleZh: "灵气光球",
    titleEn: "Fluid Orb",
  },
] as const;

export function parseVoiceAvatarPersona(
  raw: string | null | undefined,
): VoiceAvatarPersona | undefined {
  if (!raw) return undefined;
  if (raw === "portrait") return "nangong";
  const found = VOICE_PERSONAS.find((p) => p.id === raw);
  return found?.id;
}

export interface VoiceAvatarProps {
  state: VoiceAvatarState;
  /** Calm 4-level natural lip-sync (0 = smile, 1 = soft part, 2/3 = warm open vowel). */
  viseme: LipSyncViseme;
  /** 0..4 user microphone input energy level for reactive listening halo. */
  micLevel: 0 | 1 | 2 | 3 | 4;
  /** Selected persona: Xianxia 3D character portraits, modern studio host, or fluid orb. */
  persona?: VoiceAvatarPersona;
  muted?: boolean;
}

/**
 * Doubao / Xianxia 3D Cinema-CG Voice Call Avatar:
 * - Supports 4 "A Record of a Mortal's Journey to Immortality" (凡人修仙传)
 *   inspired 3D characters (南宫婉 / 韩立 / 紫灵 / 银月) + modern host + liquid orb.
 * - Uses pixel-locked feathered lip & blink overlays cross-faded at calm syllable cadence.
 */
export function VoiceAvatar({
  state,
  viseme,
  micLevel,
  persona = "nangong",
  muted = false,
}: VoiceAvatarProps) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (persona === "orb") return;
    let active = true;
    let blinkTimer: number | null = null;
    let reopenTimer: number | null = null;

    const schedule = () => {
      const waitMs = 3600 + Math.floor(Math.random() * 3400);
      blinkTimer = window.setTimeout(() => {
        if (!active) return;
        setBlinking(true);
        reopenTimer = window.setTimeout(() => {
          if (!active) return;
          setBlinking(false);
          schedule();
        }, 155);
      }, waitMs);
    };
    schedule();

    return () => {
      active = false;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (reopenTimer !== null) window.clearTimeout(reopenTimer);
    };
  }, [persona]);

  const isThinking = state === "thinking" || state === "transcribing";
  const isSpeaking = state === "speaking";
  const activeViseme: LipSyncViseme = isSpeaking ? viseme : 0;
  const meta =
    VOICE_PERSONAS.find((p) => p.id === persona) ?? VOICE_PERSONAS[0]!;

  return (
    <div
      className={styles.avatarStage}
      data-voice-state={state}
      data-avatar-persona={persona}
      data-viseme={String(activeViseme)}
      data-mic-level={muted ? "0" : String(micLevel)}
      data-voice-avatar="true"
    >
      {/* Irregular flowing gaseous holographic Xianxia Qi aura (strictly behind foreground character) */}
      <div className={styles.holoAuraField} aria-hidden="true">
        <span className={styles.holoPlumeA} />
        <span className={styles.holoPlumeB} />
        <span className={styles.holoPlumeC} />
        <span className={styles.holoVeil} />

        {/* Organic curling Xianxia spirit-mist ribbons & holographic vapor wisps */}
        <svg
          className={styles.holoWispsSvg}
          viewBox="0 0 380 360"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="holoRibbonGradA"
              x1="8%"
              y1="88%"
              x2="92%"
              y2="14%"
            >
              <stop offset="0%" stopColor="var(--holo-a)" stopOpacity="0" />
              <stop offset="28%" stopColor="var(--holo-a)" stopOpacity="0.88" />
              <stop offset="64%" stopColor="var(--holo-b)" stopOpacity="0.92" />
              <stop offset="100%" stopColor="var(--holo-c)" stopOpacity="0" />
            </linearGradient>
            <linearGradient
              id="holoRibbonGradB"
              x1="92%"
              y1="82%"
              x2="10%"
              y2="18%"
            >
              <stop offset="0%" stopColor="var(--holo-c)" stopOpacity="0" />
              <stop offset="35%" stopColor="var(--holo-b)" stopOpacity="0.82" />
              <stop offset="72%" stopColor="var(--holo-a)" stopOpacity="0.78" />
              <stop offset="100%" stopColor="var(--vc-ink)" stopOpacity="0" />
            </linearGradient>
            <linearGradient
              id="holoRibbonGradC"
              x1="50%"
              y1="95%"
              x2="50%"
              y2="8%"
            >
              <stop offset="0%" stopColor="var(--holo-a)" stopOpacity="0" />
              <stop offset="42%" stopColor="var(--vc-ink)" stopOpacity="0.75" />
              <stop offset="76%" stopColor="var(--holo-c)" stopOpacity="0.85" />
              <stop offset="100%" stopColor="var(--holo-b)" stopOpacity="0" />
            </linearGradient>
            <filter
              id="holoWispGlow"
              x="-35%"
              y="-35%"
              width="170%"
              height="170%"
            >
              <feGaussianBlur stdDeviation="5.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter
              id="holoVaporSoft"
              x="-40%"
              y="-40%"
              width="180%"
              height="180%"
            >
              <feGaussianBlur stdDeviation="11" />
            </filter>
          </defs>

          {/* Soft billowing gaseous vapor plumes drifting asymmetrically */}
          <path
            className={styles.holoVaporPathA}
            d="M28 296 C6 236, 94 214, 72 148 C50 86, 152 38, 224 72 C292 104, 366 78, 344 166 C324 242, 266 254, 294 304"
            stroke="url(#holoRibbonGradA)"
            strokeWidth="26"
            strokeLinecap="round"
            filter="url(#holoVaporSoft)"
          />
          <path
            className={styles.holoVaporPathB}
            d="M352 282 C368 206, 274 202, 296 132 C316 68, 214 34, 146 74 C82 112, 18 104, 42 192 C60 256, 120 260, 86 308"
            stroke="url(#holoRibbonGradB)"
            strokeWidth="22"
            strokeLinecap="round"
            filter="url(#holoVaporSoft)"
          />

          {/* Sinuous Xianxia silk-Qi energy wisps (organic S-wave trails, zero rigid arcs) */}
          <path
            className={styles.holoFilamentA}
            d="M22 286 C76 262, 34 192, 92 152 C148 114, 118 46, 204 54 C284 62, 296 136, 356 116"
            stroke="url(#holoRibbonGradA)"
            strokeWidth="2.4"
            strokeLinecap="round"
            filter="url(#holoWispGlow)"
          />
          <path
            className={styles.holoFilamentB}
            d="M356 274 C296 244, 342 174, 282 138 C226 104, 246 42, 158 58 C84 72, 76 146, 24 134"
            stroke="url(#holoRibbonGradB)"
            strokeWidth="2.1"
            strokeLinecap="round"
            filter="url(#holoWispGlow)"
          />
          <path
            className={styles.holoFilamentC}
            d="M52 312 C112 270, 56 216, 124 176 C192 136, 232 162, 296 102 C330 70, 348 92, 336 146"
            stroke="url(#holoRibbonGradC)"
            strokeWidth="1.6"
            strokeLinecap="round"
            filter="url(#holoWispGlow)"
          />
        </svg>

        {/* Ascending ethereal spiritual Qi motes (灵气光尘) */}
        <div
          className={`${styles.holoMotes} ${isThinking ? styles.holoMotesActive : ""}`}
        >
          <span className={styles.mote1} />
          <span className={styles.mote2} />
          <span className={styles.mote3} />
          <span className={styles.mote4} />
          <span className={styles.mote5} />
          <span className={styles.mote6} />
          <span className={styles.mote7} />
          <span className={styles.mote8} />
        </div>
      </div>

      {persona === "orb" || !meta.restUrl ? (
        /* Liquid Iridescent Aura Orb */
        <div className={styles.fluidOrb} aria-label="Octo Voice Orb" role="img">
          <span className={styles.orbBlobA} aria-hidden="true" />
          <span className={styles.orbBlobB} aria-hidden="true" />
          <span className={styles.orbBlobC} aria-hidden="true" />
          <span className={styles.orbSheen} aria-hidden="true" />
          <span className={styles.orbRim} aria-hidden="true" />
        </div>
      ) : (
        /* Foreground 3D Companion with GPU 32-bit smooth mist fade, lip-sync & blinking */
        <div
          className={styles.portraitFloating}
          data-mouth-viseme={String(activeViseme)}
        >
          <div className={styles.portraitStack}>
            <img
              className={styles.portraitBaseImg}
              src={meta.restUrl}
              alt={`${meta.nameZh} · ${meta.titleZh}`}
              decoding="async"
              draggable={false}
            />
            {meta.blinkUrl ? (
              <img
                className={styles.portraitLayerImg}
                src={meta.blinkUrl}
                alt=""
                aria-hidden="true"
                data-active={blinking && activeViseme === 0 ? "full" : "off"}
                decoding="async"
                draggable={false}
              />
            ) : null}
            {meta.speakUrl ? (
              <img
                className={styles.portraitLayerImg}
                src={meta.speakUrl}
                alt=""
                aria-hidden="true"
                data-active={
                  activeViseme >= 2
                    ? "full"
                    : activeViseme === 1
                      ? "soft"
                      : "off"
                }
                decoding="async"
                draggable={false}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
