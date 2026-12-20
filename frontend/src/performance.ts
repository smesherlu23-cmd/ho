import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';

/** Последнее значение за время жизни страницы, только локально в браузере. */
export function observeVitals() {
  const timeline: Partial<Performance> = performance;
  if (!timeline.mark || !timeline.clearMarks) return;
  const record = ({ name, value }: Metric) => {
    const key = 'whatever:' + name;
    performance.clearMarks(key);
    performance.mark(key, { detail: value });
  };
  const options = { reportAllChanges: true };
  onCLS(record, options);
  onLCP(record, options);
  onINP(record, { ...options, durationThreshold: 16 });
}
