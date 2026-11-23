import { z } from 'zod';
import { AgentSchema } from '~/domain/reviews/agent';
import type { Finding, Issue } from '~/domain/reviews/review';
import { UsageSchema } from '~/domain/reviews/usage';
import { ValidationException } from '~/domain/shared/domain-errors';

export const IssueSchema = z.object({
  title: z.string(),
  severity: z.string(),
  origin: z.string(),
  scenario: z.string(),
  where: z.string(),
  why: z.string(),
  fix: z.string(),
});

export const ClusterSchema = z.object({
  id: z.string(),
  findings: z.array(z.string()),
  representative: IssueSchema,
  variants: z.array(IssueSchema).optional(),
});
export type Cluster = z.infer<typeof ClusterSchema>;

export const ClusterRunSchema = z.object({
  id: z.string(),
  pr: z.string(),
  benchmarkVersion: z.string(),
  clusterer: z.string(),
  agent: AgentSchema,
  harnessVersion: z.string(),
  sandbox: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number(),
  exitCode: z.number(),
  usage: UsageSchema,
  stepCount: z.number(),
  toolCallCount: z.number(),
  flags: z.array(z.string()),
  findingsAssigned: z.number(),
  clustersBefore: z.number(),
  clustersAfter: z.number(),
});
export type ClusterRun = z.infer<typeof ClusterRunSchema>;

export type Assignment = {
  finding: string;
  cluster: string;
};

export function toIssue(finding: Finding): Issue {
  const { id: _id, ...issue } = finding;
  return issue;
}

export function clusterReports(cluster: Cluster): Issue[] {
  return cluster.variants && cluster.variants.length > 0 ? cluster.variants : [cluster.representative];
}

export function applyAssignments(clusters: Cluster[], findings: Map<string, Finding>, assignments: Assignment[]) {
  const assigned = new Set(assignments.map((assignment) => assignment.finding));
  if (assigned.size !== findings.size || assignments.length !== findings.size) {
    throw new ValidationException('assignments.json does not cover every new finding exactly once');
  }
  const result: Cluster[] = clusters.map((cluster) => ({
    ...cluster,
    findings: [...cluster.findings],
    variants: [...clusterReports(cluster)],
  }));
  const created = new Map<string, Cluster>();
  for (const assignment of assignments) {
    const finding = findings.get(assignment.finding);
    if (!finding) {
      throw new ValidationException(`assignments.json names an unknown finding: ${assignment.finding}`);
    }
    const issue = toIssue(finding);
    let cluster = result.find((candidate) => candidate.id === assignment.cluster) ?? created.get(assignment.cluster);
    if (!cluster) {
      if (!assignment.cluster.startsWith('new-')) {
        throw new ValidationException(`assignments.json names an unknown cluster: ${assignment.cluster}`);
      }
      cluster = { id: `c${result.length + 1}`, findings: [], representative: issue, variants: [] };
      created.set(assignment.cluster, cluster);
      result.push(cluster);
    }
    cluster.findings.push(finding.id);
    cluster.variants?.push(issue);
  }
  return result;
}
