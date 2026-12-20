/** Без адресов и идентификаторов. В Performance Timeline остаётся один замер каждого вида. */
export function boardTiming(metric: 'sync' | 'reconnect' | 'ready', start: number) {
  const timeline: Partial<Performance> = performance;
  if (!timeline.measure || !timeline.clearMeasures) return;
  const name = 'whatever:board:' + metric;
  timeline.clearMeasures(name);
  timeline.measure(name, { start });
}
