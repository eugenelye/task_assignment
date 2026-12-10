import type { ReactNode } from 'react';

// Title + optional subtitle, used at the top of every page.
// subtitle is a ReactNode (not just a string), so a page could also pass styled content.
export default function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: ReactNode;
}) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
    </div>
  );
}
