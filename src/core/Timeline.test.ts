import * as fc from "fast-check";
import { assert, describe, expect, it } from "vite-plus/test";

import { type ContextId, type Entry, type EntryId, MIN_ENTRY_MS } from "./model";
import { Timeline } from "./Timeline";

const MIN = 60_000;
const T0 = Date.UTC(2026, 8, 21, 6, 0);
const job = "job" as ContextId;
const dog = "dog" as ContextId;
const client = "client" as ContextId;

let idCounter = 0;

function makeClock(now: number) {
  return {
    now,
    offsetAt: () => 120,
    newId: () => `e${idCounter++}` as EntryId,
  } satisfies Timeline.Clock;
}

function assertInvariants(entries: readonly Entry[]) {
  const live = entries.filter(Timeline.isLive).sort((a, b) => a.startUtc - b.startUtc);
  expect(live.filter((e) => e.endUtc === null).length).toBeLessThanOrEqual(1);

  for (const [i, e] of live.entries()) {
    if (e.endUtc !== null) {
      expect(e.endUtc - e.startUtc).toBeGreaterThanOrEqual(MIN_ENTRY_MS);
    }

    const next = live[i + 1];

    if (next) {
      // An open entry must be the last one, and closed entries must not overlap.
      expect(e.endUtc).not.toBeNull();
      expect(e.endUtc ?? Infinity).toBeLessThanOrEqual(next.startUtc);
    }
  }
}

describe("switching", () => {
  it("ends the running entry and starts the next at the same instant", () => {
    let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
    const at = T0 + 90 * MIN;
    entries = Timeline.applyRows(entries, Timeline.start(entries, dog, makeClock(at)));
    expect(entries.map((e) => [e.contextId, e.startUtc, e.endUtc])).toEqual([
      [job, T0, at],
      [dog, at, null],
    ]);
  });

  it("discards a running entry shorter than 30 seconds", () => {
    let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
    entries = Timeline.applyRows(entries, Timeline.start(entries, dog, makeClock(T0 + 10_000)));
    expect(entries.map((e) => e.contextId)).toEqual([dog]);
  });

  it("trims the earlier entry when a start is backdated into it", () => {
    let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
    const now = T0 + 60 * MIN;
    entries = Timeline.applyRows(
      entries,
      Timeline.start(entries, dog, makeClock(now), now - 20 * MIN),
    );
    expect(entries.map((e) => [e.contextId, e.endUtc])).toEqual([
      [job, now - 20 * MIN],
      [dog, null],
    ]);
  });

  it("moves the start earlier when backdating the running context", () => {
    let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
    entries = Timeline.applyRows(entries, Timeline.start(entries, dog, makeClock(T0 + 60 * MIN)));
    entries = Timeline.applyRows(
      entries,
      Timeline.start(entries, dog, makeClock(T0 + 70 * MIN), T0 + 50 * MIN),
    );
    expect(entries.map((e) => [e.contextId, e.startUtc, e.endUtc])).toEqual([
      [job, T0, T0 + 50 * MIN],
      [dog, T0 + 50 * MIN, null],
    ]);
  });
});

describe("previewing a backdated start", () => {
  // Job 06:00–06:30, then Client running since 06:30; now is 07:00.
  const now = T0 + 60 * MIN;
  let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
  entries = Timeline.applyRows(entries, Timeline.start(entries, client, makeClock(T0 + 30 * MIN)));

  const summary = (p: Timeline.StartPreview) => ({
    cut: p.cut && [p.cut.entry.contextId, p.cut.at],
    replaced: p.replaced.map((e) => e.contextId),
  });

  it("names the entry it cuts short and the ones it swallows, like the start would", () => {
    expect(summary(Timeline.previewStart(entries, dog, T0 + 50 * MIN, now))).toEqual({
      cut: [client, T0 + 50 * MIN],
      replaced: [],
    });
    expect(summary(Timeline.previewStart(entries, dog, T0 + 20 * MIN, now))).toEqual({
      cut: [job, T0 + 20 * MIN],
      replaced: [client],
    });
  });

  it("leaves out the running entry when it's the one moving earlier", () => {
    expect(summary(Timeline.previewStart(entries, client, T0 + 20 * MIN, now))).toEqual({
      cut: [job, T0 + 20 * MIN],
      replaced: [],
    });
    expect(summary(Timeline.previewStart(entries, client, T0 + 45 * MIN, now))).toEqual({
      cut: null,
      replaced: [],
    });
  });
});

describe("stopping", () => {
  it("clamps a backdated stop to the start of the entry", () => {
    let entries = Timeline.applyRows([], Timeline.start([], job, makeClock(T0)));
    const rows = Timeline.stop(entries, makeClock(T0 + 60 * MIN), T0 - 60 * MIN);
    entries = Timeline.applyRows(entries, rows);
    // Clamped to a zero-length entry, which is then discarded.
    expect(entries).toEqual([]);
  });
});

describe("editing", () => {
  it("splits a neighbour when an entry is moved into its middle", () => {
    let entries: Entry[] = [];
    entries = Timeline.applyRows(entries, Timeline.start(entries, job, makeClock(T0)));
    entries = Timeline.applyRows(entries, Timeline.stop(entries, makeClock(T0 + 8 * 60 * MIN)));
    const now = T0 + 9 * 60 * MIN;
    const gapRows = Timeline.fillGap(entries, dog, now - 30 * MIN, now, makeClock(now));
    entries = Timeline.applyRows(entries, gapRows);
    const walk = entries.find((e) => e.contextId === dog);
    assert(walk);
    entries = Timeline.applyRows(
      entries,
      Timeline.update(
        entries,
        walk.id,
        { startUtc: T0 + 3 * 60 * MIN, endUtc: T0 + 4 * 60 * MIN },
        makeClock(now),
      ),
    );
    expect(entries.map((e) => [e.contextId, e.startUtc, e.endUtc])).toEqual([
      [job, T0, T0 + 3 * 60 * MIN],
      [dog, T0 + 3 * 60 * MIN, T0 + 4 * 60 * MIN],
      [job, T0 + 4 * 60 * MIN, T0 + 8 * 60 * MIN],
    ]);
  });

  it("clamps a filled gap to its neighbours", () => {
    let entries: Entry[] = [];
    entries = Timeline.applyRows(entries, Timeline.start(entries, job, makeClock(T0)));
    entries = Timeline.applyRows(entries, Timeline.stop(entries, makeClock(T0 + 60 * MIN)));
    entries = Timeline.applyRows(
      entries,
      Timeline.start(entries, client, makeClock(T0 + 120 * MIN)),
    );

    const rows = Timeline.fillGap(
      entries,
      dog,
      T0 + 30 * MIN,
      T0 + 200 * MIN,
      makeClock(T0 + 150 * MIN),
    );

    expect(rows.map((e) => [e.startUtc, e.endUtc])).toEqual([[T0 + 60 * MIN, T0 + 120 * MIN]]);
  });
});

describe("placing a block", () => {
  // Job 06:00–08:00 (with a note), Dog 08:00–08:30, then Client running since 09:00; now is 11:00.
  const now = T0 + 5 * 60 * MIN;
  const at = (minutes: number) => T0 + minutes * MIN;
  let entries: Entry[] = [];
  entries = Timeline.applyRows(entries, Timeline.start(entries, job, makeClock(at(0))));
  entries = Timeline.applyRows(entries, Timeline.start(entries, dog, makeClock(at(120))));
  entries = Timeline.applyRows(entries, Timeline.stop(entries, makeClock(at(150))));
  entries = Timeline.applyRows(entries, Timeline.start(entries, client, makeClock(at(180))));
  entries = entries.map((e) => (e.contextId === job ? { ...e, note: "Standup" } : e));

  const placed = (from: number, to: number, context: ContextId | null = dog) =>
    Timeline.applyRows(entries, Timeline.place(entries, context, from, to, makeClock(now)));

  const spans = (list: readonly Entry[]) => list.map((e) => [e.contextId, e.startUtc, e.endUtc]);

  const summary = (p: Timeline.PlacePreview) => ({
    ended: p.ended && [p.ended.entry.contextId, p.ended.at],
    started: p.started && [p.started.entry.contextId, p.started.at],
    split: p.split?.contextId ?? null,
    replaced: p.replaced.map((e) => e.contextId),
  });

  it("trims what it overlaps at either edge and replaces what it covers", () => {
    const after = placed(at(90), at(200), client);
    expect(spans(after)).toEqual([
      [job, at(0), at(90)],
      [client, at(90), at(200)],
      [client, at(200), null],
    ]);
    expect(summary(Timeline.previewPlace(entries, client, at(90), at(200), now))).toEqual({
      ended: [job, at(90)],
      started: [client, at(200)],
      split: null,
      replaced: [dog],
    });
    assertInvariants(after);
  });

  it("splits an entry it lands inside, and the tail keeps the note", () => {
    const after = placed(at(30), at(60));
    expect(spans(after)).toEqual([
      [job, at(0), at(30)],
      [dog, at(30), at(60)],
      [job, at(60), at(120)],
      [dog, at(120), at(150)],
      [client, at(180), null],
    ]);
    expect(after.map((e) => e.note)).toEqual(["Standup", null, "Standup", null, null]);
    expect(summary(Timeline.previewPlace(entries, dog, at(30), at(60), now))).toEqual({
      ended: null,
      started: null,
      split: job,
      replaced: [],
    });
  });

  it("cuts an untracked break out of an entry, keeping both halves", () => {
    const after = placed(at(30), at(60), null);
    expect(spans(after)).toEqual([
      [job, at(0), at(30)],
      [job, at(60), at(120)],
      [dog, at(120), at(150)],
      [client, at(180), null],
    ]);
    expect(summary(Timeline.previewPlace(entries, null, at(30), at(60), now))).toEqual({
      ended: null,
      started: null,
      split: job,
      replaced: [],
    });
    assertInvariants(after);
  });

  it("lets the running entry go on after a block inside it", () => {
    const after = placed(at(200), at(230));
    expect(spans(after).slice(-3)).toEqual([
      [client, at(180), at(200)],
      [dog, at(200), at(230)],
      [client, at(230), null],
    ]);
    expect(summary(Timeline.previewPlace(entries, dog, at(200), at(230), now)).split).toBe(client);
    assertInvariants(after);
  });

  it("stops the running entry when the block reaches now, clamping a later end", () => {
    const after = placed(at(240), now + 60 * MIN);
    expect(spans(after).slice(-2)).toEqual([
      [client, at(180), at(240)],
      [dog, at(240), now],
    ]);
    expect(summary(Timeline.previewPlace(entries, dog, at(240), now + 60 * MIN, now))).toEqual({
      ended: [client, at(240)],
      started: null,
      split: null,
      replaced: [],
    });
    assertInvariants(after);
  });

  it("changes nothing for a block shorter than 30 seconds or in the future", () => {
    expect(Timeline.place(entries, dog, at(60), at(60) + 20_000, makeClock(now))).toEqual([]);
    expect(Timeline.place(entries, dog, now + MIN, now + 60 * MIN, makeClock(now))).toEqual([]);
    expect(summary(Timeline.previewPlace(entries, dog, at(60), at(60) + 20_000, now))).toEqual({
      ended: null,
      started: null,
      split: null,
      replaced: [],
    });
  });
});

describe("back to previous", () => {
  it("names the last different context while something runs, else the last one", () => {
    let entries: Entry[] = [];
    entries = Timeline.applyRows(entries, Timeline.start(entries, job, makeClock(T0)));
    expect(Timeline.previousContextId(entries)).toBeNull();
    entries = Timeline.applyRows(entries, Timeline.start(entries, dog, makeClock(T0 + 60 * MIN)));
    expect(Timeline.previousContextId(entries)).toBe(job);
    entries = Timeline.applyRows(entries, Timeline.stop(entries, makeClock(T0 + 90 * MIN)));
    expect(Timeline.previousContextId(entries)).toBe(dog);
  });
});

// Property tests: random operation sequences keep the invariants, and undo restores.

type Op =
  | { kind: "start"; context: ContextId; backdate: number }
  | { kind: "stop"; backdate: number }
  | { kind: "update"; pick: number; startShift: number; endShift: number; context: ContextId }
  | { kind: "fill"; offset: number; length: number; context: ContextId }
  | { kind: "place"; offset: number; length: number; context: ContextId | null }
  | { kind: "remove"; pick: number };

const contextArb = fc.constantFrom(job, dog, client);
const minutesArb = (max: number) => fc.integer({ min: 0, max }).map((m) => m * MIN);

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({
    kind: fc.constant("start" as const),
    context: contextArb,
    backdate: minutesArb(120),
  }),
  fc.record({ kind: fc.constant("stop" as const), backdate: minutesArb(120) }),
  fc.record({
    kind: fc.constant("update" as const),
    pick: fc.nat(),
    startShift: fc.integer({ min: -180, max: 180 }).map((m) => m * MIN),
    endShift: fc.integer({ min: -180, max: 180 }).map((m) => m * MIN),
    context: contextArb,
  }),
  fc.record({
    kind: fc.constant("fill" as const),
    offset: minutesArb(600),
    length: minutesArb(240),
    context: contextArb,
  }),
  fc.record({
    kind: fc.constant("place" as const),
    offset: minutesArb(600),
    length: minutesArb(240),
    context: fc.option(contextArb, { nil: null }),
  }),
  fc.record({ kind: fc.constant("remove" as const), pick: fc.nat() }),
);

const stepArb = fc.record({
  op: opArb,
  advance: fc.integer({ min: 0, max: 240 }).map((m) => m * MIN + 7_000),
});

function run(entries: Entry[], op: Op, clock: Timeline.Clock): Entry[] {
  const pick = (i: number) => entries[i % Math.max(entries.length, 1)];

  switch (op.kind) {
    case "start":
      return Timeline.start(entries, op.context, clock, clock.now - op.backdate);
    case "stop":
      return Timeline.stop(entries, clock, clock.now - op.backdate);
    case "update": {
      const e = pick(op.pick);

      if (!e) return [];

      return Timeline.update(
        entries,
        e.id,
        {
          contextId: op.context,
          startUtc: e.startUtc + op.startShift,
          endUtc: e.endUtc === null ? null : e.endUtc + op.endShift,
        },
        clock,
      );
    }

    case "fill":
      return Timeline.fillGap(
        entries,
        op.context,
        clock.now - op.offset,
        clock.now - op.offset + op.length,
        clock,
      );
    case "place":
      return Timeline.place(
        entries,
        op.context,
        clock.now - op.offset,
        clock.now - op.offset + op.length,
        clock,
      );
    case "remove": {
      const e = pick(op.pick);

      return e ? Timeline.remove(entries, e.id, clock) : [];
    }
  }
}

const contentOf = (entries: readonly Entry[]) =>
  entries.map((e) => [e.id, e.contextId, e.startUtc, e.endUtc, e.note]);

describe("a block inside an entry", () => {
  const day = new Date(2026, 9, 15);
  const at = (h: number, m = 0) => new Date(day).setHours(h, m, 0, 0);

  const entry = (start: number, end: number | null): Entry => {
    const [started] = Timeline.start([], job, makeClock(start));
    assert(started);

    return { ...started, endUtc: end };
  };

  it("starts at lunchtime when the entry covers it, on its last day first", () => {
    expect(Timeline.blockInside(entry(at(9), at(17, 30)), at(18))).toEqual({
      from: at(12),
      to: at(12, 30),
    });
    const yesterday = (h: number) => at(h) - 24 * 60 * MIN;
    expect(Timeline.blockInside(entry(yesterday(9), null), at(18))).toEqual({
      from: at(12),
      to: at(12, 30),
    });
  });

  it("otherwise takes the middle half hour, on 5-minute marks", () => {
    expect(Timeline.blockInside(entry(at(14, 2), at(16, 2)), at(18))).toEqual({
      from: at(14, 45),
      to: at(15, 15),
    });
  });

  it("takes half of a short entry, and counts a running one up to now", () => {
    expect(Timeline.blockInside(entry(at(14), at(14, 40)), at(18))).toEqual({
      from: at(14, 10),
      to: at(14, 30),
    });
    expect(Timeline.blockInside(entry(at(15), null), at(16))).toEqual({
      from: at(15, 15),
      to: at(15, 45),
    });
  });
});

describe("invariants", () => {
  it("hold after any sequence of operations, and undo restores the previous state", () => {
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 40 }), (steps) => {
        let entries: Entry[] = [];
        let now = T0;

        for (const { op, advance } of steps) {
          now += advance;
          const clock = makeClock(now);
          const rows = run(entries, op, clock);
          const next = Timeline.applyRows(entries, rows);
          assertInvariants(next);

          const undone = Timeline.applyRows(next, Timeline.inverse(entries, rows, now));
          expect(contentOf(undone)).toEqual(contentOf(entries));

          if (op.kind === "place") {
            // The preview names exactly the existing entries the block changes.
            const p = Timeline.previewPlace(
              entries,
              op.context,
              now - op.offset,
              now - op.offset + op.length,
              now,
            );

            const named = [p.ended?.entry, p.started?.entry, p.split, ...p.replaced].flatMap((e) =>
              e ? [e.id] : [],
            );

            const touched = rows.filter((r) => entries.some((e) => e.id === r.id)).map((r) => r.id);
            expect(named.sort()).toEqual(touched.sort());
          }

          entries = next;
        }
      }),
      { numRuns: 400 },
    );
  });
});
