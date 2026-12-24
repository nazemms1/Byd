type Page = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/** يبقي الشاشة مضاءة. المتصفح يحرر القفل عند إخفاء الصفحة، فنطلبه من جديد عند العودة. */
export class WakeLockKeeper {
  private wanted = false;
  private lock: WakeLockSentinel | null = null;

  constructor(
    private readonly request: () => Promise<WakeLockSentinel>,
    private readonly page: Page,
    private readonly onChange: (held: boolean) => void,
  ) {}

  async start() {
    this.wanted = true;
    this.page.addEventListener("visibilitychange", this.acquire);
    await this.acquire();
  }

  async stop() {
    this.wanted = false;
    this.page.removeEventListener("visibilitychange", this.acquire);
    await this.lock?.release();
  }

  private acquire = async () => {
    if (!this.wanted || this.lock || this.page.visibilityState !== "visible") return;
    try {
      const lock = await this.request();
      if (!this.wanted || this.lock) return void (await lock.release());
      this.lock = lock;
      lock.addEventListener("release", () => {
        this.lock = null;
        this.onChange(false);
      });
      this.onChange(true);
    } catch {
      this.onChange(false); // مثل وضع توفير البطارية
    }
  };
}
