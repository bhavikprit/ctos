/** A request that failed. `status` is the HTTP status, or 0 when no server answered. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}
