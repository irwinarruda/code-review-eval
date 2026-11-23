import { ZodError } from 'zod';
import { ValidationException } from '~/domain/shared/domain-errors';
import { AppError } from '~/server/shared/errors/application-errors';

function statusOf(error: unknown) {
  if (error instanceof AppError) {
    return error.status;
  }
  if (error instanceof ZodError || error instanceof ValidationException || error instanceof SyntaxError) {
    return 400;
  }
  return 500;
}

export async function respond(work: () => unknown) {
  try {
    return Response.json(await work());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message }, { status: statusOf(error) });
  }
}
