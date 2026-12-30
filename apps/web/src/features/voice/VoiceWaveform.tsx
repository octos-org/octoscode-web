import { useEffect, useState } from "react";
import type { VoiceAvatarState } from "./VoiceAvatar.tsx";
import styles from "./VoiceCallView.module.css";

export interface VoiceWaveformProps {
  /** Normalized 0..1 amplitude bins driven directly by live AudioWorklet PCM. */
  bars: readonly number[];
  state: VoiceAvatarState;
  muted?: boolean;
}

const BAR_COUNT = 28;
const SVG_W = 308;
const SVG_H = 54;
const MID_Y = SVG_H / 2;

/**
 * Real-time acoustic waveform visualizer:
 * - Listening: emerald-to-cyan mirrored bars driven by AEC3-cleaned mic PCM.
 * - Speaking: cyan-to-violet mirrored bars + ribbon driven by live speaker PCM.
 * - Thinking: gentle harmonic chime ripple synced with the ding-dong chimes.
 * - Idle: subtle calm acoustic baseline.
 */
export function VoiceWaveform({
  bars,
  state,
  muted = false,
}: VoiceWaveformProps) {
  const [phase, setPhase] = useState(0);
  const animateSynthetic =
    state === "thinking" ||
    state === "transcribing" ||
    state === "connecting" ||
    state === "idle";

  useEffect(() => {
    if (!animateSynthetic) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (now - last >= 45) {
        last = now;
        setPhase((p) => (p + 0.24) % (Math.PI * 20));
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [animateSynthetic]);

  const source =
    state === "speaking"
      ? "speaker"
      : state === "thinking" ||
          state === "transcribing" ||
          state === "connecting"
        ? "thinking"
        : state === "listening" && !muted
          ? "mic"
          : "idle";

  const heights: number[] = [];
  for (let i = 0; i < BAR_COUNT; i += 1) {
    // Soft bell-curve taper at edges so the waveform frames the avatar naturally.
    const pos = (i + 0.5) / BAR_COUNT;
    const edgeWindow = Math.sin(pos * Math.PI);
    const windowWeight = 0.28 + 0.72 * edgeWindow;

    let amp = 0.08;
    if (source === "thinking") {
      const waveA = Math.sin(pos * Math.PI * 3.4 - phase) * 0.5 + 0.5;
      const waveB = Math.cos(pos * Math.PI * 5.2 + phase * 0.7) * 0.5 + 0.5;
      amp = (0.18 + 0.52 * waveA * (0.65 + 0.35 * waveB)) * windowWeight;
    } else if (source === "idle") {
      const breath = Math.sin(pos * Math.PI * 2.2 + phase * 0.45) * 0.5 + 0.5;
      amp = (0.08 + 0.14 * breath) * windowWeight;
    } else {
      const raw = bars[i] ?? 0;
      const floor = 0.1 * windowWeight;
      amp = Math.max(floor, Math.min(1, raw * windowWeight));
    }
    heights.push(Math.max(4, Math.round(amp * (SVG_H - 8))));
  }

  const step = SVG_W / BAR_COUNT;
  const barW = 4.6;
  const gradId =
    source === "speaker"
      ? "voiceWaveSpeakerGrad"
      : source === "thinking"
        ? "voiceWaveThinkGrad"
        : source === "mic"
          ? "voiceWaveMicGrad"
          : "voiceWaveIdleGrad";

  // Smooth central envelope curve connecting bar tips for a glossy voiceprint look
  const topPoints = heights.map((h, i) => {
    const x = i * step + step / 2;
    const y = MID_Y - h / 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const botPoints = heights
    .map((h, i) => {
      const x = i * step + step / 2;
      const y = MID_Y + h / 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .reverse();
  const ribbonPath = `M ${topPoints.join(" L ")} L ${botPoints.join(" L ")} Z`;

  return (
    <div
      className={styles.waveformWrap}
      data-voice-waveform="true"
      data-wave-source={source}
    >
      <svg
        className={styles.waveformSvg}
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Live audio waveform"
      >
        <defs>
          <linearGradient
            id="voiceWaveMicGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor="var(--voice-accent-emerald)" />
            <stop offset="50%" stopColor="var(--voice-accent-cyan)" />
            <stop offset="100%" stopColor="var(--voice-accent-emerald)" />
          </linearGradient>
          <linearGradient
            id="voiceWaveSpeakerGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor="var(--voice-accent-cyan)" />
            <stop offset="50%" stopColor="var(--voice-accent-violet)" />
            <stop offset="100%" stopColor="var(--voice-accent-cyan)" />
          </linearGradient>
          <linearGradient
            id="voiceWaveThinkGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor="var(--voice-accent-violet)" />
            <stop offset="50%" stopColor="var(--voice-accent-amber)" />
            <stop offset="100%" stopColor="var(--voice-accent-cyan)" />
          </linearGradient>
          <linearGradient
            id="voiceWaveIdleGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop
              offset="0%"
              stopColor="var(--voice-accent-cyan)"
              stopOpacity="0.45"
            />
            <stop
              offset="50%"
              stopColor="var(--voice-accent-violet)"
              stopOpacity="0.65"
            />
            <stop
              offset="100%"
              stopColor="var(--voice-accent-cyan)"
              stopOpacity="0.45"
            />
          </linearGradient>
        </defs>

        {/* Soft luminous acoustic ribbon behind the bars */}
        <path
          d={ribbonPath}
          fill={`url(#${gradId})`}
          opacity={source === "idle" ? 0.14 : 0.22}
        />

        {/* Mirrored real-time PCM equalizer bars */}
        {heights.map((h, idx) => {
          const x = idx * step + (step - barW) / 2;
          const y = MID_Y - h / 2;
          return (
            <rect
              key={idx}
              className={styles.waveformBar}
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              width={barW}
              height={h}
              rx={barW / 2}
              fill={`url(#${gradId})`}
            />
          );
        })}
      </svg>
    </div>
  );
}
