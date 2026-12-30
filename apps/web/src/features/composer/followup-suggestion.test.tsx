import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ComposerInput } from "./ComposerInput.tsx";

const noop = () => undefined;
const followUpSuggestion = "有没有研究过纽约时报记者的家庭背景？";
const baseProps = {
  followUpSuggestion,
  recordKey: "ses-1",
  value: "",
  disabled: false,
  placeholder: "Message Octos",
  paletteId: "pal",
  commandCount: 0,
  selectedCommandId: undefined,
  onChange: noop,
  onCommandMove: noop,
  onCommandDismiss: noop,
  onSubmit: noop,
  onInterrupt: noop,
};

it.each(["", "我自己的问题"])(
  "offers a follow-up only before typing %s",
  (value) => {
    const html = renderToStaticMarkup(
      <ComposerInput {...baseProps} value={value} />,
    );
    const hint = value === "";
    const shown = hint ? followUpSuggestion : baseProps.placeholder;
    expect(html).toContain('placeholder="' + shown + '"');
    expect(html.includes("<kbd>Tab</kbd>")).toBe(hint);
    expect(html.includes("Use follow-up suggestion")).toBe(hint);
  },
);
