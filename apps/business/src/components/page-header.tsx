import type { ReactNode } from 'react';

/** The `h1` of a page, what describes it, and its main action. */
export function PageHeader({
  title,
  meta,
  action,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="m-0 break-words font-display text-4xl font-semibold">{title}</h1>
        {meta && <div className="mt-2 flex flex-wrap items-center gap-3 text-muted">{meta}</div>}
      </div>
      {action}
    </div>
  );
}

/** The `h2` of a part of a page, with its action beside it. `id` makes it take the focus. */
export function SectionHeader({
  title,
  id,
  action,
}: {
  title: string;
  id?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-3">
      <h2 className="m-0 text-[1.0625rem] font-medium" {...(id && { id, tabIndex: -1 })}>
        {title}
      </h2>
      {action}
    </div>
  );
}
