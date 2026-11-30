import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect, Exit, Option, Redacted } from "effect";

import { emailConfig } from "@node-effect/config";

const parse = (env: Record<string, string>) =>
  Effect.exit(emailConfig.parse(ConfigProvider.fromEnv({ env })));

describe("emailConfig", () => {
  it.effect("is none without SMTP_HOST", () =>
    Effect.gen(function* () {
      const exit = yield* parse({});

      assert(Exit.isSuccess(exit));
      assert.isTrue(Option.isNone(exit.value));
    }),
  );

  it.effect("is none when Compose passes every setting empty", () =>
    Effect.gen(function* () {
      const exit = yield* parse({
        SMTP_HOST: "",
        SMTP_PORT: "587",
        SMTP_USER: "",
        SMTP_PASSWORD: "",
        EMAIL_FROM: "",
      });

      assert(Exit.isSuccess(exit));
      assert.isTrue(Option.isNone(exit.value));
    }),
  );

  it.effect("defaults to port 587 with STARTTLS and no login", () =>
    Effect.gen(function* () {
      const exit = yield* parse({
        SMTP_HOST: "smtp.example.com",
        EMAIL_FROM: "App <no-reply@example.com>",
      });

      assert(Exit.isSuccess(exit) && Option.isSome(exit.value));

      const settings = exit.value.value;

      assert.strictEqual(settings.host, "smtp.example.com");
      assert.strictEqual(settings.port, 587);
      assert.isFalse(settings.implicitTls);
      assert.isTrue(Option.isNone(settings.auth));
      assert.strictEqual(settings.from, "App <no-reply@example.com>");
    }),
  );

  it.effect(
    "uses TLS from the start on port 465, with a redacted password",
    () =>
      Effect.gen(function* () {
        const exit = yield* parse({
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: "465",
          SMTP_USER: "mailer",
          SMTP_PASSWORD: "SECRET_SENTINEL",
          EMAIL_FROM: "no-reply@example.com",
        });

        assert(Exit.isSuccess(exit) && Option.isSome(exit.value));

        const settings = exit.value.value;

        assert.isTrue(settings.implicitTls);
        assert(Option.isSome(settings.auth));
        assert.strictEqual(settings.auth.value.user, "mailer");

        assert.strictEqual(
          Redacted.value(settings.auth.value.password),
          "SECRET_SENTINEL",
        );

        assert.notInclude(JSON.stringify(settings), "SECRET_SENTINEL");
      }),
  );

  for (const [name, env] of [
    ["SMTP_HOST without EMAIL_FROM", { SMTP_HOST: "smtp.example.com" }],
    [
      "SMTP_USER without SMTP_PASSWORD",
      {
        SMTP_HOST: "smtp.example.com",
        SMTP_USER: "mailer",
        EMAIL_FROM: "no-reply@example.com",
      },
    ],
    [
      "SMTP_PASSWORD without SMTP_USER",
      {
        SMTP_HOST: "smtp.example.com",
        SMTP_PASSWORD: "secret",
        EMAIL_FROM: "no-reply@example.com",
      },
    ],
    ["EMAIL_FROM without SMTP_HOST", { EMAIL_FROM: "no-reply@example.com" }],
    [
      "a port that is not a port",
      {
        SMTP_HOST: "smtp.example.com",
        SMTP_PORT: "smtp",
        EMAIL_FROM: "no-reply@example.com",
      },
    ],
  ] as const) {
    it.effect(`refuses ${name}`, () =>
      Effect.gen(function* () {
        const exit = yield* parse(env);

        assert.isTrue(Exit.isFailure(exit));
      }),
    );
  }
});
