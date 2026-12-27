import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComposerInput } from "./ComposerInput.tsx";

const baseProps = {
  recordKey: "ses-1",
  value: "",
  disabled: false,
  placeholder: "Message Octos",
  paletteId: "pal",
  commandCount: 0,
  selectedCommandId: undefined,
  onChange: () => {},
  onCommandMove: () => {},
  onCommandDismiss: () => {},
  onSubmit: () => {},
  onInterrupt: () => {},
};

describe("ComposerInput follow-up ghost prompt", () => {
  it("shows follow-up suggestion as placeholder and Tab hint when draft is empty", () => {
    const html = renderToStaticMarkup(
      <ComposerInput
        {...baseProps}
        followUpSuggestion="有没有研究过纽约时报记者的家庭背景？"
      />,
    );
    expect(html).toContain(
      'placeholder="有没有研究过纽约时报记者的家庭背景？"',
    );
    expect(html).toContain("<kbd>Tab</kbd>");
    expect(html).toContain("Use follow-up suggestion");
  });

  it("hides follow-up suggestion and Tab hint as soon as the user types anything", () => {
    const html = renderToStaticMarkup(
      <ComposerInput
        {...baseProps}
        value="我自己的问题"
        followUpSuggestion="有没有研究过纽约时报记者的家庭背景？"
      />,
    );
    expect(html).toContain('placeholder="Message Octos"');
    expect(html).not.toContain("<kbd>Tab</kbd>");
  });
});
