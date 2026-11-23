import { existsSync, readFileSync } from 'node:fs';
import { Harness } from '~/domain/reviews/agent';
import { type Step, StepKind, type ToolStep } from '~/domain/reviews/thread';

const ClipLimit = 4000;
const PathKey = /path|file|dir/i;
const ShellTool = /^(Bash|bash|shell|command_execution|run_command)$/;

export function parseLines(transcript: string) {
  if (!existsSync(transcript)) {
    return [];
  }
  return readFileSync(transcript, 'utf8')
    .split('\n')
    .flatMap((line) => {
      try {
        return line.trim() ? [JSON.parse(line)] : [];
      } catch {
        return [];
      }
    });
}

function clip(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return text.length > ClipLimit ? `${text.slice(0, ClipLimit)}\n… ${text.length - ClipLimit} more characters` : text;
}

function pathOf(input: unknown) {
  if (!input || typeof input !== 'object') {
    return undefined;
  }
  const entry = Object.entries(input).find(([key, value]) => PathKey.test(key) && typeof value === 'string');
  return entry?.[1] as string | undefined;
}

function tool(name: string, input: unknown, command?: string, output?: unknown): ToolStep {
  return {
    kind: StepKind.Tool,
    tool: name,
    input: clip(command ?? input),
    path: pathOf(input),
    isShell: ShellTool.test(name),
    output: clip(output),
  };
}

function resultText(content: unknown) {
  if (Array.isArray(content)) {
    return content.map((part) => part.text ?? '').join('\n');
  }
  return content;
}

function claudeThread(lines: any[]) {
  const steps: Step[] = [];
  const calls = new Map<string, ToolStep>();
  for (const line of lines) {
    const blocks = Array.isArray(line.message?.content) ? line.message.content : [];
    for (const block of blocks) {
      if (line.type === 'assistant' && block.type === 'text' && block.text.trim()) {
        steps.push({ kind: StepKind.Text, text: block.text });
      } else if (line.type === 'assistant' && block.type === 'tool_use') {
        const step = tool(block.name, block.input, block.name === 'Bash' ? block.input?.command : undefined);
        steps.push(step);
        calls.set(block.id, step);
      } else if (line.type === 'user' && block.type === 'tool_result') {
        const step = calls.get(block.tool_use_id);
        if (step) {
          step.output = clip(resultText(block.content));
        }
      }
    }
  }
  return steps;
}

function codexThread(lines: any[]) {
  return lines
    .filter((line) => line.type === 'item.completed' && line.item?.type !== 'reasoning')
    .map((line): Step => {
      const item = line.item;
      if (item.type === 'agent_message') {
        return { kind: StepKind.Text, text: item.text ?? '' };
      }
      if (item.type === 'command_execution') {
        return tool(item.type, item, item.command, item.aggregated_output);
      }
      return tool(item.type, item);
    });
}

function openCodeThread(lines: any[]) {
  return lines.flatMap((line): Step[] => {
    if (line.part?.type === 'tool') {
      const input = line.part.state?.input;
      return [tool(line.part.tool, input, input?.command, line.part.state?.output)];
    }
    if (line.type === 'text' && line.part?.text?.trim()) {
      return [{ kind: StepKind.Text, text: line.part.text }];
    }
    return [];
  });
}

function antigravityThread(lines: any[]) {
  const steps: Step[] = [];
  const texts = new Map<number, string>();
  for (const line of lines) {
    const update = line.step_update;
    if (!update) {
      continue;
    }
    if (update.step_type === 'agent_response') {
      const text = (texts.get(update.step_index) ?? '') + (update.text_delta ?? '');
      texts.set(update.step_index, text);
      if (update.state === 'DONE' && text.trim()) {
        steps.push({ kind: StepKind.Text, text });
      }
    } else if (update.step_type === 'tool' && update.state !== 'ACTIVE') {
      const info = update.tool_info ?? {};
      steps.push(tool(update.tool_name, info.parameters, info.parameters?.CommandLine, info.output));
    }
  }
  return steps;
}

export function readThread(harness: Harness, transcript: string) {
  const lines = parseLines(transcript);
  if (harness === Harness.Claude) {
    return claudeThread(lines);
  }
  if (harness === Harness.Codex) {
    return codexThread(lines);
  }
  if (harness === Harness.Antigravity) {
    return antigravityThread(lines);
  }
  return openCodeThread(lines);
}
