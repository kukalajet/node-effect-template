import { Context, type Effect, Schema } from "effect";

// One plain-text email to one address.
type Email = {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
};

// The email was not sent, for `reason`: the server refused it or could not be
// reached, or no server is configured.
class EmailSendFailed extends Schema.TaggedError<EmailSendFailed>()(
  "EmailSendFailed",
  { reason: Schema.String },
) {}

// Sends the application's email, such as login links and invitations.
class EmailSender extends Context.Service<
  EmailSender,
  {
    readonly send: (email: Email) => Effect.Effect<void, EmailSendFailed>;
  }
>()("@node-effect/application/EmailSender") {}

export { type Email, EmailSender, EmailSendFailed };
