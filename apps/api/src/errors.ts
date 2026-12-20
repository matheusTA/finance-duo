/** Error with an HTTP status and a message shown to the user (in Portuguese). */
export class HttpError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export function notFound(what: string): HttpError {
  return new HttpError(404, `${what} não encontrado(a).`);
}
