import { toBenchStateResponse } from '~/contracts/http/bench/bench-mapper';
import { requireLocal } from '~/server/shared/http/functions/require-local';
import { respond } from '~/server/shared/http/utils/respond';

export function GET() {
  return respond(() => toBenchStateResponse(requireLocal().bench.state()));
}
