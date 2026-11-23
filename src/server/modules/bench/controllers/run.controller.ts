import { DeleteRunResponseDTO } from '~/contracts/http/bench/bench';
import { toRunDetailResponse } from '~/contracts/http/bench/bench-mapper';
import { requireLocal } from '~/server/shared/http/functions/require-local';
import { respond } from '~/server/shared/http/utils/respond';

type RunRouteContext = {
  params: Promise<{ pr: string; contestant: string; trial: string }>;
};

export function GET(_request: Request, context: RunRouteContext) {
  return respond(async () => {
    const services = requireLocal();
    const params = await context.params;
    return toRunDetailResponse(services.bench.runDetail(params.pr, params.contestant, Number(params.trial)));
  });
}

export function DELETE(_request: Request, context: RunRouteContext) {
  return respond(async () => {
    const services = requireLocal();
    const params = await context.params;
    const deleted = services.bench.deleteRun(params.pr, params.contestant, Number(params.trial));
    return DeleteRunResponseDTO.parse({ deleted });
  });
}
