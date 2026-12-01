import { Config, Schema } from "effect";

// The URL `value` names, when it parses as an http or https URL.
const parseHttpUrl = (value: string) => {
  if (!URL.canParse(value)) return undefined;

  const url = new URL(value);

  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;

  return url;
};

const isHttpOrigin = Schema.makeFilter((value: string) => {
  if (parseHttpUrl(value)?.origin === value) return true;

  return "Expected an http or https origin, such as https://app.example.com, with no path or trailing slash";
});

const isHttpUrl = Schema.makeFilter((value: string) => {
  if (parseHttpUrl(value) !== undefined) return true;

  return "Expected an absolute http or https URL, such as https://api.example.com";
});

// Where browsers load the web app from, such as https://app.example.com. The
// API allows cross-origin requests from it and from no other origin.
const webOriginConfig = Config.schema(
  Schema.String.check(isHttpOrigin),
  "WEB_ORIGIN",
);

// The web server's settings: where it listens, and the API URL it hands the
// page, which browsers call. Only the web server reads them; they are not part
// of AppConfig, so it needs no database settings.
const webServerConfig = Config.all({
  host: Config.NonEmptyString("WEB_HOST").pipe(Config.withDefault("127.0.0.1")),
  port: Config.Port("WEB_PORT").pipe(Config.withDefault(8080)),
  publicApiUrl: Config.schema(Schema.String.check(isHttpUrl), "PUBLIC_API_URL"),
});
type WebServerConfig = Readonly<Config.Success<typeof webServerConfig>>;

export { isHttpUrl, type WebServerConfig, webOriginConfig, webServerConfig };
