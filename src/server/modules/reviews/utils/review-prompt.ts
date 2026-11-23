import type { PullRequest } from '~/domain/dataset/pull-request';
import type { Workspace } from '~/server/shared/gateways/workspace';

export const ReviewDirectory = '.reviews/001-eval';

export function reviewPrompt(skill: string, pr: PullRequest, workspace: Workspace) {
  const setup = {
    repo_root: workspace.repo,
    current_branch: 'pr',
    has_uncommitted_changes: false,
    defaulted_to_local_changes: false,
    review_mode: 'pr',
    target_branch: 'base',
    defaulted_target_branch: false,
    ignored_target_branch: null,
    target_commit: workspace.base,
    current_commit: workspace.head,
    review_range: `${workspace.base}...${workspace.head}`,
    reads_worktree: true,
    pr: { title: pr.title, body: pr.body },
    changed_files: workspace.changedFiles,
    untracked_files: [],
    translation_language_code: null,
    pr_comment_requested: false,
    review_dir_name: '001-eval',
    review_dir: ReviewDirectory,
    review_dir_absolute: `${workspace.repo}/${ReviewDirectory}`,
  };
  return [
    'You are running a code review as review automation. Follow the code-review skill below exactly. It is given inline: do not look for it on disk.',
    'Setup was already run, and its result is below. Do not run the setup helper and do not fetch. This repository has no remote: do not use the network or the GitHub CLI, and do not read anything outside the repository working directory. Do not post a PR comment and do not translate the review. You are done when `index.md` is written in the review directory.',
    `setup_result:\n\n\`\`\`json\n${JSON.stringify(setup, null, 2)}\n\`\`\``,
    `<skill>\n${skill}\n</skill>`,
  ].join('\n\n');
}
