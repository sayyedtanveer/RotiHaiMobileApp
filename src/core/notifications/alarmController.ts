type Playback = { pause(): void; remove(): void };

export function createOrderAlarm(
  maxMs: number,
  prepare: () => Promise<(() => Playback) | undefined>,
  isForeground: () => boolean,
) {
  let active: { orderId: string; player?: Playback; timer?: ReturnType<typeof setTimeout> } | undefined;
  function stop(orderId?: string) {
    if (!active || (orderId && active.orderId !== orderId)) return;
    const previous = active;
    active = undefined;
    clearTimeout(previous.timer);
    try { previous.player?.pause(); } catch { /* Native player may already be interrupted. */ }
    try { previous.player?.remove(); } catch { /* Native player may already be released. */ }
  }
  return {
    current: () => active?.orderId,
    stop,
    async play(orderId: string, expiresAt = Infinity) {
      if (!isForeground() || expiresAt <= Date.now() || active?.orderId === orderId) return;
      stop();
      const attempt: NonNullable<typeof active> = { orderId };
      active = attempt;
      attempt.timer = setTimeout(() => stop(orderId), Math.min(maxMs, expiresAt - Date.now()));
      try {
        const launch = await prepare();
        if (attempt !== active) return;
        if (!launch || !isForeground() || expiresAt <= Date.now()) { stop(orderId); return; }
        attempt.player = launch();
      } catch {
        if (attempt === active) stop(orderId);
      }
    },
  };
}
