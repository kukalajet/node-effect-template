import { assert, describe, it } from "@effect/vitest";
import { Context, type Duration, Effect, Layer, Schema } from "effect";
import { HttpClient, type HttpClientRequest } from "effect/http";
import { TestClock } from "effect/testing";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  DatabaseErrorResponse,
  UserAlreadyExistsResponse,
} from "@node-effect/api-contract";
import { CreateUserSchema } from "@node-effect/domain";

import {
  apiClientOver,
  jsonResponse,
} from "../../../api/test/http-client.fixtures.ts";
import { UsersPage } from "../users-page.ts";

type SentUser = {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly createdAt: string;
};

const grace: SentUser = {
  id: "7f0c1a52-3c8e-4c39-9a52-6a3a0f5e1b2c",
  email: "grace@example.com",
  displayName: "Grace Hopper",
  createdAt: "2026-11-01T09:00:00.000Z",
};

const ada: SentUser = {
  id: "0b6e7a8c-1d2f-4e3a-8b4c-5d6e7f8a9b0c",
  email: "ada@example.com",
  displayName: "Ada Lovelace",
  createdAt: "2026-11-02T09:00:00.000Z",
};

const createLatency = "1 second";

const listLatency = "2 seconds";

// `Command.afterRefetch`'s budget in users-page.ts, and a list slower than it.
const refetchBudget = "5 seconds";
const slowListLatency = "8 seconds";

const requestBody = (request: HttpClientRequest.HttpClientRequest) => {
  if (request.body._tag !== "Uint8Array") {
    throw new Error(`Expected a JSON body, got ${request.body._tag}`);
  }

  return JSON.parse(new TextDecoder().decode(request.body.body));
};

type FakeApiOptions = {
  readonly listLatency?: Duration.Input;
  readonly listsBeforeFailure?: number;
};

const fakeApi = (
  seed: ReadonlyArray<SentUser>,
  options: FakeApiOptions = {},
) => {
  const users = [...seed];
  let listsAnswered = 0;

  const nextListFails = () =>
    options.listsBeforeFailure !== undefined &&
    listsAnswered >= options.listsBeforeFailure;

  return HttpClient.make((request, url) => {
    if (url.pathname !== "/users") {
      return Effect.die(new Error(`Unexpected ${request.method} ${url.href}`));
    }

    if (request.method === "GET") {
      const list = nextListFails()
        ? jsonResponse(request, 500, DatabaseErrorResponse.body)
        : jsonResponse(request, 200, { users: [...users] });

      listsAnswered += 1;

      if (options.listLatency === undefined) return Effect.succeed(list);

      return Effect.as(Effect.sleep(options.listLatency), list);
    }

    return Effect.gen(function* () {
      yield* Effect.sleep(createLatency);

      const input = Schema.decodeUnknownSync(CreateUserSchema)(
        requestBody(request),
      );

      if (users.some((user) => user.email === input.email)) {
        return jsonResponse(request, 409, UserAlreadyExistsResponse.body);
      }

      const created: SentUser = {
        ...input,
        id: `6f1d2c3b-4a5e-4f60-8a7b-${String(users.length).padStart(12, "0")}`,
        createdAt: "2026-11-26T10:00:00.000Z",
      };

      users.unshift(created);

      return jsonResponse(request, 201, created);
    });
  });
};

class FocusedFields extends Context.Service<
  FocusedFields,
  ReadonlyArray<string>
>()("@node-effect/web/test/FocusedFields") {}

const unusedOperation = (): never => {
  throw new Error("The users page uses no other element operation");
};

const decodeField = Schema.decodeUnknownSync(
  Schema.Struct({ attrs: Schema.Struct({ name: Schema.String }) }),
);

const recordingHtmlHost = (focused: Array<string>) =>
  Layer.succeed(Html.Host, {
    focus: (element) => {
      focused.push(decodeField(element).attrs.name);
    },
    blur: unusedOperation,
    scrollIntoView: unusedOperation,
    measure: unusedOperation,
    select: unusedOperation,
    requestSubmit: unusedOperation,
    showPicker: unusedOperation,
  });

const testLayer = (api: HttpClient.HttpClient) => {
  const focused: Array<string> = [];

  return Layer.mergeAll(
    TestHost.layer(),
    recordingHtmlHost(focused),
    Layer.succeed(FocusedFields, focused),
    apiClientOver(api),
  );
};

const nameField = HtmlLocator.label("Name");
const emailField = HtmlLocator.label("Email");
const addUser = HtmlLocator.role("button", { name: "Add user" });
const adding = HtmlLocator.role("button", { name: "Adding…" });
const alert = HtmlLocator.role("alert");
const formStatus = HtmlLocator.role("status");
const userRows = HtmlLocator.role("listitem");
const saving = Locator.text("Saving…", { exact: true });

const firstRow = Locator.make("the first list item", (root) =>
  userRows.all(root).slice(0, 1),
);

describe("UsersPage", () => {
  it.effect(
    "shows a new user before the API answers, then the saved user",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(UsersPage, {});

        yield* play.expect(Locator.text("Grace Hopper")).toExist();

        yield* play.expect(formStatus).toHaveText("");

        yield* play.type(nameField, " Ada Lovelace ");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);

        yield* play.expect(userRows).toHaveCount(2);
        yield* play.expect(Locator.inside(firstRow, saving)).toExist();

        yield* play
          .expect(Locator.text("Ada Lovelace", { exact: true }))
          .toExist();

        yield* play.expect(adding).toExist();
        yield* play.expect(nameField).toBeDisabled();

        // Focus inside a disabled fieldset is ignored, so none is asked for.
        assert.deepStrictEqual(yield* FocusedFields, []);

        yield* TestClock.adjust(createLatency);

        yield* play.expect(userRows).toHaveCount(2);
        yield* play.expect(saving).toBeAbsent();

        yield* play
          .expect(Locator.inside(firstRow, Locator.text("Ada Lovelace")))
          .toExist();

        yield* play.expect(nameField).toHaveValue("");
        yield* play.expect(nameField).toBeDisabled(false);
        yield* play.expect(emailField).toHaveValue("");
        yield* play.expect(formStatus).toHaveText("Added Ada Lovelace.");

        assert.deepStrictEqual(yield* FocusedFields, ["displayName"]);
      }).pipe(Effect.provide(testLayer(fakeApi([grace])))),
  );

  it.effect(
    "keeps a created user pending until the list is fetched again",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(UsersPage, {});

        yield* play.expect(Locator.text("Loading users…")).toExist();

        yield* TestClock.adjust(listLatency);
        yield* play.type(nameField, "Ada Lovelace");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);
        yield* TestClock.adjust(createLatency);

        yield* play.expect(Locator.inside(firstRow, saving)).toExist();
        yield* play.expect(adding).toExist();

        yield* TestClock.adjust(listLatency);

        yield* play.expect(saving).toBeAbsent();
        yield* play.expect(userRows).toHaveCount(2);

        yield* play
          .expect(Locator.inside(firstRow, Locator.text("Ada Lovelace")))
          .toExist();

        yield* play.expect(nameField).toHaveValue("");
      }).pipe(Effect.provide(testLayer(fakeApi([grace], { listLatency })))),
  );

  it.effect(
    "takes a refused user off the list as soon as the API answers",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(UsersPage, {});

        yield* TestClock.adjust(listLatency);
        yield* play.expect(userRows).toHaveCount(1);

        yield* play.type(nameField, "Ada Again");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);

        yield* play.expect(userRows).toHaveCount(2);
        yield* play.expect(Locator.text("Ada Again")).toExist();

        yield* TestClock.adjust(createLatency);

        yield* play.expect(userRows).toHaveCount(1);
        yield* play.expect(Locator.text("Ada Again")).toBeAbsent();

        yield* play
          .expect(alert)
          .toHaveText(
            "Could not add the user. A user with this email already exists.",
          );

        yield* play.expect(emailField).toHaveValue("ada@example.com");
        yield* play.expect(addUser).toExist();

        assert.deepStrictEqual(yield* FocusedFields, ["email"]);

        yield* TestClock.adjust(listLatency);
        yield* play.expect(userRows).toHaveCount(1);

        yield* play.type(emailField, "ada.again@example.com");
        yield* play.click(addUser);
        yield* play.expect(alert).toBeAbsent();
        yield* TestClock.adjust(createLatency);
        yield* play.expect(adding).toExist();
        yield* TestClock.adjust(listLatency);
        yield* play.expect(saving).toBeAbsent();
        yield* play.expect(userRows).toHaveCount(2);
        yield* play.expect(alert).toBeAbsent();

        assert.deepStrictEqual(yield* FocusedFields, ["email", "displayName"]);
      }).pipe(Effect.provide(testLayer(fakeApi([ada], { listLatency })))),
  );

  it.effect(
    "keeps one pending row when an email is sent again before the list comes",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(UsersPage, {});

        yield* TestClock.adjust(slowListLatency);
        yield* play.type(nameField, "Ada Lovelace");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);
        yield* TestClock.adjust(createLatency);

        yield* play.expect(adding).toExist();
        yield* TestClock.adjust(refetchBudget);
        yield* play.expect(nameField).toHaveValue("");
        yield* play.expect(saving).toExist();

        yield* play.type(nameField, "Ada Again");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);

        yield* play.expect(userRows).toHaveCount(2);
        yield* play.expect(Locator.text("Ada Again")).toExist();

        yield* TestClock.adjust(createLatency);

        yield* play
          .expect(alert)
          .toHaveText(
            "Could not add the user. A user with this email already exists.",
          );

        yield* play.expect(Locator.text("Ada Again")).toBeAbsent();
        yield* play.expect(Locator.inside(firstRow, saving)).toExist();

        yield* TestClock.adjust(slowListLatency);

        yield* play.expect(saving).toBeAbsent();
        yield* play.expect(userRows).toHaveCount(2);

        yield* play
          .expect(Locator.inside(firstRow, Locator.text("Ada Lovelace")))
          .toExist();
      }).pipe(
        Effect.provide(
          testLayer(fakeApi([grace], { listLatency: slowListLatency })),
        ),
      ),
  );

  it.effect(
    "keeps a pending row for another email when a user is sent before the list comes",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(UsersPage, {});

        yield* TestClock.adjust(slowListLatency);
        yield* play.type(nameField, "Ada Lovelace");
        yield* play.type(emailField, "ada@example.com");
        yield* play.click(addUser);
        yield* TestClock.adjust(createLatency);
        yield* play.expect(adding).toExist();
        yield* TestClock.adjust(refetchBudget);
        yield* play.expect(saving).toExist();

        yield* play.type(nameField, "Alan Turing");
        yield* play.type(emailField, "alan@example.com");
        yield* play.click(addUser);

        yield* play.expect(userRows).toHaveCount(3);
        yield* play.expect(saving).toHaveCount(2);
        yield* play.expect(Locator.text("Ada Lovelace")).toExist();
      }).pipe(
        Effect.provide(
          testLayer(fakeApi([grace], { listLatency: slowListLatency })),
        ),
      ),
  );

  it.effect("adds the first user to an empty list", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play
        .expect(Locator.text("No users yet. Add the first one."))
        .toExist();

      yield* play.type(nameField, "Ada Lovelace");
      yield* play.type(emailField, "ada@example.com");
      yield* play.click(addUser);

      yield* play.expect(userRows).toHaveCount(1);
      yield* play.expect(saving).toExist();

      yield* TestClock.adjust(createLatency);

      yield* play.expect(userRows).toHaveCount(1);
      yield* play.expect(saving).toBeAbsent();
    }).pipe(Effect.provide(testLayer(fakeApi([])))),
  );

  it.effect("asks the API for nothing while the form is invalid", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play.type(emailField, "not an email");
      yield* play.click(addUser);

      yield* play.expect(Locator.text("Enter a name.")).toExist();

      yield* play
        .expect(Locator.text("Enter an email address such as ada@example.com."))
        .toExist();

      yield* play.expect(alert).toHaveCount(2);

      yield* play.expect(addUser).toBeDisabled(false);
      yield* play.expect(userRows).toHaveCount(1);

      assert.deepStrictEqual(play.root.pending(), []);
    }).pipe(Effect.provide(testLayer(fakeApi([grace])))),
  );

  it.effect("takes a name of spaces as no name", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play.type(nameField, "   ");
      yield* play.type(emailField, "ada@example.com");
      yield* play.click(addUser);

      yield* play.expect(Locator.text("Enter a name.")).toExist();

      assert.deepStrictEqual(play.root.pending(), []);
    }).pipe(Effect.provide(testLayer(fakeApi([grace])))),
  );

  it.effect("says why the list could not be loaded", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play
        .expect(alert)
        .toHaveText(
          "Could not load users. The database operation could not be completed.",
        );
    }).pipe(Effect.provide(testLayer(fakeApi([], { listsBeforeFailure: 0 })))),
  );

  it.effect("keeps the list it had when fetching it again fails", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play.expect(Locator.text("Grace Hopper")).toExist();

      yield* play.type(nameField, "Ada Lovelace");
      yield* play.type(emailField, "ada@example.com");
      yield* play.click(addUser);
      yield* TestClock.adjust(createLatency);

      yield* play
        .expect(alert)
        .toHaveText(
          "Could not load users. The database operation could not be completed.",
        );

      yield* play.expect(Locator.text("Grace Hopper")).toExist();
      yield* play.expect(nameField).toHaveValue("");

      yield* play.expect(userRows).toHaveCount(1);
      yield* play.expect(formStatus).toHaveText("Added Ada Lovelace.");
    }).pipe(
      Effect.provide(testLayer(fakeApi([grace], { listsBeforeFailure: 1 }))),
    ),
  );

  it.effect("does not call the list empty when fetching it again fails", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(UsersPage, {});

      yield* play
        .expect(Locator.text("No users yet. Add the first one."))
        .toExist();

      yield* play.type(nameField, "Ada Lovelace");
      yield* play.type(emailField, "ada@example.com");
      yield* play.click(addUser);
      yield* TestClock.adjust(createLatency);

      yield* play
        .expect(alert)
        .toHaveText(
          "Could not load users. The database operation could not be completed.",
        );

      yield* play
        .expect(Locator.text("No users yet. Add the first one."))
        .toBeAbsent();

      yield* play.expect(formStatus).toHaveText("Added Ada Lovelace.");
    }).pipe(Effect.provide(testLayer(fakeApi([], { listsBeforeFailure: 1 })))),
  );
});
