/**
 * SourceSystemChooserNode.ts
 *
 * Quantum-system radios (Spin ½ / Spin 1) shown next to the particle source when
 * Preferences enable Spin 1. Kept outside SourceNode so a system switch can
 * rebuild the device layer without disposing these radios mid-click (which
 * broke Voicing with "utterance is not an Utterance").
 */

import type { Property, TReadOnlyProperty } from "scenerystack/axon";
import { Text } from "scenerystack/scenery";
import { AquaRadioButtonGroup } from "scenerystack/sun";
import { SpinSystem } from "../../../common/quantum/SpinSystem.js";
import { SternGerlachPanel } from "../../../common/SternGerlachPanel.js";
import { FONTS, MARGINS, SPACING } from "../../../common/SternGerlachViewConstants.js";
import { StringManager } from "../../../i18n/StringManager.js";
import SternGerlachColors from "../../../SternGerlachColors.js";

export class SourceSystemChooserNode extends SternGerlachPanel {
  public constructor(systemProperty: Property<SpinSystem>, spinOneEnabledProperty: TReadOnlyProperty<boolean>) {
    const strings = StringManager.getInstance();
    const systems = strings.getSystemStrings();
    const a11y = strings.getSimA11yStrings();

    const radioFont = FONTS.RADIO_LABEL;
    const labelFill = SternGerlachColors.textColorProperty;

    const radioGroup = new AquaRadioButtonGroup(
      systemProperty,
      [
        {
          value: SpinSystem.SPIN_HALF,
          createNode: () => new Text(systems.spinHalfStringProperty, { font: radioFont, fill: labelFill }),
        },
        {
          value: SpinSystem.SPIN_ONE,
          createNode: () => new Text(systems.spinOneStringProperty, { font: radioFont, fill: labelFill }),
        },
      ],
      {
        orientation: "vertical",
        spacing: SPACING.CONTROL_ROW,
        radioButtonOptions: { radius: 7 },
        accessibleName: a11y.controls.systemRadioGroupStringProperty,
      },
    );

    super(radioGroup, { xMargin: MARGINS.TOOL_X, yMargin: MARGINS.SYSTEM_Y, visibleProperty: spinOneEnabledProperty });
  }
}
