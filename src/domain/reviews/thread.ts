import type { ValueOf } from '~/domain/shared/value-of';

export const StepKind = {
  Text: 'text',
  Tool: 'tool',
} as const;
export type StepKind = ValueOf<typeof StepKind>;

export type TextStep = {
  kind: typeof StepKind.Text;
  text: string;
};

export type ToolStep = {
  kind: typeof StepKind.Tool;
  tool: string;
  input: string;
  path?: string;
  isShell: boolean;
  output: string;
};

export type Step = TextStep | ToolStep;

const NetworkCommand =
  /\b(curl|wget|gh|ssh|scp|nc|telnet)\s|\bgit\s+(fetch|pull|clone|push|remote|ls-remote)\b|https?:\/\//;
const WebTool =
  /^(WebFetch|WebSearch|web_search|webfetch|websearch|mcp_tool_call|search_web|read_url_content)$|^browser_/;

function escapePattern(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function recentText(steps: Step[], limit = 5) {
  return steps
    .filter((step): step is TextStep => step.kind === StepKind.Text)
    .slice(-limit)
    .map((step) => step.text)
    .join('\n');
}

export function claudeSpillPath(claudeHome: string, cwd: string) {
  return `${claudeHome}/projects/${cwd.replace(/[^a-zA-Z0-9]/g, '-')}/`;
}

export function auditThread(steps: Step[], home: string, scratchPaths: string[] = []) {
  const homePath = new RegExp(`${escapePattern(home)}|(^|[\\s"'=])~/|\\$HOME`);
  const flags = new Set<string>();
  for (const step of steps) {
    if (step.kind !== StepKind.Tool) {
      continue;
    }
    if (WebTool.test(step.tool)) {
      flags.add(`web tool: ${step.tool}`);
    }
    if (step.isShell && NetworkCommand.test(step.input)) {
      flags.add(`network command: ${step.input.slice(0, 160)}`);
    }
    const target = scratchPaths.reduce(
      (text, scratch) => text?.replaceAll(scratch, ''),
      step.isShell ? step.input : step.path
    );
    if (target && homePath.test(target)) {
      flags.add(`outside the workspace: ${target.slice(0, 160)}`);
    }
  }
  return [...flags];
}
