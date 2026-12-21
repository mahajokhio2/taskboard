/** An error that carries an HTTP status code. Thrown anywhere, turned into a JSON response by the error handler. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const notFound = (what = "Resource") => new HttpError(404, `${what} not found`);
export const forbidden = (message = "You do not have access to this resource") => new HttpError(403, message);
