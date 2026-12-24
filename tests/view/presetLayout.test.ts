/**
 * Every preset's counters, with their count / percent / sample readouts, must stay on the board
 * (the control panel starts where the board ends) and clear of one another in both spin systems.
 */

import { Bounds2, type Vector2 } from "scenerystack/dot";
import { Node, Rectangle } from "scenerystack/scenery";
import { describe, expect, it } from "vitest";
import { SpinSystem } from "../../src/common/quantum/SpinSystem.js";
import {
  CONTROL_PANEL_WIDTH,
  COUNTER_READOUT_GAP,
  COUNTER_READOUT_MAX_WIDTH,
  EXPERIMENT_AREA_HEIGHT,
  EXPERIMENT_AREA_WIDTH,
  MODEL_ORIGIN_IN_AREA_X,
  MODEL_ORIGIN_IN_AREA_Y,
  MODEL_VIEW_SCALE,
  SCREEN_VIEW_MARGIN,
} from "../../src/SternGerlachConstants.js";
import { Analyzer } from "../../src/stern-gerlach-screen/model/devices/Analyzer.js";
import { Counter } from "../../src/stern-gerlach-screen/model/devices/Counter.js";
import type { ExperimentDevice } from "../../src/stern-gerlach-screen/model/devices/ExperimentDevice.js";
import { Magnet } from "../../src/stern-gerlach-screen/model/devices/Magnet.js";
import { ExperimentDefinition } from "../../src/stern-gerlach-screen/model/ExperimentDefinition.js";
import { SternGerlachModel } from "../../src/stern-gerlach-screen/model/SternGerlachModel.js";
import { ExperimentAreaNode } from "../../src/stern-gerlach-screen/view/ExperimentAreaNode.js";
import { installSimStub } from "./simStub.js";

installSimStub();

/** SceneryStack's default ScreenView width. */
const SCREEN_WIDTH = 1024;

/** The readout's extent above and below the counter's center: three lines of 15, 11 and 10 px text. */
const READOUT_TOP = 18;
const READOUT_BOTTOM = 30;

/** Board bounds of a counter's box and readout. */
function counterBounds(counter: Counter): Bounds2 {
  const x = MODEL_ORIGIN_IN_AREA_X + counter.positionProperty.value.x * MODEL_VIEW_SCALE;
  const y = MODEL_ORIGIN_IN_AREA_Y - counter.positionProperty.value.y * MODEL_VIEW_SCALE;
  const halfWidth = counter.halfWidth * MODEL_VIEW_SCALE;
  const halfHeight = counter.halfHeight * MODEL_VIEW_SCALE;
  return new Bounds2(
    x - halfWidth,
    y - Math.max(halfHeight, READOUT_TOP),
    x + halfWidth + COUNTER_READOUT_GAP + COUNTER_READOUT_MAX_WIDTH,
    y + Math.max(halfHeight, READOUT_BOTTOM),
  );
}

describe("preset layout", () => {
  it("leaves the control panel a column of its own beside the board", () => {
    expect(2 * SCREEN_VIEW_MARGIN + EXPERIMENT_AREA_WIDTH + CONTROL_PANEL_WIDTH).toBeLessThan(SCREEN_WIDTH);
  });

  for (const system of [SpinSystem.SPIN_HALF, SpinSystem.SPIN_ONE]) {
    for (const preset of ExperimentDefinition.PRESETS) {
      it(`${preset.nameKey} (${system.stateCount} states) shows every counter readout in full`, () => {
        const model = new SternGerlachModel(() => 0.5);
        model.systemProperty.value = system;
        model.experimentProperty.value = preset;
        const bounds = model.graph.getCounters().map(counterBounds);
        const board = new Bounds2(0, 0, EXPERIMENT_AREA_WIDTH, EXPERIMENT_AREA_HEIGHT);
        expect(bounds.filter((b) => !board.containsBounds(b))).toEqual([]);
        const overlapping = bounds.filter((b, i) => bounds.some((other, j) => j > i && b.intersectsBounds(other)));
        expect(overlapping).toEqual([]);
      });
    }
  }
});

describe("devices added from the toolbox by keyboard or click", () => {
  it("land in free space, clear of each other and of the initial-state panel", () => {
    const model = new SternGerlachModel(() => 0.5);
    const area = new ExperimentAreaNode(model);
    model.experimentProperty.value = ExperimentDefinition.CUSTOM;
    const panelBounds = new Bounds2(8, 0, 331, 200);
    const panel = new Node({ children: [Rectangle.bounds(panelBounds)] });

    const factories: ((position: Vector2) => ExperimentDevice)[] = [
      (position) => new Analyzer(position),
      (position) => new Magnet(position),
      (position) => new Counter(position),
      (position) => new Analyzer(position),
    ];
    for (const factory of factories) {
      area.addDeviceInFreeSpace(factory, [panel]);
    }

    const bodies = model.graph.devices.map((device) => {
      const center = area.mvt.modelToViewPosition(device.positionProperty.value);
      return Bounds2.point(center).dilatedXY(device.halfWidth * MODEL_VIEW_SCALE, device.halfHeight * MODEL_VIEW_SCALE);
    });
    expect(bodies).toHaveLength(5);
    expect(bodies.filter((b) => b.intersectsBounds(panelBounds))).toEqual([]);
    expect(bodies.filter((b, i) => bodies.some((other, j) => j > i && b.intersectsBounds(other)))).toEqual([]);
  });
});
