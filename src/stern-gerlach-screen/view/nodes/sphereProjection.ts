/**
 * sphereProjection.ts
 *
 * The 2-D projection shared by the Bloch sphere and the n̂ direction sphere: +Z up, the equator
 * tipped slightly toward the camera, and +X offset so that all three axes are distinguishable.
 */

import { Vector2 } from "scenerystack/dot";

/** Camera tip of the equator ellipse (radians). */
export const EQUATOR_INCLINATION = (10 * Math.PI) / 180;

/** Azimuthal offset so +X is not edge-on (radians). */
export const X_AXIS_OFFSET = (20 * Math.PI) / 180;

/** View-space offset from the sphere's center of the Cartesian point (x, y, z), for a unit sphere of `radius` px. */
export function projectToView(x: number, y: number, z: number, radius: number): Vector2 {
  const across = x * Math.sin(X_AXIS_OFFSET) + y * Math.cos(X_AXIS_OFFSET);
  const toward = x * Math.cos(X_AXIS_OFFSET) - y * Math.sin(X_AXIS_OFFSET);
  return new Vector2(radius * across, radius * (toward * Math.sin(EQUATOR_INCLINATION) - z));
}
