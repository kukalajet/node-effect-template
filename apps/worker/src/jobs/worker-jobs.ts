import type { JobTable } from "../job-runner.ts";

import { sampleUsersPass } from "./sample-users.ts";

const workerJobs = [
  { name: "sample-users", pass: sampleUsersPass },
] as const satisfies JobTable;

export { workerJobs };
