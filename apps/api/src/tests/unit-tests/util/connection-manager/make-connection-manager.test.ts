import * as Deferred from "effect/Deferred";
import * as E from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";
import { describe, expect, test } from "vitest";

import { runTest } from "@frt/api/tests/common/run-test.ts";
import {
  type ConnectionManager,
  makeConnectionManager,
} from "@frt/api/util/connection-manager/make-connection-manager.ts";

const MOCK_TIMEOUT = "1 second";

type TestConnection = {
  readonly id: number;
  readonly unavailable: Deferred.Deferred<void>;
};

const makeTestConnectionManager = E.gen(function* () {
  const acquiredCount = yield* Ref.make(0);
  const releasedCount = yield* Ref.make(0);

  const connectionManager = yield* makeConnectionManager({
    acquire: E.gen(function* () {
      const id = yield* Ref.updateAndGet(acquiredCount, (count) => {
        return count + 1;
      });

      yield* E.addFinalizer(() => {
        return Ref.update(releasedCount, (count) => {
          return count + 1;
        });
      });

      return {
        id,
        unavailable: yield* Deferred.make<void>(),
      } satisfies TestConnection;
    }),
    getUnavailability: (connection) => {
      return connection.unavailable.pipe(Deferred.await, Stream.fromEffect);
    },
    name: "Test",
  });

  return {
    connectionManager,
    releasedCount,
  };
});

function waitForDisconnected(
  connectionManager: ConnectionManager<TestConnection, never>,
) {
  return connectionManager.statusChanges.pipe(
    Stream.dropWhile((change) => {
      return change._tag !== "Disconnected";
    }),
    Stream.take(1),
    Stream.runLast,
    E.timeout(MOCK_TIMEOUT),
  );
}

describe("makeConnectionManager", () => {
  test("starts disconnected with no connection", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager } = yield* makeTestConnectionManager;

        const status = yield* connectionManager.status;
        const connection = yield* connectionManager.connection;

        expect(status).toEqual({
          _tag: "Disconnected",
        });
        expect(Option.isNone(connection)).toBe(true);
      }),
    );

    await runTest(program);
  });

  test("connect acquires a connection and reports Connected", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager } = yield* makeTestConnectionManager;

        yield* connectionManager.connect();

        const connection = yield* connectionManager.connection;
        const status = yield* connectionManager.status;

        expect(status).toEqual({ _tag: "Connected" });
        expect(Option.map(connection, ({ id }) => id)).toEqual(Option.some(1));
      }),
    );

    await runTest(program);
  });

  test("reports Disconnected and releases the connection when it becomes unavailable", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager, releasedCount } =
          yield* makeTestConnectionManager;

        yield* connectionManager.connect();

        const connection = yield* connectionManager.connection.pipe(
          E.map(Option.getOrThrow),
        );

        yield* Deferred.succeed(connection.unavailable, undefined);

        const disconnectedStatus =
          yield* waitForDisconnected(connectionManager);
        const connectionAfterDisconnect = yield* connectionManager.connection;
        const released = yield* Ref.get(releasedCount);

        expect(disconnectedStatus).toEqual(
          Option.some({ _tag: "Disconnected" }),
        );
        expect(Option.isNone(connectionAfterDisconnect)).toBe(true);
        expect(released).toBe(1);
      }),
    );

    await runTest(program);
  });

  test("connects again after the connection became unavailable", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager } = yield* makeTestConnectionManager;

        yield* connectionManager.connect();

        const connection = yield* connectionManager.connection.pipe(
          E.map(Option.getOrThrow),
        );

        yield* Deferred.succeed(connection.unavailable, undefined);

        yield* waitForDisconnected(connectionManager);

        yield* connectionManager.connect();

        const reconnection = yield* connectionManager.connection;
        const status = yield* connectionManager.status;

        expect(status).toEqual({ _tag: "Connected" });
        expect(Option.map(reconnection, ({ id }) => id)).toEqual(
          Option.some(2),
        );
      }),
    );

    await runTest(program);
  });

  test("disconnect releases the connection", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager, releasedCount } =
          yield* makeTestConnectionManager;

        yield* connectionManager.connect();
        yield* connectionManager.disconnect();

        const status = yield* connectionManager.status;
        const connection = yield* connectionManager.connection;
        const released = yield* Ref.get(releasedCount);

        expect(status).toEqual({
          _tag: "Disconnected",
        });
        expect(Option.isNone(connection)).toBe(true);
        expect(released).toBe(1);
      }),
    );

    await runTest(program);
  });

  test("reconnecting replaces the previous connection", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const { connectionManager, releasedCount } =
          yield* makeTestConnectionManager;

        yield* connectionManager.connect();
        yield* connectionManager.connect();

        const connection = yield* connectionManager.connection;
        const released = yield* Ref.get(releasedCount);

        expect(Option.map(connection, ({ id }) => id)).toEqual(Option.some(2));
        expect(released).toBe(1);
      }),
    );

    await runTest(program);
  });

  test("an acquire failure surfaces the error and stays Disconnected", async () => {
    const program = E.scoped(
      E.gen(function* () {
        const connectionManager = yield* makeConnectionManager({
          acquire: E.fail("acquire failed" as const),
          getUnavailability: () => {
            return Stream.empty;
          },
          name: "Test",
        });

        const error = yield* connectionManager.connect().pipe(E.flip);

        const status = yield* connectionManager.status;
        const connection = yield* connectionManager.connection;

        expect(error).toBe("acquire failed");
        expect(status).toEqual({
          _tag: "Disconnected",
        });
        expect(Option.isNone(connection)).toBe(true);
      }),
    );

    await runTest(program);
  });
});
