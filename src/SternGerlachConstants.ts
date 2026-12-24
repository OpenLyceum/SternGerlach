/**
 * SternGerlachConstants.ts
 *
 * Central repository for every named numeric constant used across the
 * simulation. Bare numbers that carry semantic meaning (sizes, margins,
 * physics defaults, ranges) belong here rather than inline in model or view
 * code, so they are named, documented, and changed in one place.
 *
 * Conventions
 * ───────────
 *  - Physics / model values use SI units (metres, seconds, kilograms, …);
 *    note the unit in a comment on each value.
 *  - Layout / chrome values are in screen pixels.
 *  - Colour strings live in SternGerlachColors.ts, not here.
 *  - Computed expressions (e.g. `2 * Math.PI`) may stay inline.
 */

import { Range } from "scenerystack/dot";
import SternGerlachNamespace from "./SternGerlachNamespace.js";

// ── Layout / chrome (screen pixels) ───────────────────────────────────────────

/** Margin between the screen edge and edge-anchored controls (e.g. Reset All). */
export const SCREEN_VIEW_MARGIN = 20;

/** Corner radius shared by control panels and dialogs. */
export const PANEL_CORNER_RADIUS = 6;

// ── Experiment-board view layout (screen pixels) ──────────────────────────────

/** Size of the experiment board. */
export const EXPERIMENT_AREA_WIDTH = 745;
export const EXPERIMENT_AREA_HEIGHT = 540;

/** Width of the control panel: the column to the right of the board, which it must not overlap. */
export const CONTROL_PANEL_WIDTH = 234;

/** Gap between a counter's box and its count / percent / sample readout. */
export const COUNTER_READOUT_GAP = 7;

/** Widest a counter readout may get; longer text shrinks, so it always stays on the board. */
export const COUNTER_READOUT_MAX_WIDTH = 48;

/** Model-to-view scale: pixels per model unit. */
export const MODEL_VIEW_SCALE = 175;

/** Where model (0, 0) sits inside the experiment board's local frame. */
export const MODEL_ORIGIN_IN_AREA_X = 30;
export const MODEL_ORIGIN_IN_AREA_Y = 340;

// ── Experiment-board model coordinates ────────────────────────────────────────
// The experiment lives in an abstract model space: +x rightward along the beam,
// +y up, roughly x ∈ [0, 4], y ∈ [−1.2, 1.2]. The view maps it to pixels with a
// ModelViewTransform2 (scale ≈ 180 px per model unit, inverted y).

/** Half-width / half-height of the particle source, model units. */
export const SOURCE_HALF_WIDTH = 0.24;
export const SOURCE_HALF_HEIGHT = 0.17;

/** Half-width / half-height of an analyzer, model units. */
export const ANALYZER_HALF_WIDTH = 0.3;
export const ANALYZER_HALF_HEIGHT = 0.26;

/** Analyzer UP/DOWN output ports sit at ±(this ratio × half-height) from center. */
export const ANALYZER_PORT_SPACING_RATIO = 0.62;

/** Half-width / half-height of a magnet, model units. */
export const MAGNET_HALF_WIDTH = 0.28;
export const MAGNET_HALF_HEIGHT = 0.2;

/** Half-width / half-height of a counter, model units. */
export const COUNTER_HALF_WIDTH = 0.2;
export const COUNTER_HALF_HEIGHT = 0.14;

// ── Particle dynamics ─────────────────────────────────────────────────────────

/** Particle travel speed along wires, model units per second. */
export const PARTICLE_SPEED = 1.8;

/** Cap on simultaneously animated particles in continuous-beam mode. */
export const MAX_LIVE_PARTICLES = 500;

/** Continuous-beam emission rate range, particles per second ("None" … "Lots"). */
export const CONTINUOUS_RATE_RANGE = { min: 0, max: 60, defaultValue: 20 } as const;

/** Maximum magnet field-dial value (two digits, 0-99); φ = 2π·n/72. */
export const MAGNET_FIELD_NUMBER_MAX = 99;

// ── n̂ direction angles ────────────────────────────────────────────────────────

/**
 * Valid range of an analyzer's/magnet's own n̂ polar angle θ, radians. Shared by the device
 * Properties (which validate against it) and AnglesDialog's slider, so the control can never
 * drive a device outside the range its Property accepts.
 */
export const DIRECTION_THETA_RANGE = new Range(0, Math.PI);

/** Valid range of an analyzer's/magnet's own n̂ azimuthal angle φ, radians. See θ above. */
export const DIRECTION_PHI_RANGE = new Range(0, 2 * Math.PI);

SternGerlachNamespace.register("SternGerlachConstants", {
  SCREEN_VIEW_MARGIN,
  PANEL_CORNER_RADIUS,
  EXPERIMENT_AREA_WIDTH,
  EXPERIMENT_AREA_HEIGHT,
  CONTROL_PANEL_WIDTH,
  COUNTER_READOUT_GAP,
  COUNTER_READOUT_MAX_WIDTH,
  MODEL_VIEW_SCALE,
  MODEL_ORIGIN_IN_AREA_X,
  MODEL_ORIGIN_IN_AREA_Y,
  SOURCE_HALF_WIDTH,
  SOURCE_HALF_HEIGHT,
  ANALYZER_HALF_WIDTH,
  ANALYZER_HALF_HEIGHT,
  ANALYZER_PORT_SPACING_RATIO,
  MAGNET_HALF_WIDTH,
  MAGNET_HALF_HEIGHT,
  COUNTER_HALF_WIDTH,
  COUNTER_HALF_HEIGHT,
  PARTICLE_SPEED,
  MAX_LIVE_PARTICLES,
  CONTINUOUS_RATE_RANGE,
  MAGNET_FIELD_NUMBER_MAX,
  DIRECTION_THETA_RANGE,
  DIRECTION_PHI_RANGE,
});
