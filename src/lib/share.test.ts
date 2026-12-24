import { describe, expect, test } from "vitest";
import { shareText } from "./share";

const fail = (name: string) => async () => {
  throw new DOMException("no", name);
};

describe("shareText", () => {
  test("يشارك ملفاً نصياً إن قبله المتصفح", async () => {
    let data: ShareData | undefined;
    const outcome = await shareText("log.txt", "abc", { canShare: () => true, share: async (d) => void (data = d) });
    expect(outcome).toBe("shared");
    expect(data!.files![0].name).toBe("log.txt");
    expect(await data!.files![0].text()).toBe("abc");
  });
  test("وإلا يشارك النص", async () => {
    let data: ShareData | undefined;
    await shareText("log.txt", "abc", { canShare: () => false, share: async (d) => void (data = d) });
    expect(data).toMatchObject({ text: "abc" });
  });
  test("دون مشاركة ينسخ", async () => {
    let copied = "";
    const outcome = await shareText("log.txt", "abc", { clipboard: { writeText: async (t) => void (copied = t) } });
    expect([outcome, copied]).toEqual(["copied", "abc"]);
  });
  test("إلغاء المستخدم ليس فشلاً ولا ينسخ", async () => {
    let copied = false;
    const outcome = await shareText("log.txt", "abc", { share: fail("AbortError"), clipboard: { writeText: async () => void (copied = true) } });
    expect([outcome, copied]).toEqual(["cancelled", false]);
  });
  test("فشل المشاركة يسقط إلى النسخ", async () => {
    expect(await shareText("log.txt", "abc", { share: fail("NotAllowedError"), clipboard: { writeText: async () => {} } })).toBe("copied");
  });
  test("إن تعذّر كل شيء يقول ذلك", async () => {
    expect(await shareText("log.txt", "abc", { clipboard: { writeText: fail("NotAllowedError") } })).toBe("failed");
  });
});
