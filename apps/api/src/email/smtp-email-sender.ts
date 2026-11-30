import { Effect, Layer, Option, Redacted } from "effect";
import { createTransport } from "nodemailer";

import {
  type Email,
  EmailSender,
  EmailSendFailed,
} from "@node-effect/application";
import type { SmtpSettings } from "@node-effect/config";

// What the sender needs from a nodemailer transport, so tests can pass one.
type MailTransport = {
  readonly sendMail: (message: {
    readonly from: string;
    readonly to: string;
    readonly subject: string;
    readonly text: string;
  }) => Promise<unknown>;
};

const reasonOf = (error: unknown) => {
  if (error instanceof Error) return error.message;

  return String(error);
};

// Sends each email through `transport`, from `from`.
const makeSmtpEmailSender = (transport: MailTransport, from: string) =>
  EmailSender.of({
    send: (email: Email) =>
      Effect.tryPromise({
        try: () =>
          transport.sendMail({
            from,
            to: email.to,
            subject: email.subject,
            text: email.text,
          }),
        catch: (error) => new EmailSendFailed({ reason: reasonOf(error) }),
      }).pipe(Effect.asVoid),
  });

// A server that does not answer is given up on after 10 seconds, and one that
// stops answering mid-message after 30, rather than nodemailer's minutes.
const connectionTimeoutMs = 10_000;
const socketTimeoutMs = 30_000;

// An SMTP transport for `settings`, closed with the layer. Off port 465 it
// requires STARTTLS, so a password never crosses the network in clear text.
const SmtpEmailSenderLive = (settings: SmtpSettings) =>
  Layer.effect(
    EmailSender,
    Effect.acquireRelease(
      Effect.sync(() =>
        createTransport({
          host: settings.host,
          port: settings.port,
          secure: settings.implicitTls,
          requireTLS: !settings.implicitTls,
          connectionTimeout: connectionTimeoutMs,
          greetingTimeout: connectionTimeoutMs,
          socketTimeout: socketTimeoutMs,
          ...Option.match(settings.auth, {
            onNone: () => ({}),
            onSome: ({ user, password }) => ({
              auth: { user, pass: Redacted.value(password) },
            }),
          }),
        }),
      ),
      (transport) => Effect.sync(() => transport.close()),
    ).pipe(
      Effect.map((transport) => makeSmtpEmailSender(transport, settings.from)),
    ),
  );

export { type MailTransport, makeSmtpEmailSender, SmtpEmailSenderLive };
