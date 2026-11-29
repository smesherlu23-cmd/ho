/** Название приложения: в шапке, на странице входа и в заголовке вкладки браузера. */
export const APP_NAME = 'Whatever';

/**
 * Знак приложения: буква W из линий схемы, вершины которой — узлы. Тот же рисунок, что
 * у значка вкладки (public/favicon.svg), только цвета берутся из темы.
 */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--logo-bg)" />
      <path
        d="M6.5 10.5 11 22l5-9.5 5 9.5 4.5-11.5"
        fill="none"
        stroke="var(--logo-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g stroke="var(--logo-ink)" strokeWidth="1.8">
        <circle cx="6.5" cy="10.5" r="2.6" fill="var(--logo-bg)" />
        <circle cx="16" cy="12.5" r="2.6" fill="var(--logo-accent)" />
        <circle cx="25.5" cy="10.5" r="2.6" fill="var(--logo-bg)" />
      </g>
    </svg>
  );
}

/** Знак и название рядом. */
export function Logo({ size }: { size?: number }) {
  return (
    <>
      <LogoMark size={size} />
      <span>{APP_NAME}</span>
    </>
  );
}
