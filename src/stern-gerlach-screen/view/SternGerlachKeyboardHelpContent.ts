/**
 * SternGerlachKeyboardHelpContent.ts
 *
 * Content for the keyboard-help dialog (the "?" button in the navigation bar).
 * Covers basic navigation, combo boxes, sliders and spinners, firing atoms, and builder-mode
 * drag / wire / delete interactions.
 */

import {
  BasicActionsKeyboardHelpSection,
  ComboBoxKeyboardHelpSection,
  KeyboardHelpIconFactory,
  KeyboardHelpSection,
  KeyboardHelpSectionRow,
  SliderControlsKeyboardHelpSection,
  SpinnerControlsKeyboardHelpSection,
  TextKeyNode,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import { StringManager } from "../../i18n/StringManager.js";

function fireAtomsSection(): KeyboardHelpSection {
  const a11y = StringManager.getInstance().getSimA11yStrings().keyboardHelp;
  const enterOrSpace = KeyboardHelpIconFactory.iconOrIcon(TextKeyNode.enter(), TextKeyNode.space());
  return new KeyboardHelpSection(a11y.fireHeadingStringProperty, [
    KeyboardHelpSectionRow.labelWithIcon(a11y.fireAtomStringProperty, enterOrSpace),
  ]);
}

function builderSection(): KeyboardHelpSection {
  const a11y = StringManager.getInstance().getSimA11yStrings().keyboardHelp;
  const deleteOrBackspace = KeyboardHelpIconFactory.iconOrIcon(TextKeyNode.delete(), TextKeyNode.backspace());
  return new KeyboardHelpSection(a11y.buildHeadingStringProperty, [
    KeyboardHelpSectionRow.labelWithIcon(
      a11y.moveDeviceStringProperty,
      KeyboardHelpIconFactory.arrowOrWasdKeysRowIcon(),
    ),
    KeyboardHelpSectionRow.labelWithIcon(a11y.deleteDeviceStringProperty, deleteOrBackspace),
  ]);
}

function wireSection(): KeyboardHelpSection {
  const a11y = StringManager.getInstance().getSimA11yStrings().keyboardHelp;
  const enterOrSpace = KeyboardHelpIconFactory.iconOrIcon(TextKeyNode.enter(), TextKeyNode.space());
  return new KeyboardHelpSection(a11y.wireHeadingStringProperty, [
    KeyboardHelpSectionRow.labelWithIcon(a11y.dragWireStringProperty, enterOrSpace),
  ]);
}

function blockerSection(): KeyboardHelpSection {
  const a11y = StringManager.getInstance().getSimA11yStrings().keyboardHelp;
  return new KeyboardHelpSection(a11y.blockerHeadingStringProperty, [
    KeyboardHelpSectionRow.labelWithIcon(
      a11y.blockerHelpStringProperty,
      KeyboardHelpIconFactory.iconOrIcon(TextKeyNode.enter(), TextKeyNode.space()),
    ),
  ]);
}

export class SternGerlachKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor() {
    const a11y = StringManager.getInstance().getSimA11yStrings().keyboardHelp;
    const left = [
      new BasicActionsKeyboardHelpSection({ withCheckboxContent: true }),
      new ComboBoxKeyboardHelpSection({ headingString: a11y.comboHeadingStringProperty }),
      new SliderControlsKeyboardHelpSection({ headingStringProperty: a11y.sliderHeadingStringProperty }),
    ];
    const right = [
      new SpinnerControlsKeyboardHelpSection(),
      fireAtomsSection(),
      builderSection(),
      wireSection(),
      blockerSection(),
    ];
    super(left, right);
    KeyboardHelpSection.alignHelpSectionIcons([...left, ...right]);
  }
}
