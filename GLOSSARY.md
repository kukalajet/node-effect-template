# Node Effect backend template

A reusable backend starter: an HTTP API, a worker and a CLI over PostgreSQL, and
a web app that calls the API. These are the terms its code and documents use.

## Language

### Persistence

**Persistence failure**: The failure of a repository operation that the database
could not complete, such as after a lost connection, a timeout, or stored data
that no longer decodes. _Avoid_: repository error

**Database error**: The raw error the database or its driver raised. It is the
cause inside most persistence failures, and it can contain SQL, parameters, or
stored values, so it is never logged as it is.

**Safe diagnostics**: The facts about a persistence failure or a database error
that are safe to log: the kind of failure, an error code, and the fields that
failed validation. _Avoid_: error details

**Domain error**: An expected outcome of an operation that a caller can act on,
such as a user that does not exist or an email that is already taken. _Avoid_:
business exception

**Runtime role**: The database role the API, the worker and the CLI connect as.
It can read and write the application's data but cannot change the schema, which
only the database's owner can. _Avoid_: app role, application user

### Authentication

**Organization**: The owner of data. Every user belongs to exactly one. _Avoid_:
tenant, team, workspace

**Membership**: A user's place in their organization, with their role.

**Role**: What a member may do in their organization: owner, admin or member.
_Avoid_: permission level

**Identity**: A way a user logs in: who they are to one provider, such as their
address for email. _Avoid_: account, credential

**Login link**: An emailed link that logs its holder in, once, within 15
minutes. _Avoid_: magic link

**Session**: A login, from following a login link until it expires or the user
logs out. _Avoid_: token

**Caller**: Who a request comes from: a logged-in user, with their organization
and role. A handler reads it as `CurrentUser`. _Avoid_: principal, actor

### Worker

**Job**: A named piece of recurring work the worker does. _Avoid_: task, worker
work

**Pass**: One run of a job. _Avoid_: tick, iteration

**Job table**: The list of every job a worker runs. _Avoid_: registry

**Job runner**: The module that runs a job table, as a one-shot pass or by
polling. _Avoid_: scheduler

**One-shot pass**: One pass of every job in the table, in order, after which the
process exits. _Avoid_: worker once

**Polling**: Running each job in its own loop, one pass at a time, waiting a
fixed interval after each pass. _Avoid_: scheduling

### CLI

**Command**: One thing the CLI does, such as `users list`, after which it exits.
_Avoid_: task, script

**Command group**: The commands under one name, such as `users`; run without a
command, it prints their help. _Avoid_: namespace

### Web app

**Pending user**: A user the web app has asked the API to create, shown in the
list from the submit, once the list has loaded. It has no id or creation time
yet. It leaves the list as soon as the API refuses it. If the API creates it, it
stays until the list is fetched again, and the saved user takes its place if
that fetch succeeds. _Avoid_: temporary user, fake user

**Saved user**: A user as the API returned it, with the id and creation time the
API gave it.
