import { Check, Circle, LoaderCircle, type LucideIcon, X } from 'lucide-react';
import { Badge } from '~/client/shared/components/ui/badge';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { TaskStatus } from '~/domain/bench/job';

type TaskStatusLook = {
  icon: LucideIcon;
  iconClassName?: string;
  label: string;
  variant: 'outline' | 'info' | 'success' | 'destructive';
};

const TaskStatusLooks: Record<string, TaskStatusLook> = {
  [TaskStatus.Pending]: { icon: Circle, label: 'Pending', variant: 'outline' },
  [TaskStatus.Running]: {
    icon: LoaderCircle,
    iconClassName: 'animate-spin',
    label: 'Running',
    variant: 'info',
  },
  [TaskStatus.Done]: { icon: Check, label: 'Done', variant: 'success' },
  [TaskStatus.Failed]: { icon: X, label: 'Failed', variant: 'destructive' },
};

export function TaskStatusBadge({ status }: { status: string }) {
  const look = TaskStatusLooks[status];
  if (!look) return <Badge variant="outline">{status}</Badge>;
  const Icon = look.icon;

  return (
    <Badge variant={look.variant} className={cn(look.variant === 'outline' && 'text-muted-foreground')}>
      <Icon aria-hidden="true" className={look.iconClassName} />
      {look.label}
    </Badge>
  );
}
