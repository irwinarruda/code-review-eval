import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '~/client/shared/components/ui/lib/utils';
import type { ValueOf } from '~/domain/shared/value-of';
import { PalettePicker } from './PalettePicker';
import { ThemeControl } from './ThemeControl';

export const AppPath = {
  Results: '/',
  Bench: '/bench',
} as const;
export type AppPath = ValueOf<typeof AppPath>;

type AppNavLink = {
  href: AppPath;
  label: string;
};

const BrandName = 'Code review eval';

function BrandImage({
  className,
  height,
  name,
  width,
}: {
  className: string;
  height: number;
  name: string;
  width: number;
}) {
  return (
    <>
      <Image
        className={cn(className, 'dark:hidden')}
        src={`/brand/${name}-light.svg`}
        alt={BrandName}
        width={width}
        height={height}
        loading="eager"
      />
      <Image
        className={cn(className, 'hidden dark:block')}
        src={`/brand/${name}-dark.svg`}
        alt={BrandName}
        width={width}
        height={height}
        loading="eager"
      />
    </>
  );
}

function AppBrand() {
  return (
    <Link
      href={AppPath.Results}
      className="flex shrink-0 items-center rounded-md px-2 py-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="max-sm:hidden">
        <BrandImage name="logo" className="h-5 w-auto" width={196} height={20} />
      </span>
      <span className="sm:hidden">
        <BrandImage name="mark" className="size-6.5" width={26} height={26} />
      </span>
    </Link>
  );
}

function AppNavTab({ isActive, link }: { isActive: boolean; link: AppNavLink }) {
  return (
    <Link
      href={link.href}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex h-11 shrink-0 items-center rounded-md px-3 text-muted-foreground text-sm outline-none transition-colors pointer-fine:h-8',
        'hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        'aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand-text'
      )}
    >
      {link.label}
    </Link>
  );
}

export function AppShell({
  activePath,
  children,
  isLocal,
}: {
  activePath: AppPath;
  children: ReactNode;
  isLocal: boolean;
}) {
  const navLinks: AppNavLink[] = [{ href: AppPath.Results, label: 'Results' }];
  if (isLocal) navLinks.push({ href: AppPath.Bench, label: 'Bench' });

  return (
    <>
      <a
        href="#main-content"
        className="fixed top-3 left-3 z-60 -translate-y-24 rounded-md border border-brand/35 bg-card px-3 py-2 text-brand-text text-xs shadow-lg transition-transform focus:translate-y-0 motion-reduce:transition-none"
      >
        Skip to content
      </a>
      <div className="min-viewport-height flex flex-col bg-desk lg:px-8 lg:py-6">
        <div aria-hidden="true" className="fixed inset-x-0 top-0 z-30 hidden h-6 bg-desk lg:block" />
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col lg:rounded-xl lg:shadow-scrim/10 lg:shadow-xl">
          <header className="sticky top-0 z-30 shrink-0 bg-desk lg:top-6">
            <div className="flex h-14 items-center gap-1 border-border border-b bg-card px-2 lg:h-12 lg:rounded-t-xl lg:border lg:px-2.5">
              <AppBrand />
              <nav aria-label="Main" className="ml-1 flex min-w-0 items-center gap-0.5 sm:ml-3">
                {navLinks.map((link) => (
                  <AppNavTab key={link.href} link={link} isActive={link.href === activePath} />
                ))}
              </nav>
              <div className="ml-auto flex shrink-0 items-center gap-0.5">
                <PalettePicker />
                <ThemeControl />
              </div>
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col bg-background outline-none lg:rounded-b-xl lg:border-border lg:border-x lg:border-b"
          >
            <div className="flex w-full min-w-0 flex-1 flex-col px-4 pt-6 pb-12 sm:px-8 lg:pt-8">{children}</div>
          </main>
        </div>
      </div>
    </>
  );
}
