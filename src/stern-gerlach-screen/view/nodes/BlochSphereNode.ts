/**
 * BlochSphereNode.ts
 *
 * A compact spin-½ Bloch sphere: unit circle with X/Y/Z axes and a state vector, in the same
 * tilted projection as DirectionSphereNode so every direction, ±y included, is visible.
 * Drawn in local view coordinates; no PhET tandem instrumentation.
 */

import type { TReadOnlyProperty } from "scenerystack/axon";
import { Shape } from "scenerystack/kite";
import { Circle, Line, Node, Path, RichText } from "scenerystack/scenery";
import { disposeOwnedChildren } from "../../../common/disposeOwnedChildren.js";
import type { BlochVector } from "../../../common/quantum/StateDisplay.js";
import { FONTS } from "../../../common/SternGerlachViewConstants.js";
import SternGerlachColors from "../../../SternGerlachColors.js";
import { EQUATOR_INCLINATION, projectToView } from "./sphereProjection.js";

const RADIUS = 48;

export class BlochSphereNode extends Node {
  private readonly disposeBlochSphereNode: () => void;

  /**
   * @param blochProperty - Cartesian Bloch vector, or null when no definite state is shown
   */
  public constructor(blochProperty: TReadOnlyProperty<BlochVector | null>) {
    super({ pickable: false });

    const sphere = new Circle(RADIUS, {
      fill: SternGerlachColors.controlSurfaceColorProperty,
      stroke: SternGerlachColors.experimentAreaStrokeProperty,
      lineWidth: 1.5,
    });
    this.addChild(sphere);

    // The tipped equator and the three axes suggest the 3-D sphere in 2-D.
    this.addChild(
      new Path(new Shape().ellipse(0, 0, RADIUS, RADIUS * Math.sin(EQUATOR_INCLINATION), 0), {
        stroke: SternGerlachColors.experimentAreaStrokeProperty,
        lineWidth: 1,
        lineDash: [4, 3],
      }),
    );
    const plusX = projectToView(1, 0, 0, RADIUS);
    const plusY = projectToView(0, 1, 0, RADIUS);
    const plusZ = projectToView(0, 0, 1, RADIUS);
    for (const axis of [plusX, plusY, plusZ]) {
      this.addChild(
        new Line(axis.negated(), axis, {
          stroke: SternGerlachColors.experimentAreaStrokeProperty,
          lineWidth: 1,
        }),
      );
    }

    const labelFont = FONTS.CAPTION;
    const labelFill = SternGerlachColors.controlSurfaceTextColorProperty;
    const zPlus = new RichText("|+⟩", { font: labelFont, fill: labelFill });
    zPlus.centerX = 0;
    zPlus.bottom = -RADIUS - 2;
    const zMinus = new RichText("|−⟩", { font: labelFont, fill: labelFill });
    zMinus.centerX = 0;
    zMinus.top = RADIUS + 2;
    const xPlus = new RichText("|+x⟩", { font: labelFont, fill: labelFill });
    xPlus.centerX = plusX.x;
    xPlus.top = plusX.y + 3;
    const yPlus = new RichText("|+y⟩", { font: labelFont, fill: labelFill });
    yPlus.left = RADIUS + 4;
    yPlus.centerY = plusY.y;
    this.addChild(zPlus);
    this.addChild(zMinus);
    this.addChild(xPlus);
    this.addChild(yPlus);

    const stateArrow = new Line(0, 0, 0, 0, {
      stroke: SternGerlachColors.particleColorProperty,
      lineWidth: 3,
    });
    const stateTip = new Circle(4, { fill: SternGerlachColors.particleColorProperty });
    this.addChild(stateArrow);
    this.addChild(stateTip);

    const listener = (bloch: BlochVector | null) => {
      const visible = bloch !== null;
      stateArrow.visible = visible;
      stateTip.visible = visible;
      if (!bloch) {
        return;
      }
      const tip = projectToView(bloch.x, bloch.y, bloch.z, RADIUS);
      stateArrow.setPoint2(tip);
      stateTip.center = tip;
    };
    blochProperty.link(listener);

    this.disposeBlochSphereNode = () => blochProperty.unlink(listener);
  }

  public override dispose(): void {
    this.disposeBlochSphereNode();
    disposeOwnedChildren(this);
    super.dispose();
  }
}
