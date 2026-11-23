import { AddPullRequestRequestDTO } from '~/contracts/http/bench/bench';

const PullRequestUrl = /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/;

export function parsePullRequestInput(repo: string, number: string): AddPullRequestRequestDTO | undefined {
  const url = PullRequestUrl.exec(repo);
  const parsed = AddPullRequestRequestDTO.safeParse({
    repo: url?.[1] ?? repo.trim(),
    number: Number(url?.[2] ?? number),
  });
  return parsed.success ? parsed.data : undefined;
}
