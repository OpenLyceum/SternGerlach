import { Property } from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import { Line } from "scenerystack/scenery";
import { describe, expect, it } from "vitest";
import type { BlochVector } from "../../src/common/quantum/StateDisplay.js";
import { BlochSphereNode } from "../../src/stern-gerlach-screen/view/nodes/BlochSphereNode.js";
import { projectToView } from "../../src/stern-gerlach-screen/view/nodes/sphereProjection.js";

describe("sphere projection", () => {
  it("keeps the six axis directions apart from each other and from the center", () => {
    const tips = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ].map(([x, y, z]) => projectToView(x as number, y as number, z as number, 48));
    const points = [Vector2.ZERO, ...tips];
    const distances = points.flatMap((a, i) => points.slice(i + 1).map((b) => a.distance(b)));
    expect(Math.min(...distances)).toBeGreaterThan(12);
    expect(tips[4]?.y).toBeCloseTo(-48); // +z is straight up
  });
});

describe("BlochSphereNode", () => {
  it("draws |+y⟩ and |−y⟩ as opposite, nonzero arrows", () => {
    const blochProperty = new Property<BlochVector | null>({ x: 0, y: 1, z: 0 });
    const node = new BlochSphereNode(blochProperty);
    const arrow = node.children.filter((child) => child instanceof Line).at(-1) as Line;
    const plusTip = arrow.p2.copy();
    blochProperty.value = { x: 0, y: -1, z: 0 };
    expect(plusTip.magnitude).toBeGreaterThan(40);
    expect(arrow.p2.plus(plusTip).magnitude).toBeCloseTo(0);
    node.dispose();
  });
});
