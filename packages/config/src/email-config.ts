import { Config, ConfigProvider, Effect, Option, Redacted } from "effect";

// The SMTP server that sends the application's email, and who it is from.
type SmtpSettings = {
  readonly host: string;
  readonly port: number;
  // Port 465 speaks TLS from the start. Any other port must upgrade with
  // STARTTLS, and a server that does not offer it is refused.
  readonly implicitTls: boolean;
  readonly auth: Option.Option<{
    readonly user: string;
    readonly password: Redacted.Redacted;
  }>;
  readonly from: string;
};

const defaultSmtpPort = 587;
const implicitTlsPort = 465;

// Compose passes a variable that .env leaves out as an empty string, so empty
// counts as unset.
const optionalString = (name: string) =>
  Config.option(Config.String(name)).pipe(
    Config.map(Option.filter((value) => value !== "")),
  );

const raw = Config.all({
  host: optionalString("SMTP_HOST"),
  port: Config.option(Config.Port("SMTP_PORT")),
  user: optionalString("SMTP_USER"),
  password: optionalString("SMTP_PASSWORD").pipe(
    Config.map(Option.map(Redacted.make)),
  ),
  from: optionalString("EMAIL_FROM"),
});
type RawSmtpSettings = Config.Success<typeof raw>;

const refuse = (message: string) =>
  Effect.fail(
    new Config.ConfigError(new ConfigProvider.SourceError({ message })),
  );

// The settings when SMTP_HOST is set, refusing a partial set: EMAIL_FROM is
// required with it, SMTP_USER and SMTP_PASSWORD come together, and those three
// mean nothing without SMTP_HOST.
const toSmtpSettings = (settings: RawSmtpSettings) => {
  const { host, port, user, password, from } = settings;

  if (Option.isNone(host)) {
    // SMTP_PORT alone is allowed: Compose always passes its default.
    const stray =
      Option.isSome(user) || Option.isSome(password) || Option.isSome(from);

    if (stray) {
      return refuse("SMTP_USER, SMTP_PASSWORD and EMAIL_FROM need SMTP_HOST");
    }

    return Effect.succeed(Option.none<SmtpSettings>());
  }

  if (Option.isNone(from)) return refuse("SMTP_HOST needs EMAIL_FROM");

  if (Option.isSome(user) !== Option.isSome(password)) {
    return refuse("Set SMTP_USER and SMTP_PASSWORD together, or neither");
  }

  const smtpPort = Option.getOrElse(port, () => defaultSmtpPort);

  const auth = Option.zipWith(user, password, (name, secret) => ({
    user: name,
    password: secret,
  }));

  return Effect.succeed(
    Option.some<SmtpSettings>({
      host: host.value,
      port: smtpPort,
      implicitTls: smtpPort === implicitTlsPort,
      auth,
      from: from.value,
    }),
  );
};

// The SMTP settings, or none when SMTP_HOST is not set. Only the API reads
// them; they are not part of AppConfig, so the worker and the CLI need none.
const emailConfig = raw.pipe(Config.mapEffect(toSmtpSettings));

export { emailConfig, type SmtpSettings };
