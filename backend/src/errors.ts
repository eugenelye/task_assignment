// An error that carries the HTTP status code it should produce.
//
// Services throw this when a request breaks a rule and the client needs a
// specific status code. The controller's handleError sends err.statusCode
// and err.message to the client.
//
// Example: throw new AppError(409, 'Cannot assign yet: ...')
export class AppError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);            // sets this.message (Error's own constructor)
    this.name = 'AppError';    // shows as "AppError: ..." in logs instead of "Error: ..."
    this.statusCode = statusCode;
  }
}
