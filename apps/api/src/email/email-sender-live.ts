import { Effect, Layer, Option } from "effect";

import { EmailSender, EmailSendFailed } from "@node-effect/application";
import { type AppEnv, type SmtpSettings } from "@node-effect/config";

import { ConsoleEmailSenderLive } from "./console-email-sender.ts";
import { SmtpEmailSenderLive } from "./smtp-email-sender.ts";

// Production without an SMTP server sends nothing: every send fails, and the
// features that email, such as magic-link login, stay off (see the auth design).
const NoEmailSenderLive = Layer.succeed(
  EmailSender,
  EmailSender.of({
    send: () =>
      Effect.fail(
        new EmailSendFailed({ reason: "No SMTP server is configured" }),
      ),
  }),
);

// The sender for where the API runs: SMTP whenever SMTP_HOST is set, and
// otherwise the console in development and nothing in production.
const emailSenderLayer = (
  appEnv: AppEnv,
  smtp: Option.Option<SmtpSettings>,
) => {
  if (Option.isSome(smtp)) return SmtpEmailSenderLive(smtp.value);

  if (appEnv === "development") return ConsoleEmailSenderLive;

  return NoEmailSenderLive;
};

export { emailSenderLayer };
