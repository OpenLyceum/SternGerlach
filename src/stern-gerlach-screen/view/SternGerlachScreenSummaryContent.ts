/**
 * SternGerlachScreenSummaryContent.ts
 *
 * The accessible screen summary read by screen readers (SceneryStack's
 * Interactive Description). `currentDetailsContentProperty` is a live DerivedProperty
 * over experiment, system, initial state, detection count, watch, dead-end
 * probability, and builder mode, followed by the result of every counter, so screen-reader users can re-read the
 * simulation's current state.
 */

import { DerivedProperty, DynamicProperty, PatternStringProperty } from "scenerystack/axon";
import { roundSymmetric } from "scenerystack/dot";
import { ScreenSummaryContent } from "scenerystack/sim";
import { SpinSystem } from "../../common/quantum/SpinSystem.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ExperimentDefinition } from "../model/ExperimentDefinition.js";
import { InitialStateSetting } from "../model/InitialStateSetting.js";
import type { SternGerlachModel } from "../model/SternGerlachModel.js";
import { DeviceDescriber } from "./DeviceDescriber.js";

export class SternGerlachScreenSummaryContent extends ScreenSummaryContent {
  public constructor(model: SternGerlachModel) {
    const strings = StringManager.getInstance();
    const a11y = strings.getSimA11yStrings();
    const controls = strings.getControlStrings();
    const systems = strings.getSystemStrings();

    // DynamicProperty tracks both the selected experiment AND the live locale.
    const experimentNameProperty = new DynamicProperty<string, string, ExperimentDefinition>(model.experimentProperty, {
      derive: (experiment) => strings.getExperimentStrings().getName(experiment.nameKey),
    });

    const systemNameProperty = new DerivedProperty(
      [model.systemProperty, systems.spinHalfStringProperty, systems.spinOneStringProperty],
      (system) =>
        system === SpinSystem.SPIN_ONE ? systems.spinOneStringProperty.value : systems.spinHalfStringProperty.value,
    );

    const unknownNumberProperty = new DerivedProperty([model.initialStateProperty], (setting) =>
      setting.unknownIndex !== null ? setting.unknownIndex + 1 : 1,
    );
    const unknownLabel = new PatternStringProperty(controls.unknownPatternStringProperty, {
      number: unknownNumberProperty,
    });

    const initialStateNameProperty = new DerivedProperty(
      [
        model.initialStateProperty,
        unknownLabel,
        controls.plusZStringProperty,
        controls.minusZStringProperty,
        controls.plusXStringProperty,
        controls.minusXStringProperty,
        controls.randomStringProperty,
        controls.userStateStringProperty,
      ],
      (setting, unknown, plusZ, minusZ, plusX, minusX, random, user) => {
        if (setting === InitialStateSetting.PLUS_Z) {
          return plusZ;
        }
        if (setting === InitialStateSetting.MINUS_Z) {
          return minusZ;
        }
        if (setting === InitialStateSetting.PLUS_X) {
          return plusX;
        }
        if (setting === InitialStateSetting.MINUS_X) {
          return minusX;
        }
        if (setting.unknownIndex !== null) {
          return unknown;
        }
        if (setting.isUser) {
          return user;
        }
        return random;
      },
    );

    const watchStatusProperty = new DerivedProperty(
      [model.watchProperty, a11y.watchOnStringProperty, a11y.watchOffStringProperty],
      (watch, on, off) => (watch ? on : off),
    );

    const deadEndPercentProperty = new DerivedProperty([model.deadEndProbabilityProperty], (p) =>
      roundSymmetric(100 * p),
    );

    const currentDetailsBase = new PatternStringProperty(a11y.currentDetailsPatternStringProperty, {
      experiment: experimentNameProperty,
      system: systemNameProperty,
      initialState: initialStateNameProperty,
      total: model.totalDetectedProperty,
      watchStatus: watchStatusProperty,
      deadEnd: deadEndPercentProperty,
    });

    const currentDetailsContentProperty = new DerivedProperty(
      [currentDetailsBase, model.isCustomProperty, a11y.currentDetailsBuilderSuffixStringProperty],
      (base, isCustom, suffix) => (isCustom ? `${base}${suffix}` : base),
    );

    super({
      playAreaContent: a11y.screenSummary.playAreaStringProperty,
      controlAreaContent: a11y.screenSummary.controlAreaStringProperty,
      currentDetailsContent: [currentDetailsContentProperty, new DeviceDescriber(model).createResultsProperty()],
      interactionHintContent: a11y.screenSummary.interactionHintStringProperty,
    });
  }
}
