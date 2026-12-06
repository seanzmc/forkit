// What the Express error handler logs and returns. Kept apart from index.ts so
// it can be tested without starting the server.
//
// Errors can carry request data: body-parser's entity.parse.failed error keeps
// the unparseable body (a Dine Out request carries coordinates) in `body`, and
// Node's JSON.parse message quotes part of the input. The privacy policy says
// coordinates are never logged, so the log line names only the method, route
// template, status and error type, plus stack frames (never the message line)
// for server errors. Clients get a fixed message per status class.

export interface RequestErrorReport {
  status: number;
  logLine: string;
  publicMessage: string;
}

export function describeRequestError(
  err: unknown,
  method: string,
  routeTemplate: string | undefined
): RequestErrorReport {
  const error = (err ?? {}) as {
    status?: unknown;
    statusCode?: unknown;
    type?: unknown;
    name?: unknown;
    stack?: unknown;
  };
  const rawStatus = Number(error.status ?? error.statusCode);
  const status =
    Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  const kind =
    typeof error.type === "string"
      ? error.type
      : typeof error.name === "string"
        ? error.name
        : "Error";

  let logLine = `${method} ${routeTemplate ?? "(unmatched)"} ${status} ${kind}`;
  if (status >= 500 && typeof error.stack === "string") {
    // The first stack line repeats the message; keep only the frames.
    const frames = error.stack
      .split("\n")
      .filter((line) => line.trimStart().startsWith("at "))
      .slice(0, 8);
    if (frames.length) logLine += `\n${frames.join("\n")}`;
  }

  const publicMessage =
    status >= 500
      ? "Internal Server Error"
      : kind === "entity.parse.failed"
        ? "Invalid JSON body"
        : kind === "entity.too.large"
          ? "Request body too large"
          : "Bad request";

  return { status, logLine, publicMessage };
}
