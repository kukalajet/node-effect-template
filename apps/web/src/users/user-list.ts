import { Card, MutedText, Notice, tw, withClasses } from "#src/ui/index.ts";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { UserRow } from "./list-users.ts";

const createdAtFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

// A user's row: a fixed status column keeps the columns aligned from row to
// row. 12rem holds a medium date and short time, such as "Nov 26, 2026, 12:32
// PM". A name or email with no spaces, such as a handle, breaks anywhere rather
// than overflowing its column.
const userRowClasses = tw(
  "grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_12rem] gap-3 px-4 py-3 max-narrow:grid-cols-1",
);

const userNameClasses = tw("wrap-anywhere");
const userDetailClasses = tw("wrap-anywhere text-muted");
const userStatusClasses = tw("text-end wrap-anywhere text-muted");

const UserItem = <M>(h: Html.H<M>, row: UserRow) => {
  switch (row._tag) {
    case "SavedUser": {
      const { createdAt, displayName, email, id } = row.user;

      return h.li
        .key(id)
        .class(userRowClasses)
        .children(
          h.span.class(userNameClasses).children(displayName),
          h.span.class(userDetailClasses).children(email),
          h.time
            .class(userStatusClasses)
            .attr("datetime", createdAt.toISOString())
            .children(createdAtFormat.format(createdAt)),
        );
    }

    case "PendingUser": {
      const { displayName, email } = row.user;

      // `withPendingUser` keeps one pending row per email.
      return h.li
        .key(`pending:${email}`)
        .class(withClasses(userRowClasses, tw("italic opacity-60")))
        .attr("aria-busy", "true")
        .children(
          h.span.class(userNameClasses).children(displayName),
          h.span.class(userDetailClasses).children(email),
          h.span.class(userStatusClasses).children("Saving…"),
        );
    }
  }
};

const UserRows = <M>(
  h: Html.H<M>,
  rows: ReadonlyArray<UserRow>,
  waiting: boolean,
) => {
  if (rows.length === 0) {
    return MutedText(h).children("No users yet. Add the first one.");
  }

  return Card(h).children(
    h.ul
      .class(tw("divide-y divide-line"))
      .attr("aria-busy", waiting ? "true" : "false")
      .children(rows.map((row) => UserItem(h, row))),
  );
};

const LoadFailure = <M>(h: Html.H<M>, text: string) => Notice(h).children(text);

// The users the list query holds: loading, failed, or loaded, saved and
// pending alike.
const UserList = <M>(
  h: Html.H<M>,
  users: AsyncResult.AsyncResult<ReadonlyArray<UserRow>, string>,
) =>
  AsyncResult.matchWithError(users, {
    onInitial: () => MutedText(h).children("Loading users…"),
    // Rows that loaded before stay, under why the last fetch failed. A list
    // that loaded empty does not: "No users yet" may no longer be true.
    onError: (reason, { previousSuccess, waiting }) => {
      const notice = LoadFailure(h, `Could not load users. ${reason}.`);

      const rows = Option.match(previousSuccess, {
        onNone: () => [],
        onSome: ({ value }) => value,
      });

      if (rows.length === 0) return notice;

      return h.div
        .class(tw("grid gap-3"))
        .children(notice, UserRows(h, rows, waiting));
    },
    // The query cache never stores a defect: a fetcher that dies fails the
    // page, which then shows the mount's fallback (main.ts). This branch only
    // completes the match.
    onDefect: () => LoadFailure(h, "Could not load users."),
    onSuccess: ({ value: rows, waiting }) => UserRows(h, rows, waiting),
  });

export { UserList };
