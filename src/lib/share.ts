export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

interface ShareTarget {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
}

/** يفتح قائمة المشاركة في الهاتف (واتساب وغيره)، وإن لم تتوفر ينسخ النص. */
export async function shareText(name: string, text: string, target: ShareTarget = navigator): Promise<ShareOutcome> {
  if (target.share) {
    const file = new File([text], name, { type: "text/plain" });
    try {
      await target.share(target.canShare?.({ files: [file] }) ? { files: [file], title: name } : { title: name, text });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  try {
    await target.clipboard!.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
