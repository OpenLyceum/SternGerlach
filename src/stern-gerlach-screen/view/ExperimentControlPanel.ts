/**
 * ExperimentControlPanel.ts
 *
 * The right-hand control panel: the preset-experiment combo box with apparatus
 * notation and guidance, the expected-value toggle, analytic Do-N batch buttons,
 * Reset Counts, plus watch and dead-end probability readouts. The quantum-system
 * chooser lives on the particle source (SourceNode) when Preferences enable
 * Spin 1. The initial-state chooser lives in StatePreparationAreaNode.
 */

import { DerivedProperty, DynamicProperty, PatternStringProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { roundSymmetric } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import type { Node } from "scenerystack/scenery";
import { HBox, HSeparator, RichText, Text, VBox } from "scenerystack/scenery";
import { Checkbox, ComboBox, RectangularPushButton } from "scenerystack/sun";
import { Utterance } from "scenerystack/utterance-queue";
import { SpinSystem } from "../../common/quantum/SpinSystem.js";
import {
  FLAT_RECTANGULAR_BUTTON_OPTIONS,
  LIGHT_SURFACE_TEXT_FILL,
  SIM_COMBO_BOX_OPTIONS,
} from "../../common/SternGerlachButtonOptions.js";
import { SternGerlachPanel } from "../../common/SternGerlachPanel.js";
import { FONTS, MARGINS, SPACING } from "../../common/SternGerlachViewConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import SternGerlachColors from "../../SternGerlachColors.js";
import { CONTROL_PANEL_WIDTH } from "../../SternGerlachConstants.js";
import { ExperimentDefinition } from "../model/ExperimentDefinition.js";
import type { SternGerlachModel } from "../model/SternGerlachModel.js";

/** Guidance column width — long FR/ES strings wrap instead of shrinking. */
const GUIDANCE_LINE_WRAP = 190;

/** Widest a row may be so the panel keeps its fixed width in every locale. */
const ROW_MAX_WIDTH = CONTROL_PANEL_WIDTH - 2 * MARGINS.PANEL_X;

/** The batch sizes offered by the Do-N buttons (Spins.doAction). */
const DO_N_SIZES = [10, 100, 1000] as const;

export class ExperimentControlPanel extends SternGerlachPanel {
  /**
   * @param model - the simulation model
   * @param listParent - node the combo box drops its list into (topmost in the screen view)
   */
  public constructor(model: SternGerlachModel, listParent: Node) {
    const strings = StringManager.getInstance();
    const controls = strings.getControlStrings();
    const a11y = strings.getSimA11yStrings();

    const title = new Text(controls.experimentStringProperty, {
      font: FONTS.HEADING,
      fill: SternGerlachColors.textColorProperty,
    });

    const comboBox = new ComboBox(
      model.experimentProperty,
      ExperimentDefinition.CHOICES.map((choice) => ({
        value: choice,
        createNode: () =>
          new Text(strings.getExperimentStrings().getName(choice.nameKey), {
            font: FONTS.LABEL,
            fill: LIGHT_SURFACE_TEXT_FILL,
            maxWidth: 160,
          }),
        accessibleName: strings.getExperimentStrings().getName(choice.nameKey),
      })),
      listParent,
      {
        ...SIM_COMBO_BOX_OPTIONS,
        xMargin: MARGINS.COMBO_X,
        yMargin: MARGINS.COMBO_Y,
        accessibleName: a11y.controls.experimentComboBoxStringProperty,
        maxWidth: ROW_MAX_WIDTH,
      },
    );

    // DynamicProperty tracks both the selected experiment AND the live locale.
    const notationProperty = new DynamicProperty<string, string, ExperimentDefinition>(model.experimentProperty, {
      derive: (experiment) => strings.getExperimentStrings().getNotation(experiment.notationKey),
    });
    const notationText = new Text(notationProperty, {
      font: FONTS.SUBHEADING,
      fill: SternGerlachColors.accentColorProperty,
      maxWidth: 190,
    });

    // Spin 1 splits differently from spin-½, so the predictions depend on the system too.
    const guidanceProperty = new DynamicProperty<string, string, TReadOnlyProperty<string>>(
      new DerivedProperty([model.experimentProperty, model.systemProperty], (experiment, system) =>
        strings.getExperimentStrings().getGuidance(experiment.guidanceKey, system === SpinSystem.SPIN_ONE),
      ),
    );
    const guidanceLabel = new Text(controls.guidanceStringProperty, {
      font: FONTS.RADIO_LABEL,
      fill: SternGerlachColors.textColorProperty,
    });
    const guidanceText = new RichText(guidanceProperty, {
      font: FONTS.CAPTION,
      fill: SternGerlachColors.textColorProperty,
      lineWrap: GUIDANCE_LINE_WRAP,
      leading: 3,
    });

    const deadEndPercentProperty = new DerivedProperty([model.deadEndProbabilityProperty], (p) =>
      roundSymmetric(100 * p),
    );
    const deadEndText = new Text(
      new PatternStringProperty(controls.deadEndPatternStringProperty, { percent: deadEndPercentProperty }),
      {
        font: FONTS.CAPTION,
        fill: SternGerlachColors.textColorProperty,
        maxWidth: 190,
      },
    );

    const checkboxOptions = {
      checkboxColor: SternGerlachColors.textColorProperty,
      checkboxColorBackground: SternGerlachColors.panelBackgroundColorProperty,
      spacing: SPACING.PANEL_ROW,
    };

    const watchCheckbox = new Checkbox(
      model.watchProperty,
      new Text(controls.watchStringProperty, {
        font: FONTS.LABEL,
        fill: SternGerlachColors.textColorProperty,
        maxWidth: 180,
      }),
      {
        ...checkboxOptions,
        accessibleName: a11y.controls.watchCheckboxStringProperty,
        accessibleContextResponseChecked: a11y.responses.watchOnStringProperty,
        accessibleContextResponseUnchecked: a11y.responses.watchOffStringProperty,
      },
    );

    const expectedValuesCheckbox = new Checkbox(
      model.expectedValuesVisibleProperty,
      new Text(controls.expectedValuesStringProperty, {
        font: FONTS.LABEL,
        fill: SternGerlachColors.textColorProperty,
        maxWidth: 180,
      }),
      { ...checkboxOptions, accessibleName: a11y.controls.expectedValuesCheckboxStringProperty },
    );

    const doNButtons = DO_N_SIZES.map((count) => {
      const labelProperty = new PatternStringProperty(controls.doNPatternStringProperty, { count });
      const accessibleName = new PatternStringProperty(a11y.controls.doNButtonPatternStringProperty, { count });
      const button = new RectangularPushButton({
        ...FLAT_RECTANGULAR_BUTTON_OPTIONS,
        baseColor: SternGerlachColors.controlSurfaceColorProperty,
        content: new Text(labelProperty, { font: FONTS.CONTROL, fill: LIGHT_SURFACE_TEXT_FILL }),
        listener: () => {
          model.doN(count);
          button.addAccessibleContextResponse(
            StringUtils.fillIn(a11y.responses.doNPatternStringProperty.value, {
              count: String(count),
              total: String(model.totalDetectedProperty.value),
            }),
          );
        },
        accessibleName,
      });
      return button;
    });
    const doNRow = new HBox({ children: doNButtons, spacing: SPACING.CONTROL_ROW, maxWidth: ROW_MAX_WIDTH });

    const resetCountsButton = new RectangularPushButton({
      ...FLAT_RECTANGULAR_BUTTON_OPTIONS,
      baseColor: SternGerlachColors.controlSurfaceColorProperty,
      content: new Text(controls.resetCountsStringProperty, { font: FONTS.CONTROL, fill: LIGHT_SURFACE_TEXT_FILL }),
      listener: () => {
        model.clearCounters();
        resetCountsButton.addAccessibleContextResponse(a11y.responses.countsResetStringProperty);
      },
      accessibleName: a11y.controls.resetCountsButtonStringProperty,
      maxWidth: ROW_MAX_WIDTH,
    });

    super(
      new VBox({
        children: [
          title,
          comboBox,
          notationText,
          guidanceLabel,
          guidanceText,
          new HSeparator(),
          watchCheckbox,
          expectedValuesCheckbox,
          deadEndText,
          new HSeparator(),
          doNRow,
          resetCountsButton,
        ],
        align: "left",
        spacing: SPACING.PANEL_ROW,
      }),
      { minWidth: CONTROL_PANEL_WIDTH, maxWidth: CONTROL_PANEL_WIDTH },
    );

    const experimentUtterance = new Utterance();
    const announceExperiment = (experiment: ExperimentDefinition): void => {
      experimentUtterance.alert = StringUtils.fillIn(a11y.responses.experimentChangedPatternStringProperty.value, {
        experiment: strings.getExperimentStrings().getName(experiment.nameKey).value,
      });
      this.addAccessibleContextResponse(experimentUtterance);
    };
    model.experimentProperty.lazyLink(announceExperiment);

    this.disposeEmitter.addListener(() => {
      model.experimentProperty.unlink(announceExperiment);
    });
  }
}
