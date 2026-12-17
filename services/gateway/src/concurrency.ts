/**
 * Caps how many calls run at once; the rest wait in order. Used per upstream so a burst of
 * clients becomes a short queue in the gateway instead of hundreds of new connections that
 * overflow the upstream's listen backlog (macOS caps it at 128) and come back as ECONNRESET.
 */
export class Limiter {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly max: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((resolve) => this.waiting.push(resolve));
    else this.active += 1;
    try {
      return await task();
    } finally {
      // Hand the slot straight to the next waiter, so `active` stays at the cap.
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}
