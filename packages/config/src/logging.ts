import {
  Config,
  Context,
  Effect,
  Formatter,
  Layer,
  Logger,
  References,
  Tracer,
} from "effect";

const logLevelConfig = Config.LogLevel("LOG_LEVEL").pipe(
  Config.withDefault("Info"),
);

// The span's ids, so every line a request logs carries its access log line's
// trace id.
const jsonLine = Logger.make((options) => {
  const line = Logger.formatStructured.log(options);
  const span = Context.getOrUndefined(options.fiber.context, Tracer.ParentSpan);

  if (span === undefined) return Formatter.formatJson(line);

  return Formatter.formatJson({
    ...line,
    traceId: span.traceId,
    spanId: span.spanId,
  });
});

// tracerLogger stays, so a trace exporter added later shows each line as an
// event on its span; the README's Caveats say what it must redact. runMain's
// reporting is off, so an invalid LOG_LEVEL is logged here.
const loggingWith = (jsonLogger: Logger.Logger<unknown, void>) => {
  const loggers = Logger.layer([jsonLogger, Logger.tracerLogger]);

  return Layer.unwrap(
    Effect.map(logLevelConfig, (level) =>
      Layer.mergeAll(loggers, Layer.succeed(References.MinimumLogLevel, level)),
    ).pipe(
      Effect.tapCause((cause) =>
        Effect.logError("Invalid logging configuration", cause),
      ),
      Effect.provide(loggers),
    ),
  );
};

const LoggingLive = loggingWith(Logger.withConsoleLog(jsonLine));

// The CLI's standard output carries what a command prints.
const StderrLoggingLive = loggingWith(Logger.withConsoleError(jsonLine));

export { LoggingLive, StderrLoggingLive };
