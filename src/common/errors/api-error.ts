/** A refusal this service means to give, with fixed text: nothing from the request is echoed. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly slug: string,
    readonly title: string,
    readonly detail?: string,
    readonly fields: readonly string[] = [],
  ) {
    super(title);
  }

  static unauthorized(): ApiError {
    return new ApiError(401, 'unauthorized', 'Authentication required');
  }

  static forbidden(): ApiError {
    return new ApiError(403, 'forbidden', 'Permission required');
  }

  static badRequest(fields: readonly string[]): ApiError {
    return new ApiError(400, 'bad-request', 'Malformed request', undefined, fields);
  }
}
