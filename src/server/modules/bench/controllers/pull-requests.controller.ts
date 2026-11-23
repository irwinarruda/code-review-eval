import { AddPullRequestRequestDTO } from '~/contracts/http/bench/bench';
import { toPullRequestResponse } from '~/contracts/http/bench/bench-mapper';
import { requireLocal } from '~/server/shared/http/functions/require-local';
import { respond } from '~/server/shared/http/utils/respond';

export function POST(request: Request) {
  return respond(async () => {
    const services = requireLocal();
    const body = AddPullRequestRequestDTO.parse(await request.json());
    return toPullRequestResponse(services.dataset.add(body.repo, body.number).pr);
  });
}
