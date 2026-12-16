import { PhetFont } from "scenerystack/scenery-phet";

/** Text styles shared by the board, control panels and dialogs. */
export const FONTS = {
  DEVICE_DETAIL: new PhetFont(10),
  CAPTION: new PhetFont(11),
  SMALL: new PhetFont(12),
  CONTROL: new PhetFont(13),
  LABEL: new PhetFont(14),
  READOUT: new PhetFont(15),
  ANGLE: new PhetFont(16),
  RADIO_LABEL: new PhetFont({ size: 12, weight: "bold" }),
  SUBHEADING: new PhetFont({ size: 13, weight: "bold" }),
  LABEL_BOLD: new PhetFont({ size: 14, weight: "bold" }),
  READOUT_BOLD: new PhetFont({ size: 15, weight: "bold" }),
  HEADING: new PhetFont({ size: 16, weight: "bold" }),
  PREFERENCES_TITLE: new PhetFont({ size: 18, weight: "bold" }),
  TITLE: new PhetFont({ size: 20, weight: "bold" }),
  ANALYZER: new PhetFont({ size: 22, weight: "bold" }),
} as const;

/** Gaps between controls and sections, in pixels. */
export const SPACING = {
  COMPACT_DEVICE: 2,
  DIRECTION_CHOICES: 3,
  CAPTION: 4,
  CONTROL_ROW: 6,
  PANEL_ROW: 8,
  STATE_SECTIONS: 12,
  DIALOG_SECTIONS: 14,
  BASIS_CHOICES: 16,
  ANGLE_CONTROLS: 18,
  ANGLE_SECTIONS: 24,
  AMPLITUDE_COLUMNS: 14,
  AMPLITUDE_ROWS: 10,
} as const;

/** Insets for controls and panels, in pixels. */
export const MARGINS = {
  COMPACT_X: 4,
  DIRECTION_X: 5,
  AMPLITUDE_X: 6,
  TOOL_X: 8,
  COMBO_X: 10,
  PANEL_X: 12,
  COMPACT_Y: 2,
  SMALL_Y: 3,
  TOOLBOX_Y: 6,
  COMBO_Y: 7,
  SYSTEM_Y: 8,
  PANEL_Y: 10,
} as const;
