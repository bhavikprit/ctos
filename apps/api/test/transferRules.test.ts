import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  CHECKLIST_ITEMS,
  certificateFigures,
  checklistAnswerProblem,
  closureBlocker,
  factsFrom,
  reasonProblem,
  readingProblem,
  reconcile,
  rolesForMove,
  sameTankProblem,
  shoreFigure,
  tankProblem,
  transitionBlocker,
  type TransferRecordLike,
} from "../src/lib/transferRules";

const at = (hour: number) => new Date(Date.UTC(2026, 0, 1, hour));

const signedChecklist = {
  terminalSignedAt: at(1),
  vesselSignedAt: at(1),
  items: CHECKLIST_ITEMS.map(() => ({ status: "COMPLIANT" })),
};

const reading = (readingType: string, valueM3: number, hour: number, temperatureC: number | null = 25) => ({
  tank: { code: "T101" },
  readingType,
  valueM3,
  temperatureC,
  timestamp: at(hour),
});

/** 1,000 m³ from a ship into tank T101. */
const facts = (changes: Partial<TransferRecordLike> = {}) =>
  factsFrom({
    type: "SHIP_TO_TANK",
    status: "READY",
    sourceType: "vessel",
    sourceId: "ship",
    destType: "tank",
    destId: "T101",
    plannedVolume: 1000,
    isgottChecklist: signedChecklist,
    ...changes,
  });

/** The same transfer once pumping has finished at 10:00 and every figure is in. */
const finished = (shore: number, ship: number, changes: Partial<TransferRecordLike> = {}) =>
  facts({
    status: "PENDING_CLOSURE",
    endTime: at(10),
    ullageReadings: [reading("opening", 500, 2), reading("closing", 500 + shore, 11)],
    shipFigures: [{ volumeM3: ship, timestamp: at(11) }],
    ...changes,
  });

const tank = { code: "T101", capacityM3: 5000 };
const methanol = { code: "MEOH", name: "Methanol", density: 791 };

test("the web app has the same copy of the rules", () => {
  const read = (path: string) => readFileSync(join(__dirname, path), "utf8");
  assert.equal(
    read("../../web/src/lib/transferRules.ts"),
    read("../src/lib/transferRules.ts"),
    "Copy your change to the other transferRules.ts as well."
  );
});

test("a ship transfer waits for a complete checklist with both signatures", () => {
  const blocker = (isgottChecklist: TransferRecordLike["isgottChecklist"]) =>
    transitionBlocker(facts({ status: "AWAITING_CHECKLIST", isgottChecklist }), "READY");

  assert.match(blocker(null)!, /has not been started/);
  assert.match(blocker({ ...signedChecklist, items: [{ status: "PENDING" }] })!, /1 unanswered item\./);
  assert.match(blocker({ ...signedChecklist, terminalSignedAt: null })!, /terminal has not signed/);
  assert.match(blocker({ ...signedChecklist, vesselSignedAt: null })!, /vessel has not signed/);
  assert.equal(blocker(signedChecklist), null);
});

test("a transfer without a ship needs no checklist", () => {
  const truck = facts({ type: "TANK_TO_TRUCK", isgottChecklist: null });
  assert.equal(transitionBlocker(truck, "READY"), null);
});

test("an item that is not compliant needs a reason", () => {
  assert.match(checklistAnswerProblem("NON_COMPLIANT", "  ")!, /Say why/);
  assert.equal(checklistAnswerProblem("NON_COMPLIANT", "Pennant missing"), null);
  assert.match(checklistAnswerProblem("MAYBE", null)!, /Answer with/);
});

test("pumping cannot start before the opening reading", () => {
  assert.match(transitionBlocker(facts(), "IN_PROGRESS")!, /opening reading for T101/);
  assert.equal(transitionBlocker(facts({ ullageReadings: [reading("opening", 500, 2)] }), "IN_PROGRESS"), null);
});

test("only a supervisor resumes or closes, and resuming or terminating takes a reason", () => {
  assert.ok(!rolesForMove("PAUSED", "IN_PROGRESS").includes("FIELD_OPERATOR"));
  assert.ok(!rolesForMove("PENDING_CLOSURE", "COMPLETED").includes("FIELD_OPERATOR"));
  assert.ok(rolesForMove("IN_PROGRESS", "PAUSED").includes("FIELD_OPERATOR"));
  assert.ok(reasonProblem("PAUSED", "IN_PROGRESS", null));
  assert.ok(reasonProblem("PAUSED", "TERMINATED", null));
  assert.equal(reasonProblem("READY", "IN_PROGRESS", null), null);
});

test("the shore figure is the change in tank level, in the direction of the transfer", () => {
  const receiving = { status: "IN_PROGRESS", ullageReadings: [reading("opening", 500, 2), reading("current", 800, 4)] };
  assert.deepEqual(shoreFigure(facts(receiving)), { volumeM3: 300, temperatureC: 25, final: false });

  const delivering = facts({
    type: "TANK_TO_SHIP",
    status: "PENDING_CLOSURE",
    sourceType: "tank",
    sourceId: "T101",
    destType: "vessel",
    destId: "ship",
    ullageReadings: [reading("opening", 500, 2), reading("current", 400, 4), reading("closing", 120, 6)],
  });
  assert.deepEqual(shoreFigure(delivering), { volumeM3: 380, temperatureC: 25, final: true });
});

test("a tank reading has to fit the tank, the stage and the direction", () => {
  const pumping = facts({ status: "IN_PROGRESS", ullageReadings: [reading("opening", 500, 2)] });
  const problem = (value: unknown, readingType = "current") => readingProblem(pumping, tank, { readingType, value });

  assert.equal(problem(800), null);
  assert.match(problem(400)!, /cannot be below the opening reading/);
  assert.match(problem(5001)!, /holds at most 5,000/);
  assert.match(problem("800")!, /Enter the tank level/);
  assert.match(problem(800, "closing")!, /cannot be recorded while the transfer is in progress/);
  assert.match(readingProblem(pumping, { code: "T102", capacityM3: 5000 }, { readingType: "current", value: 1 })!, /not part/);

  const stopped = { ...pumping, status: "COMPLETING" };
  assert.match(readingProblem(stopped, tank, { readingType: "closing", value: 1500 })!, /needs the tank temperature/);
});

test("halfway through, the running gap compares shore with ship and not with the bill of lading", () => {
  const { comparisons, status } = reconcile(
    facts({
      status: "IN_PROGRESS",
      ullageReadings: [reading("opening", 500, 2), reading("current", 900, 4)],
      shipFigures: [{ volumeM3: 401.4, timestamp: at(4) }],
    })
  );
  assert.deepEqual(comparisons.map((comparison) => [comparison.label, comparison.differencePct]), [["Shore vs ship", -0.349]]);
  assert.equal(status, "warning");
});

test("a transfer closes only within tolerance or with that very gap explained", () => {
  assert.equal(closureBlocker(finished(998, 1001)), null);

  const wide = finished(980, 1000);
  assert.equal(reconcile(wide).status, "critical");
  assert.match(closureBlocker(wide)!, /-2%, outside the ±0.5% tolerance/);

  const explained = { variance: { variancePct: -2, explanation: "Meter fault" } };
  assert.equal(closureBlocker(finished(980, 1000, explained)), null);
  assert.ok(closureBlocker(finished(960, 1000, explained)), "a new gap needs a new explanation");
});

test("the ship's figure counts as final only when reported after pumping finished", () => {
  const early = finished(1000, 1000, { shipFigures: [{ volumeM3: 1000, timestamp: at(9) }] });
  assert.match(transitionBlocker({ ...early, status: "COMPLETING" }, "PENDING_CLOSURE")!, /ship's final figure/);
});

test("the certificate corrects the volume to 15°C, or says why it cannot", () => {
  const result = certificateFigures(finished(1000, 1000), methanol);
  assert.deepEqual(result, {
    problem: null,
    figures: { grossVolumeM3: 1000, netVolume15C: 988, density: 791, temperatureC: 25 },
  });

  const problem = (...args: Parameters<typeof certificateFigures>) => certificateFigures(...args).problem;
  assert.match(problem(finished(1000, 1000), { ...methanol, code: "XXX" })!, /no 15°C correction factor/);
  assert.match(problem(finished(1000, 1000), { ...methanol, density: null })!, /density of Methanol is missing/);
  assert.match(problem(facts({ status: "IN_PROGRESS" }), methanol)!, /Submit the transfer for closure/);
});

test("a transfer is planned between two different tanks that fit it", () => {
  const T101 = { ...tank, currentLevelM3: 4500, compatibleProducts: [{ product: { id: "meoh" } }] };
  assert.match(tankProblem(T101, "receiving", 1000)!, /has room for 500 m³/);
  assert.equal(tankProblem(T101, "delivering", 1000), null);
  assert.match(tankProblem(T101, "delivering", 1000, { id: "bnz", name: "Benzene" })!, /not approved for Benzene/);

  const within = { sourceType: "tank", sourceId: "T101", destType: "tank" };
  assert.ok(sameTankProblem({ ...within, destId: "T101" }));
  assert.equal(sameTankProblem({ ...within, destId: "T102" }), null);
});
