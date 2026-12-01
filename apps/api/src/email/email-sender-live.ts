import { Config, ConfigProvider, Effect, Layer, Option } from "effect";

import { EmailSender } from "@node-effect/application";
import { type AppEnv, type SmtpSettings } from "@node-effect/config";

import { ConsoleEmailSenderLive } from "./console-email-sender.ts";
import { SmtpEmailSenderLive } from "./smtp-email-sender.ts";

// Login emails a link, and production has no console to read it from, so the
// API does not start there without an SMTP server.
const NoEmailSenderLive = Layer.effect(
  EmailSender,
  Effect.fail(
    new Config.ConfigError(
      new ConfigProvider.SourceError({
        message:
          "Login by email needs an SMTP server in production: set SMTP_HOST and EMAIL_FROM",
      }),
    ),
  ),
);

// The sender for where the API runs: SMTP whenever SMTP_HOST is set, and
// otherwise the console in development. Production without SMTP fails to
// build.
const emailSenderLayer = (
  appEnv: AppEnv,
  smtp: Option.Option<SmtpSettings>,
) => {
  if (Option.isSome(smtp)) return SmtpEmailSenderLive(smtp.value);

  if (appEnv === "development") return ConsoleEmailSenderLive;

  return NoEmailSenderLive;
};

export { emailSenderLayer };
