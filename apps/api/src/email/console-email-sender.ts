import { Effect, Layer } from "effect";

import { EmailSender } from "@node-effect/application";

// Development only: logs each email, body included, instead of sending it, so
// a login link can be followed from the API's output. Never in production,
// where the body would put a working link in the logs.
const ConsoleEmailSenderLive = Layer.succeed(
  EmailSender,
  EmailSender.of({
    send: (email) =>
      Effect.logInfo("Email not sent: no SMTP server in development").pipe(
        Effect.annotateLogs({
          to: email.to,
          subject: email.subject,
          text: email.text,
        }),
      ),
  }),
);

export { ConsoleEmailSenderLive };
