/**
 * The "Try this" text makes numerical predictions. Check them against the exact path sum, in both
 * spin systems and all three languages.
 */

import type { TReadOnlyProperty } from "scenerystack/axon";
import { describe, expect, it } from "vitest";
import { SpinSystem } from "../../src/common/quantum/SpinSystem.js";
import { StringManager } from "../../src/i18n/StringManager.js";
import stringsEn from "../../src/i18n/strings_en.json";
import stringsEs from "../../src/i18n/strings_es.json";
import stringsFr from "../../src/i18n/strings_fr.json";
import { Analyzer } from "../../src/stern-gerlach-screen/model/devices/Analyzer.js";
import { expectedDetectedFraction } from "../../src/stern-gerlach-screen/model/devices/Counter.js";
import { ExperimentDefinition } from "../../src/stern-gerlach-screen/model/ExperimentDefinition.js";
import { InitialStateSetting } from "../../src/stern-gerlach-screen/model/InitialStateSetting.js";
import { SternGerlachModel } from "../../src/stern-gerlach-screen/model/SternGerlachModel.js";

const LOCALES = [stringsEn, stringsEs, stringsFr];

function modelFor(nameKey: string, system: SpinSystem, state = InitialStateSetting.PLUS_Z): SternGerlachModel {
  const model = new SternGerlachModel(() => 0.5);
  model.systemProperty.value = system;
  model.experimentProperty.value = ExperimentDefinition.PRESETS.find(
    (preset) => preset.nameKey === nameKey,
  ) as ExperimentDefinition;
  model.initialStateProperty.value = state;
  return model;
}

/** Detected percentages at the counters fed by the last analyzer, top to bottom on the board. */
function finalPercentages(model: SternGerlachModel): number[] {
  const last = model.graph.devices.filter((device) => device instanceof Analyzer).at(-1);
  return model.graph
    .getCounters()
    .filter((counter) => model.graph.getWiresInto(counter)[0]?.source === last)
    .sort((a, b) => b.positionProperty.value.y - a.positionProperty.value.y)
    .map(
      (counter) =>
        100 * expectedDetectedFraction(counter.probabilityProperty.value, model.deadEndProbabilityProperty.value),
    );
}

/** Asserts that the final counters split in the given ratio (percentages of their own sum). */
function expectSplit(model: SternGerlachModel, expected: number[]): void {
  const percentages = finalPercentages(model);
  const sum = percentages.reduce((a, b) => a + b, 0);
  expect(percentages).toHaveLength(expected.length);
  percentages.forEach((p, i) => {
    expect((100 * p) / sum).toBeCloseTo(expected[i] as number, 6);
  });
}

describe("guidance predictions", () => {
  const evenSplits = [
    { key: "singleX", state: InitialStateSetting.PLUS_Z },
    { key: "singleY", state: InitialStateSetting.PLUS_Z },
    { key: "zThenX", state: InitialStateSetting.PLUS_Z },
    { key: "zThenY", state: InitialStateSetting.PLUS_Z },
    { key: "xThenZ", state: InitialStateSetting.PLUS_X },
    { key: "threePolarizers", state: InitialStateSetting.PLUS_Z },
  ] as const;

  for (const { key, state } of evenSplits) {
    it(`${key}: 50/50 in spin ½, 25/50/25 in spin 1`, () => {
      expectSplit(modelFor(key, SpinSystem.SPIN_HALF, state), [50, 50]);
      expectSplit(modelFor(key, SpinSystem.SPIN_ONE, state), [25, 50, 25]);
      for (const strings of LOCALES) {
        expect(strings.experimentGuidance[key]).toContain("50/50");
        expect(strings.experimentGuidanceSpinOne[key]).toContain("25/50/25");
        expect(strings.experimentGuidanceSpinOne[key]).not.toContain("50/50");
      }
    });
  }

  it("spin1Intro: |+x⟩ splits 25/50/25", () => {
    expectSplit(modelFor("spin1Intro", SpinSystem.SPIN_ONE, InitialStateSetting.PLUS_X), [25, 50, 25]);
  });

  it("singleN: UP follows cos²(θ/2) in spin ½ and cos⁴(θ/2) in spin 1", () => {
    for (const [system, power] of [
      [SpinSystem.SPIN_HALF, 2],
      [SpinSystem.SPIN_ONE, 4],
    ] as const) {
      const model = modelFor("singleN", system);
      const analyzer = model.graph.devices.find((device) => device instanceof Analyzer) as Analyzer;
      analyzer.thetaProperty.value = 1;
      expect(finalPercentages(model)[0]).toBeCloseTo(100 * Math.cos(0.5) ** power, 6);
    }
  });

  it("blockedArm: spin 1 keeps interference between the two open arms until Watch is on", () => {
    const model = modelFor("blockedArm", SpinSystem.SPIN_ONE);
    const [up] = finalPercentages(model);
    expect(up).toBeCloseTo(75, 6);
    model.watchProperty.value = true;
    const [watchedUp, , watchedDown] = finalPercentages(model);
    expect(watchedUp).toBeCloseTo(100 * (5 / 12), 6);
    expect(watchedDown).toBeCloseTo(watchedUp as number, 6);
  });

  it("recombination: Watch changes the outcome for the state the text says to prepare", () => {
    for (const strings of LOCALES) {
      expect(strings.experimentGuidance.recombination).toContain("|+x⟩");
    }
    for (const system of [SpinSystem.SPIN_HALF, SpinSystem.SPIN_ONE]) {
      const model = modelFor("recombination", system, InitialStateSetting.PLUS_X);
      const [unwatched] = finalPercentages(model);
      model.watchProperty.value = true;
      expect(Math.abs((finalPercentages(model)[0] as number) - (unwatched as number))).toBeGreaterThan(10);
    }
  });

  it("falls back to the shared text for presets that read the same in both systems", () => {
    const strings = StringManager.getInstance().getExperimentStrings();
    const text = (property: TReadOnlyProperty<string>) => property.value;
    expect(text(strings.getGuidance("singleZ", true))).toBe(text(strings.getGuidance("singleZ", false)));
    expect(text(strings.getGuidance("singleX", true))).not.toBe(text(strings.getGuidance("singleX", false)));
  });
});

describe("startup link", () => {
  it("advertises ?spinOne with the value a boolean query parameter needs", () => {
    for (const strings of LOCALES) {
      expect(strings.experimentGuidance.spin1Intro).toContain("?spinOne=true");
    }
  });
});
