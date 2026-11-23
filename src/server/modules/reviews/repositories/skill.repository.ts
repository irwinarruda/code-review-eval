import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Paths } from '~/server/shared/config/paths';

export class SkillRepository {
  constructor(private readonly paths: Paths) {}

  load(name: string) {
    const text = readFileSync(join(this.paths.skills, name, 'SKILL.md'), 'utf8');
    return {
      text: text.replace('$ARGUMENTS', 'Supplied by the caller below.'),
      hash: createHash('sha256').update(text).digest('hex').slice(0, 12),
    };
  }
}
