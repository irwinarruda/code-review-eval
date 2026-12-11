import { Check, CircleHelp, Clock, type LucideIcon, Split, X } from 'lucide-react';
import { Disputed } from '~/client/modules/results/parsers/Problems';
import { Badge } from '~/client/shared/components/ui/badge';
import { Verdict } from '~/domain/judging/verdict';

type VerdictLook = {
  icon: LucideIcon;
  label: string;
  variant: 'success' | 'info' | 'destructive' | 'warning';
};

const VerdictLooks: Record<string, VerdictLook> = {
  [Verdict.Fix]: { icon: Check, label: 'Confirmed', variant: 'success' },
  [Verdict.Later]: { icon: Clock, label: 'Later', variant: 'info' },
  [Verdict.Reject]: { icon: X, label: 'Rejected', variant: 'destructive' },
  [Verdict.Unsure]: { icon: CircleHelp, label: 'Unsure', variant: 'warning' },
  [Disputed]: { icon: Split, label: 'Disputed', variant: 'warning' },
};

export function VerdictBadge({ verdict }: { verdict?: string }) {
  const look = verdict ? VerdictLooks[verdict] : undefined;
  if (!look) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        {verdict ?? 'Not judged'}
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
