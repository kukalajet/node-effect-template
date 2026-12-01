import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit, Option } from "effect";
import { createTransport } from "nodemailer";

import { EmailSender } from "@node-effect/application";

import { emailSenderLayer } from "../email-sender-live.ts";
import {
  type MailTransport,
  makeSmtpEmailSender,
} from "../smtp-email-sender.ts";

const email = {
  to: "ada@example.com",
  subject: "Your login link",
  text: "https://app.example.com/login/abc",
};

const sendWith = (sender: typeof EmailSender.Service) => sender.send(email);

describe("makeSmtpEmailSender", () => {
  it.effect(
    "hands the transport the message, from the configured address",
    () =>
      Effect.gen(function* () {
        const sent: Array<unknown> = [];

        const transport: MailTransport = {
          sendMail: (message) => {
            sent.push(message);

            return Promise.resolve({});
          },
        };

        yield* sendWith(makeSmtpEmailSender(transport, "no-reply@example.com"));

        assert.deepStrictEqual(sent, [
          { from: "no-reply@example.com", ...email },
        ]);
      }),
  );

  it.effect("builds a message nodemailer accepts", () =>
    Effect.gen(function* () {
      const transport = createTransport({ jsonTransport: true });

      yield* sendWith(makeSmtpEmailSender(transport, "no-reply@example.com"));
    }),
  );

  it.effect("fails with the reason when the transport refuses", () =>
    Effect.gen(function* () {
      const transport: MailTransport = {
        sendMail: () => Promise.reject(new Error("550 mailbox unavailable")),
      };

      const failure = yield* Effect.flip(
        sendWith(makeSmtpEmailSender(transport, "no-reply@example.com")),
      );

      assert.strictEqual(failure._tag, "EmailSendFailed");
      assert.strictEqual(failure.reason, "550 mailbox unavailable");
    }),
  );
});

const sendThrough = (layer: ReturnType<typeof emailSenderLayer>) =>
  Effect.exit(
    EmailSender.use((sender) => sender.send(email)).pipe(Effect.provide(layer)),
  );

describe("emailSenderLayer", () => {
  it.effect("logs the email in development without SMTP", () =>
    Effect.gen(function* () {
      const exit = yield* sendThrough(
        emailSenderLayer("development", Option.none()),
      );

      assert.isTrue(Exit.isSuccess(exit));
    }),
  );

  it.effect("fails to build in production without SMTP", () =>
    Effect.gen(function* () {
      const exit = yield* sendThrough(
        emailSenderLayer("production", Option.none()),
      );

      assert(Exit.isFailure(exit));
      assert.include(String(exit.cause), "SMTP_HOST");
    }),
  );

  it.effect("uses SMTP when it is configured, even in development", () =>
    Effect.gen(function* () {
      // Nothing listens on port 1, so the connection is refused at once.
      const exit = yield* sendThrough(
        emailSenderLayer(
          "development",
          Option.some({
            host: "127.0.0.1",
            port: 1,
            implicitTls: false,
            auth: Option.none(),
            from: "no-reply@example.com",
          }),
        ),
      );

      assert(Exit.isFailure(exit));
      assert.include(String(exit.cause), "EmailSendFailed");
    }),
  );
});
