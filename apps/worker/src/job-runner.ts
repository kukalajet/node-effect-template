import { Cause, Effect, Schedule } from "effect";

type WorkerJob = {
  readonly name: string;
  readonly pass: () => Effect.Effect<void, unknown, unknown>;
};

// A job table holds at least one job: with none, polling would end at once,
// the worker would exit 0, and its supervisor would start it again, forever.
type JobTable = readonly [WorkerJob, ...ReadonlyArray<WorkerJob>];

type JobPass<Jobs extends JobTable> = ReturnType<Jobs[number]["pass"]>;

type JobsRun<Jobs extends JobTable> = Effect.Effect<
  void,
  Effect.Error<JobPass<Jobs>> | Cause.TimeoutError,
  Effect.Services<JobPass<Jobs>>
>;

// A pass that never finishes would stall its loop, and nothing would restart
// it. Interrupted, its transaction never commits; a query in flight can take
// the driver 5 s to cancel.
const runJobPass = (job: WorkerJob, timeoutMs: number) =>
  job.pass().pipe(
    Effect.timeoutOrElse({
      duration: timeoutMs,
      orElse: () =>
        Effect.fail(
          new Cause.TimeoutError(
            `Worker job ${job.name} ran longer than its ${timeoutMs} ms pass timeout`,
          ),
        ),
    }),
  );

// SAFETY: every pass run here comes from `jobs`, so what it fails with and what
// it needs belong to JobsRun<Jobs>; typing a job as WorkerJob only forgets
// which job it was.
const runJobsOnce = <const Jobs extends JobTable>(
  jobs: Jobs,
  passTimeoutMs: number,
) =>
  Effect.forEach(jobs, (job) => runJobPass(job, passTimeoutMs), {
    discard: true,
  }).pipe(Effect.withSpan("Worker.runJobsOnce")) as JobsRun<Jobs>;

// A loop per job, so a slow job delays no other. The first failure fails the
// worker, which Compose's `restart: unless-stopped` starts again. Outside any
// span, so each pass starts its own trace.
// SAFETY: as in runJobsOnce, every pass run here comes from `jobs`.
const pollJobs = <const Jobs extends JobTable>(
  jobs: Jobs,
  options: { readonly intervalMs: number; readonly passTimeoutMs: number },
) =>
  Effect.forEach(
    jobs,
    (job) =>
      runJobPass(job, options.passTimeoutMs).pipe(
        Effect.repeat(Schedule.spaced(options.intervalMs)),
      ),
    { concurrency: "unbounded", discard: true },
  ) as JobsRun<Jobs>;

export { type JobTable, pollJobs, runJobsOnce, type WorkerJob };
