export class AppError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export class NotFoundException extends AppError {
  constructor(message: string) {
    super(message, 404);
  }
}

export class ConflictException extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}
