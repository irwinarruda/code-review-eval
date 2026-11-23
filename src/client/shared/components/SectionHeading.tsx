import type { ReactNode } from 'react';

export function SectionHeading({
  children,
  count,
  description,
  id,
}: {
  children: ReactNode;
  count?: number;
  description?: ReactNode;
  id: string;
}) {
  return (
    <div className="mb-2 min-w-0">
      <h2 id={id} className="m-0 flex items-center gap-2 font-medium text-foreground text-sm">
        {children}
        {count !== undefined && <span className="font-normal text-muted-foreground">{count}</span>}
      </h2>
      {description && <p className="mt-0.5 max-w-2xl text-pretty text-muted-foreground text-sm">{description}</p>}
    </div>
  );
}
