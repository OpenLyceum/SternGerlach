/**
 * StringManager.ts
 *
 * Centralizes all localized string access for the simulation.
 *
 * Strings are loaded from JSON files per locale and wrapped in reactive
 * Property objects by SceneryStack. When the user switches language in the
 * Preferences dialog, all StringProperties update automatically.
 *
 * ── How to add a locale ───────────────────────────────────────────────────────
 * 1. Create src/i18n/strings_XX.json with the same keys as strings_en.json
 * 2. Import it below and add `XX: stringsXX` to the locale map
 * 3. Add "XX" to `availableLocales` in src/init.ts
 *
 * ── How to add a string ───────────────────────────────────────────────────────
 * 1. Add the key + English value to strings_en.json
 * 2. Add the same key + translated value to ALL other locale files
 *    (TypeScript will show an error here if any locale is missing a key)
 * 3. Expose the new StringProperty via a new getter method below
 */

import type { ReadOnlyProperty } from "scenerystack/axon";
import { LocalizedString } from "scenerystack/chipper";
import stringsEn from "./strings_en.json";
import stringsEs from "./strings_es.json";
import stringsFr from "./strings_fr.json";

// ── Compile-time key-parity check ─────────────────────────────────────────────
// TypeScript errors here if any locale file is missing a key from English.
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsFr);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsFr satisfies typeof stringsEn);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsEs);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEs satisfies typeof stringsEn);

// ── Build the reactive string property tree ───────────────────────────────────
const stringProperties = LocalizedString.getNestedStringProperties({
  en: stringsEn,
  fr: stringsFr,
  es: stringsEs,
});

/** Looks up `<key>StringProperty` in a group of string properties, throwing if it is missing. */
function lookup(group: object, key: string, description: string): ReadOnlyProperty<string> {
  const property = (group as Readonly<Record<string, ReadOnlyProperty<string> | undefined>>)[`${key}StringProperty`];
  if (!property) {
    throw new Error(`no ${description} string for key "${key}"`);
  }
  return property;
}

/**
 * StringManager is a singleton that provides typed access to all localized
 * strings. Use `StringManager.getInstance()` everywhere — never construct it
 * directly.
 */
export class StringManager {
  private static instance: StringManager | null = null;

  private constructor() {
    // Private — obtain via getInstance()
  }

  public static getInstance(): StringManager {
    if (StringManager.instance === null) {
      StringManager.instance = new StringManager();
    }
    return StringManager.instance;
  }

  /**
   * The simulation title shown in the navigation bar and browser tab.
   * Updates automatically when the locale changes.
   */
  public getTitleStringProperty(): ReadOnlyProperty<string> {
    return stringProperties.titleStringProperty;
  }

  /**
   * Screen name StringProperties used when constructing Screen instances.
   * Each property updates automatically when the locale changes.
   */
  public getScreenNames(): {
    readonly simStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      simStringProperty: stringProperties.screens.simStringProperty,
    };
  }

  /**
   * Accessibility (Interactive Description) StringProperties.
   *
   * Returns the reactive `a11y` string tree used by the parallel DOM:
   *   - `screenSummary.*` — play-area / control-area overview and an interaction
   *     hint, read by `SternGerlachScreenSummaryContent`.
   *   - `currentDetails*` — pattern strings composed into a live
   *     `DerivedProperty` over model state (see `SternGerlachScreenSummaryContent`).
   *
   * Add `accessibleName` / `accessibleHelpText` strings for individual controls
   * to the `a11y` group too, then read them through this same nested tree.
   */
  public getA11yStrings() {
    return stringProperties.a11y;
  }

  /**
   * The Stern–Gerlach screen's `a11y.sim` group (screen summary, current details,
   * control / builder names, keyboard help and responses).
   */
  public getSimA11yStrings() {
    return stringProperties.a11y.sim;
  }

  /**
   * Simulation-specific preference labels shown in Preferences → Simulation.
   */
  public getPreferences() {
    return stringProperties.preferences;
  }

  /**
   * Preset-experiment strings, looked up by the `ExperimentDefinition` keys:
   * `getName(nameKey)`, `getNotation(notationKey)` (compact apparatus notation,
   * e.g. "[SGz → SGx]") and `getGuidance(guidanceKey, isSpinOne)` (prediction / observation
   * hints; spin 1 has its own text for the presets whose statistics differ from spin-½).
   */
  public getExperimentStrings() {
    return {
      getName: (nameKey: string): ReadOnlyProperty<string> =>
        lookup(stringProperties.experiments, nameKey, "experiment name"),
      getNotation: (notationKey: string): ReadOnlyProperty<string> =>
        lookup(stringProperties.experimentNotation, notationKey, "experiment notation"),
      getGuidance: (guidanceKey: string, isSpinOne: boolean): ReadOnlyProperty<string> =>
        lookup(
          isSpinOne && `${guidanceKey}StringProperty` in stringProperties.experimentGuidanceSpinOne
            ? stringProperties.experimentGuidanceSpinOne
            : stringProperties.experimentGuidance,
          guidanceKey,
          "experiment guidance",
        ),
    };
  }

  /**
   * Labels for the prepared-state readout (Bloch / ket / probabilities).
   */
  public getStatePreparationStrings() {
    return stringProperties.statePreparation;
  }

  /**
   * Patterns for the counter readouts (percent of detected atoms, sample size).
   */
  public getCounterStrings() {
    return stringProperties.counters;
  }

  /**
   * Short reasons shown on the board when a wire is refused in Custom mode.
   */
  public getWiringStrings() {
    return stringProperties.wiring;
  }

  /**
   * Labels for the sim's controls (experiment chooser, fire button, source mode, …).
   */
  public getControlStrings() {
    return stringProperties.controls;
  }

  /**
   * Titles and labels for the sim's dialogs (direction angles, user state, …).
   */
  public getDialogStrings() {
    return stringProperties.dialogs;
  }

  /**
   * Localized names of the quantum systems (spin-½, spin-1).
   */
  public getSystemStrings() {
    return stringProperties.systems;
  }

  /**
   * Labels for the builder-mode device toolbox (analyzer, magnet, counter).
   */
  public getToolboxStrings() {
    return stringProperties.toolbox;
  }
}
