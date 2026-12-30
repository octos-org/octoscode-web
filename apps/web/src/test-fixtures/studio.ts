/** Shared input to note allocation, Studio streaming and saved media drafts. */
export const research = {
  id: "n1",
  title: "[Studio: Deep Research] Giant Report",
  markdown: "Orbital radiator thermal rejection analysis.\n\n".repeat(250),
};
export const supporting = [
  {
    id: "n2",
    title: "Thermal Math",
    markdown: "340 W/m^2 radiator flux at 300 K.",
  },
  {
    id: "n3",
    title: "Eclipse Margin",
    markdown: "LEO eclipse cycles require 40% battery margin.",
  },
  {
    id: "n4",
    title: "Launch Economics",
    markdown: "Starship launch cost below $200/kg unlocks scale.",
  },
];

export const podcast = {
  title: "Space Compute",
  content: "Host A: 欢迎回来！\nHost B: 今天聊点干货。",
  noteContext: {
    title: research.title,
    notes: [research, ...supporting],
    count: 1 + supporting.length,
  },
};
export const video = {
  title: "Sunset",
  content:
    "金色夕阳下海浪轻拍黑礁石，慢镜头缓缓推近，伴随轻柔海风与远处海鸥声。",
  sessionId: "studio-video-9e7d0448",
  noteContext: null,
};
