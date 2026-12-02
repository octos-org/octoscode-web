import { expect, test } from "@playwright/test";
import { connect, connectZh, submitWithEnter } from "./fixture-session";
import { observeSent } from "./turn-observers";

const folder = "/tmp/t0924-nomodel";

for (const locale of ["en", "zh-CN"]) {
  test.describe(locale, () => {
    const zh = locale === "zh-CN";
    test.use({ locale, ...(zh && { viewport: { width: 390, height: 844 } }) });

    test("opens Models after a missing-model refusal and retries the same folder", async ({
      page,
    }) => {
      const opens = observeSent(page, "session/open");
      if (zh) await connectZh(page);
      else await connect(page);
      const path = page.getByLabel(
        zh ? "服务器工作区路径" : "Server workspace path",
      );
      await submitWithEnter(path, folder);
      const alert = page.getByRole("alert");
      await expect(alert).toContainText(
        "requires the routed profile to have an LLM selection",
      );
      await alert
        .getByRole("button", {
          name: zh ? "打开模型设置" : "Open model settings",
        })
        .press("Enter");
      const settings = page.getByRole("dialog");
      await expect(
        settings.getByRole("button", {
          name: zh ? "模型" : "Models",
          exact: true,
        }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(settings).toBeHidden();
      await expect(path).toHaveValue(folder);
      await path.press("Enter");
      await expect
        .poll(() => opens().filter((params) => params.cwd === folder).length)
        .toBe(2);
    });
  });
}
