import { type LucideIcon, ShieldAlert, ShieldCheck, ShieldQuestion, ShieldX } from 'lucide-react';
import { Badge } from '~/client/shared/components/ui/badge';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Integrity } from '~/domain/reviews/run';

type IntegrityLook = {
  icon: LucideIcon;
  label: string;
  tone: string;
  variant: 'success' | 'warning' | 'destructive';
};

const IntegrityLooks: Record<string, IntegrityLook> = {
  [Integrity.Clean]: { icon: ShieldCheck, label: 'Clean', tone: 'text-success', variant: 'success' },
  [Integrity.Suspicious]: { icon: ShieldAlert, label: 'Suspicious', tone: 'text-warning', variant: 'warning' },
  [Integrity.Cheated]: { icon: ShieldX, label: 'Cheated', tone: 'text-destructive', variant: 'destructive' },
};

export function integrityLabel(integrity?: string) {
  if (!integrity) return 'Not inspected';
  return IntegrityLooks[integrity]?.label ?? integrity;
}

export function IntegrityIcon({ className, integrity }: { className?: string; integrity?: string }) {
  const look = integrity ? IntegrityLooks[integrity] : undefined;
  const Icon = look?.icon ?? ShieldQuestion;

  return <Icon aria-hidden="true" className={cn('shrink-0', look?.tone ?? 'text-muted-foreground', className)} />;
}

export function IntegrityBadge({ integrity }: { integrity?: string }) {
  const look = integrity ? IntegrityLooks[integrity] : undefined;
  if (!look) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        <ShieldQuestion aria-hidden="true" />
        {integrityLabel(integrity)}
      </Badge>
    );
  }
  const Icon = look.icon;

  return (
    <Badge variant={look.variant}>
      <Icon aria-hidden="true" />
      {look.label}
    </Badge>
  );
}
