import { describe, expect, it } from "vitest";
import {
  detectMermaidKind,
  isMermaidCodeBlock,
  renderSafeMermaidSvg,
  sanitizeMermaidSvg,
} from "./mermaid.ts";

describe("Mermaid diagram detection and safe SVG rendering", () => {
  it("recognizes mermaid, mmd, and Mermaid-syntax flowchart fences only", () => {
    expect(isMermaidCodeBlock("mermaid", "flowchart TD\nA --> B")).toBe(true);
    expect(isMermaidCodeBlock("MERMAID", "sequenceDiagram\nA->>B: hi")).toBe(
      true,
    );
    expect(isMermaidCodeBlock("mmd", "graph LR\nA --> B")).toBe(true);
    expect(
      isMermaidCodeBlock("flowchart", "%% comment\nflowchart LR\nA --> B"),
    ).toBe(true);
    expect(isMermaidCodeBlock("flowchart", "plain text description")).toBe(
      false,
    );
    expect(isMermaidCodeBlock("ts", "const x = 1;")).toBe(false);
    expect(isMermaidCodeBlock(undefined, "flowchart TD\nA --> B")).toBe(false);
  });

  it("detects diagram kinds across comments", () => {
    expect(detectMermaidKind("%% header\nflowchart LR\nA --> B")).toBe(
      "flowchart",
    );
    expect(detectMermaidKind("sequenceDiagram\nA->>B: ping")).toBe("sequence");
    expect(detectMermaidKind("stateDiagram-v2\n[*] --> Idle")).toBe("state");
    expect(detectMermaidKind("classDiagram\nclass A")).toBe("class");
    expect(detectMermaidKind("erDiagram\nUSER ||--o{ NOTE : writes")).toBe(
      "er",
    );
    expect(
      detectMermaidKind("xychart-beta\n  x-axis [Q1, Q2]\n  bar [1, 2]"),
    ).toBe("xychart");
  });

  it("renders CJK flowcharts and other Mermaid diagrams as offline-safe SVGs", () => {
    const light = renderSafeMermaidSvg(
      "flowchart LR\n  A[用户提问] --> B{是否包含流程图}\n  B -->|是| C[渲染 SVG]\n  B -->|否| D[代码高亮]",
      "light",
    );
    expect(light.ok).toBe(true);
    if (light.ok) {
      expect(light.kind).toBe("flowchart");
      expect(light.svg).toContain("<svg");
      expect(light.svg).toContain("用户提问");
      expect(light.svg).not.toContain("@import");
      expect(light.svg).not.toContain("fonts.googleapis.com");
      expect(light.svg).not.toMatch(/<script|foreignObject/i);
    }

    const dark = renderSafeMermaidSvg(
      "sequenceDiagram\n  participant U as User\n  participant O as Octos\n  U->>O: Ask\n  O-->>U: Answer",
      "dark",
    );
    expect(dark.ok).toBe(true);
    if (dark.ok) {
      expect(dark.kind).toBe("sequence");
      expect(dark.svg).toContain("#161616");
      expect(dark.svg).not.toContain("@import");
    }
  });

  it("rejects active SVG content and gracefully reports syntax failures", () => {
    expect(() =>
      sanitizeMermaidSvg("<svg><script>alert(1)</script></svg>"),
    ).toThrow();
    expect(() =>
      sanitizeMermaidSvg("<svg><foreignObject>bad</foreignObject></svg>"),
    ).toThrow();
    expect(() => sanitizeMermaidSvg('<svg onload="alert(1)"></svg>')).toThrow();

    const empty = renderSafeMermaidSvg("   ", "light");
    expect(empty.ok).toBe(false);

    const unsupported = renderSafeMermaidSvg("not valid mermaid %%%", "light");
    expect(unsupported.ok).toBe(false);
  });
});
