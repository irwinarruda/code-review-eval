import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export type PageBackLink = {
  href: string;
  label: string;
};

export function TerminalPageHeader({
  backLink,
  heading,
  subtitle,
}: {
  backLink?: PageBackLink;
  heading: string;
  subtitle?: ReactNode;
}) {
  return (
    <header className="mb-6 min-w-0">
      {backLink && (
        <Link
          href={backLink.href}
          className="mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-md text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:min-h-0"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {backLink.label}
        </Link>
      )}
      <h1 className="m-0 text-balance break-words font-display font-semibold text-foreground text-title tracking-tight">
        {heading}
      </h1>
      {subtitle && (
        <p className="mt-1 max-w-2xl text-pretty text-muted-foreground text-sm leading-relaxed">{subtitle}</p>
      )}
    </header>
  );
}
