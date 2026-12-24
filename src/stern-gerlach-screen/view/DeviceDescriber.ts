/**
 * DeviceDescriber.ts
 *
 * Turns the device graph into words for screen readers: numbered device names, what each output
 * port is connected to, and what each counter has detected. Descriptions depend on the wiring as
 * well as on localized strings, so everything here is derived from both and updates on either.
 */

import { DerivedProperty, NumberProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { StringManager } from "../../i18n/StringManager.js";
import { Analyzer } from "../model/devices/Analyzer.js";
import { Counter, expectedDetectedFraction } from "../model/devices/Counter.js";
import type { ExperimentDevice } from "../model/devices/ExperimentDevice.js";
import { Magnet } from "../model/devices/Magnet.js";
import type { SternGerlachModel } from "../model/SternGerlachModel.js";

export class DeviceDescriber {
  private readonly model: SternGerlachModel;
  private readonly builder = StringManager.getInstance().getSimA11yStrings().builder;
  private readonly results = StringManager.getInstance().getSimA11yStrings().results;

  /** Bumped on every structural change, so descriptions can depend on the wiring. */
  private readonly graphRevisionProperty = new NumberProperty(0);

  /** Everything a description's words can depend on, other than counts. */
  private readonly wordingDependencies: readonly TReadOnlyProperty<unknown>[];

  /** @param model - the model described; the describer lives as long as it does */
  public constructor(model: SternGerlachModel) {
    this.model = model;
    this.wordingDependencies = [
      this.graphRevisionProperty,
      ...Object.values(this.builder),
      ...Object.values(this.results),
    ];
    model.graph.changedEmitter.addListener(() => {
      this.graphRevisionProperty.value++;
    });
  }

  /** "Stern–Gerlach analyzer 2": the name of a device, numbered among its own kind. */
  public getName(device: ExperimentDevice): string {
    const pattern =
      device instanceof Analyzer
        ? this.builder.analyzerDevicePatternStringProperty
        : device instanceof Magnet
          ? this.builder.magnetDevicePatternStringProperty
          : device instanceof Counter
            ? this.builder.counterDevicePatternStringProperty
            : this.builder.sourceDeviceStringProperty;
    return StringUtils.fillIn(pattern, { number: this.model.graph.getOrdinal(device) });
  }

  /** "plus output": the name of one output port, by what leaves through it. */
  public getOutputName(device: ExperimentDevice, outputIndex: number): string {
    if (!(device instanceof Analyzer)) {
      return this.builder.outputSingleStringProperty.value;
    }
    return [
      this.builder.outputUpStringProperty,
      this.builder.outputDownStringProperty,
      this.builder.outputZeroStringProperty,
    ][outputIndex]?.value as string;
  }

  /** "connected to Particle counter 1", or "not connected". */
  public getConnection(device: ExperimentDevice, outputIndex: number): string {
    const target = this.model.graph.getNext(device, outputIndex);
    return target
      ? StringUtils.fillIn(this.builder.connectedPatternStringProperty, { target: this.getName(target) })
      : this.builder.notConnectedStringProperty.value;
  }

  /** What a counter is wired to and how many atoms it has detected. */
  private getCounterResult(counter: Counter): string {
    const total = this.model.totalDetectedProperty.value;
    const count = counter.countProperty.value;
    const feeds = this.model.graph.getWiresInto(counter).map((wire) =>
      StringUtils.fillIn(this.builder.outputOfDevicePatternStringProperty, {
        output: this.getOutputName(wire.source, wire.outputIndex),
        device: this.getName(wire.source),
      }),
    );
    return StringUtils.fillIn(this.results.counterPatternStringProperty, {
      counter: this.getName(counter),
      feed: feeds.length > 0 ? feeds.join(", ") : this.results.noFeedStringProperty.value,
      count,
      percent: toFixed(total > 0 ? (100 * count) / total : 0, 1),
    });
  }

  /** Live getName(). The caller disposes it with the node that uses it. */
  public createNameProperty(device: ExperimentDevice): TReadOnlyProperty<string> {
    return DerivedProperty.deriveAny([...this.wordingDependencies], () => this.getName(device));
  }

  /** Live name built from a localized pattern with a {{device}} placeholder. The caller disposes it. */
  public createDevicePatternProperty(
    pattern: TReadOnlyProperty<string>,
    device: ExperimentDevice,
  ): TReadOnlyProperty<string> {
    // The pattern may itself be one of the wording strings; a dependency may be listed only once.
    return DerivedProperty.deriveAny([...new Set([...this.wordingDependencies, pattern])], () =>
      StringUtils.fillIn(pattern, { device: this.getName(device) }),
    );
  }

  /** Live name of an output port, including what it is connected to. The caller disposes it. */
  public createPortNameProperty(device: ExperimentDevice, outputIndex: number): TReadOnlyProperty<string> {
    return DerivedProperty.deriveAny([...this.wordingDependencies], () =>
      StringUtils.fillIn(this.builder.outputPortPatternStringProperty, {
        output: this.getOutputName(device, outputIndex),
        device: this.getName(device),
        connection: this.getConnection(device, outputIndex),
      }),
    );
  }

  /** Live result of one counter, with its expected value while those are shown. The caller disposes it. */
  public createCounterResultProperty(counter: Counter): TReadOnlyProperty<string> {
    const { totalDetectedProperty, expectedValuesVisibleProperty, deadEndProbabilityProperty } = this.model;
    return DerivedProperty.deriveAny(
      [
        ...this.wordingDependencies,
        counter.countProperty,
        counter.probabilityProperty,
        totalDetectedProperty,
        expectedValuesVisibleProperty,
        deadEndProbabilityProperty,
      ],
      () => {
        const result = this.getCounterResult(counter);
        const expected = expectedDetectedFraction(counter.probabilityProperty.value, deadEndProbabilityProperty.value);
        return expectedValuesVisibleProperty.value
          ? StringUtils.fillIn(this.results.counterWithExpectedPatternStringProperty, {
              result,
              percent: toFixed(100 * expected, 1),
            })
          : result;
      },
    );
  }

  /** Live one-paragraph summary of every counter on the board. */
  public createResultsProperty(): TReadOnlyProperty<string> {
    // Every count change also changes the total, so the total stands in for the individual counts.
    return DerivedProperty.deriveAny([...this.wordingDependencies, this.model.totalDetectedProperty], () => {
      const counters = this.model.graph.getCounters();
      return StringUtils.fillIn(this.results.resultsPatternStringProperty, {
        results:
          counters.length > 0
            ? counters.map((counter) => this.getCounterResult(counter)).join("; ")
            : this.results.noCountersStringProperty.value,
      });
    });
  }
}
