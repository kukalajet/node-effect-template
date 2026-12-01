import { Schema } from "effect";
import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import {
  Email,
  OrganizationSchema,
  Role,
  UserSchema,
} from "@node-effect/domain";

import {
  DatabaseErrorResponse,
  ForbiddenOriginResponse,
  PayloadTooLargeResponse,
  publicError,
  UnsupportedMediaTypeResponse,
} from "../api-schemas.ts";
import { Authentication } from "../authentication.ts";
import { withJsonBodyLimit } from "../json-body-limit.ts";
import { RequestValidation } from "../request-validation.ts";

const StartEmailLoginSchema = Schema.Struct({ email: Email });

// A valid body is a 320-character email at up to 4 UTF-8 bytes per character,
// plus the JSON around it.
const startEmailLoginBodyMaxBytes = 2 * 1024;

// Where an emailed login link points. The API builds the link from it.
const emailCallbackPath = "/auth/email/callback";

// The link's token. Its form is the API's business; the limit only keeps a
// long query string from being hashed.
const EmailCallbackQuery = Schema.Struct({
  token: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
});

// Who is logged in: the user, their organization and their role in it.
const MeResponse = Schema.Struct({
  user: UserSchema,
  organization: OrganizationSchema,
  role: Role,
});

const EmailUnavailableResponse = publicError(
  503,
  "EMAIL_UNAVAILABLE",
  "The login email could not be sent",
);

const AuthApi = HttpApiGroup.make("auth")
  .add(
    HttpApiEndpoint.post("startEmailLogin", "/auth/email/start", {
      payload: StartEmailLoginSchema,
      success: HttpApiSchema.Accepted,
      error: [
        PayloadTooLargeResponse.schema,
        UnsupportedMediaTypeResponse.schema,
        EmailUnavailableResponse.schema,
        DatabaseErrorResponse.schema,
      ],
    })
      .annotate(
        OpenApi.Description,
        "Emails the address a login link. It answers 202 whether or not the address has an account.",
      )
      .pipe(withJsonBodyLimit(startEmailLoginBodyMaxBytes)),
    HttpApiEndpoint.get("emailCallback", emailCallbackPath, {
      query: EmailCallbackQuery,
      success: HttpApiSchema.Empty(302),
      error: DatabaseErrorResponse.schema,
    }).annotate(
      OpenApi.Description,
      "What a login link opens in the browser. It sets the session cookie and redirects to the web app, or redirects there with `login=invalid-link` when the link is unknown, expired or already used.",
    ),
    HttpApiEndpoint.post("logOut", "/auth/logout", {
      success: HttpApiSchema.NoContent,
      error: [ForbiddenOriginResponse.schema, DatabaseErrorResponse.schema],
    }).annotate(
      OpenApi.Description,
      "Ends the session and clears its cookie. It answers 204 without a session too.",
    ),
    HttpApiEndpoint.get("me", "/auth/me", {
      success: MeResponse,
      error: DatabaseErrorResponse.schema,
    }).middleware(Authentication),
  )
  .middleware(RequestValidation);

export {
  AuthApi,
  EmailCallbackQuery,
  emailCallbackPath,
  EmailUnavailableResponse,
  MeResponse,
  StartEmailLoginSchema,
};
