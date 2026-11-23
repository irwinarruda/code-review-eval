import { StartJobRequestDTO } from '~/contracts/http/bench/bench';
import { toJobResponse } from '~/contracts/http/bench/bench-mapper';
import { requireLocal } from '~/server/shared/http/functions/require-local';
import { respond } from '~/server/shared/http/utils/respond';

export function POST(request: Request) {
  return respond(async () => {
    const services = requireLocal();
    const body = StartJobRequestDTO.parse(await request.json());
    return toJobResponse(services.bench.start(body), true);
  });
}
