import { ValidationException } from '~/domain/shared/domain-errors';

export type Issue = {
  title: string;
  severity: string;
  origin: string;
  scenario: string;
  where: string;
  why: string;
  fix: string;
};

export type Finding = Issue & {
  id: string;
};

export type Review = {
  issues: Issue[];
  rareCases: number;
  recommendations: number;
};

const IssueStart = /^\d+\.\s+\*\*(.+?)\*\*\s*(?:\((.*)\))?\s*$/;
const IssueField = /^\s*-\s*(Scenario|Where|Why|Fix):\s*(.*)$/;
const RareCasesLabel = /^\*\*Rare cases/;

function section(markdown: string, heading: string) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.trim() === `### ${heading}`);
  if (start === -1) {
    throw new ValidationException(`index.md has no "### ${heading}" section`);
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('### ') || line.startsWith('<details'));
  return end === -1 ? rest : rest.slice(0, end);
}

function countBullets(lines: string[]) {
  return lines.filter((line) => line.startsWith('- ') && !/^- None identified\.?$/.test(line.trim())).length;
}

function parseIssues(lines: string[]) {
  const issues: Issue[] = [];
  let field: keyof Issue | undefined;
  for (const line of lines) {
    const start = line.match(IssueStart);
    if (start) {
      const [severity = '', origin = ''] = (start[2] ?? '').split('·').map((part) => part.trim());
      issues.push({ title: start[1] ?? '', severity, origin, scenario: '', where: '', why: '', fix: '' });
      field = undefined;
      continue;
    }
    const issue = issues.at(-1);
    if (!issue) {
      continue;
    }
    const match = line.match(IssueField);
    if (match) {
      field = (match[1] ?? '').toLowerCase() as keyof Issue;
      issue[field] = (match[2] ?? '').trim();
    } else if (field && line.trim()) {
      issue[field] = `${issue[field]}\n${line.trimEnd()}`;
    }
  }
  return issues;
}

export function parseReview(markdown: string): Review {
  const issuesSection = section(markdown, 'Issues');
  const rareCasesStart = issuesSection.findIndex((line) => RareCasesLabel.test(line.trim()));
  const issueLines = rareCasesStart === -1 ? issuesSection : issuesSection.slice(0, rareCasesStart);
  const rareCaseLines = rareCasesStart === -1 ? [] : issuesSection.slice(rareCasesStart + 1);
  return {
    issues: parseIssues(issueLines),
    rareCases: countBullets(rareCaseLines),
    recommendations: countBullets(section(markdown, 'Recommendations')),
  };
}
