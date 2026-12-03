import * as A from "effect/Array";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as E from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Headers from "effect/http/Headers";
import * as HttpTraceContext from "effect/http/HttpTraceContext";
import * as Latch from "effect/Latch";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as R from "effect/Record";
import * as Result from "effect/Result";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as SubscriptionRef from "effect/SubscriptionRef";

import {
  BackgroundJobAttemptsExhaustedError,
  BackgroundJobDeferredError,
  BackgroundJobInvalidPayloadError,
  BackgroundJobUnexpectedError,
} from "@frt/api/errors/background-job-error.ts";
import {
  BackgroundJobQueueError,
  BackgroundJobQueueNotFoundError,
} from "@frt/api/errors/background-job-queue-error.ts";
import { SESSION_STARTED_AT } from "@frt/api/helpers/session-started-at.ts";
import { withTelemetryAttributes } from "@frt/api/logging/with-telemetry-attributes.ts";
import { BackgroundJobPayloadSchema } from "@frt/api/services/background-job-queue/background-job-payload-schema.ts";
import { type BackgroundJobQueueShape } from "@frt/api/services/background-job-queue/background-job-queue-service.ts";
import {
  BACKGROUND_JOB_QUEUE_BY_KIND,
  BACKGROUND_JOB_QUEUES,
  type BackgroundJobQueueName,
} from "@frt/api/services/background-job-queue/background-job-queues.ts";
import { getBackgroundJobIdempotencyKey } from "@frt/api/services/background-job-queue/get-background-job-idempotency-key.ts";
import { BackgroundJobRunner } from "@frt/api/services/background-job-runner/background-job-runner-service.ts";
import { BackgroundJobDAO } from "@frt/db/daos/background-job/background-job-dao.ts";
import { type BackgroundJobDAOError } from "@frt/db/errors/background-job-dao-error.ts";
import { type BackgroundJobModel } from "@frt/db/models/background-job-model.ts";
import { type BackgroundJobFailure } from "@frt/shared/background-job/background-job-failure-schema.ts";
import { type BackgroundJobId } from "@frt/shared/background-job/background-job-id-schema.ts";
import { type BackgroundJobStatus } from "@frt/shared/background-job/background-job-status-schema.ts";
import { makeRepeatedFailureLogger } from "@frt/shared/util/make-repeated-failure-logger.ts";

type BackgroundJobOperation = BackgroundJobQueueError["operation"];

const QUEUE_NAMES = R.keys(BACKGROUND_JOB_QUEUES);

const CANCELLABLE_STATUSES: ReadonlyArray<BackgroundJobStatus> = [
  "QUEUED",
  "RUNNING",
  "WAITING",
];

const VISIBLE_QUEUE_NAMES = QUEUE_NAMES.filter((queue) => {
  return BACKGROUND_JOB_QUEUES[queue].isVisible;
});

const WORKER_RETRY_BASE_DELAY_MILLISECONDS = 1_000;

const WORKER_RETRY_MAX_DELAY_MILLISECONDS = 60_000;

const UNEXPECTED_JOB_FAILURE_TAGS: ReadonlySet<string> = new Set([
  "BackgroundJobInvalidPayloadError",
  "BackgroundJobUnexpectedError",
]);

const MIN_WAITING_JOB_DELAY_MILLISECONDS = 100;

const SETTLE_RETRY_SCHEDULE = Schedule.exponential("100 millis");

const SETTLE_RETRY_TIMES = 3;

function isQueueName(queue: string): queue is BackgroundJobQueueName {
  return Object.hasOwn(BACKGROUND_JOB_QUEUES, queue);
}

function isTaggedError(
  error: unknown,
): error is Error & { readonly _tag: string } {
  return (
    error instanceof Error &&
    Predicate.hasProperty(error, "_tag") &&
    Predicate.isString(error._tag)
  );
}

function toBackgroundJobFailure(error: {
  readonly _tag: string;
  readonly message: string;
}): BackgroundJobFailure {
  return { message: error.message, tag: error._tag };
}

function getFailureFromCause(
  cause: Cause.Cause<unknown>,
): BackgroundJobFailure {
  const error = Option.getOrElse(Cause.findErrorOption(cause), () => {
    return new BackgroundJobUnexpectedError({ cause: Cause.squash(cause) });
  });

  return isTaggedError(error)
    ? toBackgroundJobFailure(error)
    : toBackgroundJobFailure(
        new BackgroundJobUnexpectedError({ cause: error }),
      );
}

function getWorkerRetryDelay(consecutiveFailures: number) {
  return Duration.millis(
    Math.min(
      WORKER_RETRY_BASE_DELAY_MILLISECONDS * 2 ** (consecutiveFailures - 1),
      WORKER_RETRY_MAX_DELAY_MILLISECONDS,
    ),
  );
}

function getJobTelemetryAttributes(job: BackgroundJobModel) {
  return {
    "background_job.attempt": job.attempts,
    "background_job.id": job.id,
    "background_job.kind": job.kind,
    "background_job.queue": job.queue,
  };
}

function logJobFailure(error: BackgroundJobFailure) {
  return UNEXPECTED_JOB_FAILURE_TAGS.has(error.tag)
    ? E.logError("Background job failed unexpectedly.", { error })
    : E.logInfo("Background job failed.", { error });
}

const getCurrentTraceparent = E.currentSpan.pipe(
  E.option,
  E.map((span) => {
    return Option.match(span, {
      onNone: () => null,
      onSome: (current) => {
        return HttpTraceContext.toHeaders(current).traceparent ?? null;
      },
    });
  }),
);

function withJobParentSpan(job: BackgroundJobModel) {
  return <Success, Failure, Requirements>(
    effect: E.Effect<Success, Failure, Requirements>,
  ) => {
    const parentSpan = Option.fromNullOr(job.traceparent).pipe(
      Option.flatMap((traceparent) => {
        return HttpTraceContext.w3c(Headers.fromInput({ traceparent }));
      }),
    );

    return Option.match(parentSpan, {
      onNone: () => effect,
      onSome: (span) => effect.pipe(E.withParentSpan(span)),
    });
  };
}

function mapCommandError(
  operation: BackgroundJobOperation,
  id: BackgroundJobId,
) {
  return <Success, Requirements>(
    effect: E.Effect<Success, BackgroundJobDAOError, Requirements>,
  ) => {
    return effect.pipe(
      E.catchReason(
        "BackgroundJobDAOError",
        "BackgroundJobNotFoundError",
        () => {
          return E.fail(new BackgroundJobQueueNotFoundError({ id, operation }));
        },
      ),
      E.mapError((cause) => {
        return cause instanceof BackgroundJobQueueNotFoundError
          ? cause
          : new BackgroundJobQueueError({ cause, operation });
      }),
    );
  };
}

export const makeBackgroundJobQueue = E.gen(function* () {
  const backgroundJobDAO = yield* BackgroundJobDAO;
  const backgroundJobRunner = yield* BackgroundJobRunner;

  const sessionId = String(DateTime.toEpochMillis(SESSION_STARTED_AT));
  const revisionRef = yield* SubscriptionRef.make(0);

  const latches = R.map(BACKGROUND_JOB_QUEUES, () => {
    return Latch.makeUnsafe(true);
  });

  const runningFibers = new Map<
    BackgroundJobId,
    Fiber.Fiber<unknown, unknown>
  >();
  const cancelRequests = new Set<BackgroundJobId>();
  const claimedJobIds = new Set<BackgroundJobId>();

  const stateLock = yield* Semaphore.make(1);

  const progressById = new Map<BackgroundJobId, number>();

  const bumpRevision = SubscriptionRef.update(revisionRef, (revision) => {
    return revision + 1;
  });

  const wakeQueue = (queue: string) => {
    return isQueueName(queue) ? latches[queue].open : E.void;
  };

  const settle = E.fn("BackgroundJobQueue.settle")(function* ({
    exit,
    job,
  }: {
    readonly exit: Exit.Exit<unknown, unknown>;
    readonly job: BackgroundJobModel;
  }) {
    if (Exit.isSuccess(exit)) {
      return yield* backgroundJobDAO.markSucceeded({
        id: job.id,
        result: Schema.is(Schema.Json)(exit.value) ? exit.value : null,
      });
    }

    if (Cause.hasInterruptsOnly(exit.cause)) {
      if (cancelRequests.has(job.id)) {
        yield* backgroundJobDAO.delete({
          id: job.id,
          statuses: ["RUNNING"],
        });

        return yield* E.logInfo("Cancelled a running background job.");
      }

      return;
    }

    const deferred = Cause.findErrorOption(exit.cause).pipe(
      Option.filter((failure): failure is BackgroundJobDeferredError => {
        return failure instanceof BackgroundJobDeferredError;
      }),
    );

    if (Option.isSome(deferred)) {
      const { availableAt, reason, waitingReason } = deferred.value;

      yield* backgroundJobDAO.markWaiting({
        availableAt,
        id: job.id,
        reason: toBackgroundJobFailure(reason),
        waitingReason,
      });

      return yield* E.logInfo(
        "Background job is waiting before it can continue.",
        {
          availableAt:
            availableAt === null ? null : DateTime.formatIso(availableAt),
          reason: reason._tag,
          waitingReason,
        },
      );
    }

    const error = getFailureFromCause(exit.cause);

    yield* backgroundJobDAO.markFailed({ error, id: job.id });

    yield* logJobFailure(error);
  });

  const releaseJob = (id: BackgroundJobId) => {
    return stateLock.withPermit(
      E.sync(() => {
        claimedJobIds.delete(id);
        runningFibers.delete(id);
        cancelRequests.delete(id);
        progressById.delete(id);
      }),
    );
  };

  const runClaimedJob = E.fn("BackgroundJobQueue.runClaimedJob")(
    function* (claimed: BackgroundJobModel) {
      const decoded = yield* Schema.decodeUnknownEffect(
        BackgroundJobPayloadSchema,
      )(claimed.payload).pipe(E.result);

      if (Result.isFailure(decoded)) {
        const error = toBackgroundJobFailure(
          new BackgroundJobInvalidPayloadError({ cause: decoded.failure }),
        );

        yield* backgroundJobDAO.markFailed({ error, id: claimed.id });

        return yield* logJobFailure(error);
      }

      const reportProgress = (fraction: number) => {
        return E.sync(() => {
          progressById.set(claimed.id, fraction);
        }).pipe(E.andThen(bumpRevision));
      };

      const fiber = yield* stateLock.withPermit(
        E.gen(function* () {
          if (cancelRequests.delete(claimed.id)) {
            return undefined;
          }

          const forked = yield* backgroundJobRunner
            .run(decoded.success, {
              bindingKey: claimed.bindingKey,
              jobId: claimed.id,
              reportProgress,
            })
            .pipe(E.forkChild);

          runningFibers.set(claimed.id, forked);

          return forked;
        }),
      );

      if (fiber === undefined) {
        return yield* backgroundJobDAO.delete({
          id: claimed.id,
          statuses: ["RUNNING"],
        });
      }

      const exit = yield* Fiber.await(fiber);

      yield* settle({ exit, job: claimed }).pipe(
        E.retry({ schedule: SETTLE_RETRY_SCHEDULE, times: SETTLE_RETRY_TIMES }),
      );
    },
    (effect, claimed) => {
      return effect.pipe(
        withTelemetryAttributes(getJobTelemetryAttributes(claimed)),
        E.ensuring(releaseJob(claimed.id)),
      );
    },
  );

  const awaitWork = E.fnUntraced(function* (queue: BackgroundJobQueueName) {
    const { holdWhileWaiting } = BACKGROUND_JOB_QUEUES[queue];
    const nextAvailableAt = yield* backgroundJobDAO.getNextAvailableAt({
      holdWhileWaiting,
      queue,
    });

    if (Option.isNone(nextAvailableAt)) {
      return yield* latches[queue].await;
    }

    const nowMilliseconds = yield* Clock.currentTimeMillis;
    const delayMilliseconds = Math.max(
      DateTime.toEpochMillis(nextAvailableAt.value) - nowMilliseconds,
      MIN_WAITING_JOB_DELAY_MILLISECONDS,
    );

    yield* E.raceFirst(
      latches[queue].await,
      E.sleep(Duration.millis(delayMilliseconds)),
    );
  });

  const runWorker = E.fnUntraced(function* (queue: BackgroundJobQueueName) {
    const latch = latches[queue];
    const { holdWhileWaiting } = BACKGROUND_JOB_QUEUES[queue];

    const workerFailures = yield* makeRepeatedFailureLogger({
      level: "Error",
      message: "Background job worker failed.",
    });

    const runNextJob = E.gen(function* () {
      yield* latch.close;

      const claimed = yield* stateLock.withPermit(
        backgroundJobDAO
          .claimNext({
            holdWhileWaiting,
            queue,
          })
          .pipe(
            E.tap(
              Option.match({
                onNone: () => {
                  return E.void;
                },
                onSome: (job) => {
                  return E.sync(() => {
                    claimedJobIds.add(job.id);
                  });
                },
              }),
            ),
          ),
      );

      if (Option.isNone(claimed)) {
        return yield* awaitWork(queue);
      }

      yield* bumpRevision;

      yield* runClaimedJob(claimed.value).pipe(
        withJobParentSpan(claimed.value),
      );

      yield* bumpRevision;
    });

    return yield* runNextJob.pipe(
      E.andThen(workerFailures.onSuccess),
      E.catchCauseIf(
        (cause) => {
          return !Cause.hasInterruptsOnly(cause);
        },
        (cause) => {
          return workerFailures.onFailure(cause).pipe(
            E.flatMap((consecutiveFailures) => {
              return E.sleep(getWorkerRetryDelay(consecutiveFailures));
            }),
          );
        },
      ),
      E.forever,
      E.annotateLogs({ "background_job.queue": queue }),
    );
  });

  yield* E.forEach(
    QUEUE_NAMES,
    (queue) => {
      const { maxAttempts } = BACKGROUND_JOB_QUEUES[queue];

      return backgroundJobDAO.recoverRunning({
        exhaustedError: toBackgroundJobFailure(
          new BackgroundJobAttemptsExhaustedError({ maxAttempts }),
        ),
        maxAttempts,
        queue,
      });
    },
    { concurrency: 1, discard: true },
  ).pipe(
    E.catch((error) => {
      return E.logError("Failed to recover interrupted background jobs.", {
        error,
      });
    }),
  );

  yield* E.forEach(
    QUEUE_NAMES,
    (queue) => {
      return runWorker(queue).pipe(E.forkScoped);
    },
    { concurrency: 1, discard: true },
  );

  const offer: BackgroundJobQueueShape["offer"] = E.fn(
    "BackgroundJobQueue.offer",
  )(
    function* (job, options) {
      const queue = BACKGROUND_JOB_QUEUE_BY_KIND[job._tag];
      const payload = yield* Schema.encodeEffect(BackgroundJobPayloadSchema)(
        job,
      );

      const { job: row, wasInserted } = yield* backgroundJobDAO.insert({
        ...(options === undefined ? {} : { bindingKey: options.bindingKey }),
        idempotencyKey: getBackgroundJobIdempotencyKey(job),
        kind: job._tag,
        payload,
        queue,
        traceparent: yield* getCurrentTraceparent,
      });

      if (wasInserted) {
        yield* latches[queue].open;
        yield* bumpRevision;
      }

      return { job: row, wasAlreadyQueued: !wasInserted };
    },
    E.mapError((cause) => {
      return new BackgroundJobQueueError({ cause, operation: "Offer" });
    }),
  );

  const cancel: BackgroundJobQueueShape["cancel"] = E.fn(
    "BackgroundJobQueue.cancel",
  )(
    function* ({ id }) {
      const fiberToInterrupt = yield* stateLock.withPermit(
        E.gen(function* () {
          const job = yield* backgroundJobDAO.getById({ id });

          if (
            Option.isNone(job) ||
            !CANCELLABLE_STATUSES.includes(job.value.status)
          ) {
            return yield* new BackgroundJobQueueNotFoundError({
              id,
              operation: "Cancel",
            });
          }

          if (job.value.status !== "RUNNING") {
            const wasDeleted = yield* backgroundJobDAO
              .delete({ id, statuses: ["QUEUED", "WAITING"] })
              .pipe(
                E.as(true),
                E.catchReason(
                  "BackgroundJobDAOError",
                  "BackgroundJobNotFoundError",
                  () => {
                    return E.succeed(false);
                  },
                ),
              );

            if (wasDeleted) {
              yield* bumpRevision;

              return undefined;
            }

            const claimedJob = yield* backgroundJobDAO.getById({ id });

            if (
              Option.isNone(claimedJob) ||
              claimedJob.value.status !== "RUNNING"
            ) {
              return yield* new BackgroundJobQueueNotFoundError({
                id,
                operation: "Cancel",
              });
            }
          }

          if (!claimedJobIds.has(id)) {
            yield* backgroundJobDAO.delete({ id, statuses: ["RUNNING"] });
            yield* bumpRevision;

            yield* E.logWarning(
              "Cancelled a background job that was left running without a worker.",
            );

            return undefined;
          }

          cancelRequests.add(id);

          return runningFibers.get(id);
        }),
      );

      if (fiberToInterrupt !== undefined) {
        yield* Fiber.interrupt(fiberToInterrupt);
      }
    },
    E.mapError((cause) => {
      return cause instanceof BackgroundJobQueueNotFoundError
        ? cause
        : new BackgroundJobQueueError({ cause, operation: "Cancel" });
    }),
  );

  const dismiss: BackgroundJobQueueShape["dismiss"] = E.fn(
    "BackgroundJobQueue.dismiss",
  )(
    function* ({ id }) {
      yield* backgroundJobDAO.delete({
        id,
        statuses: ["FAILED", "SUCCEEDED"],
      });

      yield* bumpRevision;
    },
    (effect, { id }) => {
      return effect.pipe(mapCommandError("Dismiss", id));
    },
  );

  const retry: BackgroundJobQueueShape["retry"] = E.fn(
    "BackgroundJobQueue.retry",
  )(
    function* ({ id }) {
      const job = yield* backgroundJobDAO.retry({ id });

      yield* wakeQueue(job.queue);
      yield* bumpRevision;

      return job;
    },
    (effect, { id }) => {
      return effect.pipe(mapCommandError("Retry", id));
    },
  );

  const resumeWaiting: BackgroundJobQueueShape["resumeWaiting"] = E.fn(
    "BackgroundJobQueue.resumeWaiting",
  )(
    function* (options) {
      const resumedCount = yield* backgroundJobDAO.resumeWaiting(options);

      if (resumedCount > 0) {
        yield* latches[options.queue].open;
        yield* bumpRevision;
        yield* E.logInfo("Resumed waiting background jobs.", {
          resumedCount,
          waitingReasons: options.waitingReasons,
        });
      }

      return resumedCount;
    },
    E.mapError((cause) => {
      return new BackgroundJobQueueError({ cause, operation: "Resume" });
    }),
  );

  const holdWaiting: BackgroundJobQueueShape["holdWaiting"] = E.fn(
    "BackgroundJobQueue.holdWaiting",
  )(
    function* (options) {
      const heldCount = yield* backgroundJobDAO.holdWaiting(options);

      if (heldCount > 0) {
        yield* bumpRevision;
        yield* E.logInfo("Held waiting background jobs.", {
          fromWaitingReasons: options.fromWaitingReasons,
          heldCount,
          toWaitingReason: options.toWaitingReason,
        });
      }

      return heldCount;
    },
    E.mapError((cause) => {
      return new BackgroundJobQueueError({ cause, operation: "Hold" });
    }),
  );

  const resumeWaitingJob: BackgroundJobQueueShape["resumeWaitingJob"] = E.fn(
    "BackgroundJobQueue.resumeWaitingJob",
  )(
    function* (options) {
      const job = yield* backgroundJobDAO.resumeWaitingJob(options);

      yield* wakeQueue(job.queue);
      yield* bumpRevision;

      return job;
    },
    (effect, { id }) => {
      return effect.pipe(mapCommandError("Resume", id));
    },
  );

  const listVisible: BackgroundJobQueueShape["listVisible"] = E.fn(
    "BackgroundJobQueue.listVisible",
  )(
    function* () {
      if (!A.isReadonlyArrayNonEmpty(VISIBLE_QUEUE_NAMES)) {
        return [];
      }

      const jobs = yield* backgroundJobDAO.list({
        queues: VISIBLE_QUEUE_NAMES,
      });

      return jobs.map((job) => {
        return {
          job,
          progress:
            job.status === "RUNNING"
              ? (progressById.get(job.id) ?? null)
              : null,
        };
      });
    },
    E.mapError((cause) => {
      return new BackgroundJobQueueError({ cause, operation: "List" });
    }),
  );

  return {
    cancel,
    changes: SubscriptionRef.changes(revisionRef),
    dismiss,
    holdWaiting,
    listVisible,
    offer,
    resumeWaiting,
    resumeWaitingJob,
    retry,
    revision: SubscriptionRef.get(revisionRef),
    sessionId,
  } satisfies BackgroundJobQueueShape;
});
