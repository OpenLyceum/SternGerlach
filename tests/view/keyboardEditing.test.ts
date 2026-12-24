/**
 * Builder-mode keyboard and screen-reader behaviour, driven through a real Display: focus and key
 * events go to the parallel DOM elements, as they do from a keyboard or assistive technology.
 */

import { Vector2 } from "scenerystack/dot";
import { Display, globalKeyStateTracker, Node } from "scenerystack/scenery";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Analyzer } from "../../src/stern-gerlach-screen/model/devices/Analyzer.js";
import { Counter } from "../../src/stern-gerlach-screen/model/devices/Counter.js";
import type { ExperimentDevice } from "../../src/stern-gerlach-screen/model/devices/ExperimentDevice.js";
import { Magnet } from "../../src/stern-gerlach-screen/model/devices/Magnet.js";
import { ExperimentDefinition } from "../../src/stern-gerlach-screen/model/ExperimentDefinition.js";
import { SternGerlachModel } from "../../src/stern-gerlach-screen/model/SternGerlachModel.js";
import { ExperimentAreaNode } from "../../src/stern-gerlach-screen/view/ExperimentAreaNode.js";
import { installSimStub } from "./simStub.js";

installSimStub();

let model: SternGerlachModel;
let area: ExperimentAreaNode;
let display: Display;
let analyzer: Analyzer;
let magnet: Magnet;
let counter: Counter;

beforeEach(() => {
  model = new SternGerlachModel(() => 0.5);
  model.experimentProperty.value = ExperimentDefinition.CUSTOM;
  analyzer = new Analyzer(new Vector2(1.2, 0));
  magnet = new Magnet(new Vector2(2, 0));
  counter = new Counter(new Vector2(3, 0));
  for (const device of [analyzer, magnet, counter]) {
    model.graph.addDevice(device);
  }
  area = new ExperimentAreaNode(model);
  display = new Display(new Node({ children: [area] }), {
    accessibility: true,
    // happy-dom's window is not identical to the global `self`, so listen on the element instead.
    listenToOnlyElement: true,
  });
  document.body.appendChild(display.domElement);
  display.initializeEvents();
  display.updateDisplay();
});

afterEach(() => {
  display.detachEvents();
  display.domElement.remove();
  display.dispose();
});

/** Focusable elements whose accessible name (label, aria-label or text) contains `name`. */
function elements(selector: string): HTMLElement[] {
  return [...display.domElement.querySelectorAll<HTMLElement>(selector)];
}

function named(selector: string, name: string): HTMLElement {
  const match = elements(selector).find((element) =>
    (element.getAttribute("aria-label") ?? element.textContent ?? "").includes(name),
  );
  if (!match) {
    throw new Error(`no ${selector} named "${name}" in ${display.domElement.innerHTML}`);
  }
  return match;
}

/** Presses and releases a key; returns whether the browser's own action for it was left alone. */
function press(element: HTMLElement, key: string, code = key): boolean {
  element.focus();
  const defaultKept = element.dispatchEvent(
    new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }),
  );
  element.dispatchEvent(new KeyboardEvent("keyup", { key, code, bubbles: true, cancelable: true }));
  globalKeyStateTracker.clearState();
  return defaultKept;
}

function positions(): string[] {
  return model.graph.devices.map((device: ExperimentDevice) => device.positionProperty.value.toString());
}

describe("arrow keys in Custom mode", () => {
  it("move a device only while the device itself has focus", () => {
    const before = analyzer.positionProperty.value.x;
    press(named("[tabindex='0']", "Stern–Gerlach analyzer 1"), "ArrowRight");
    expect(analyzer.positionProperty.value.x).toBeCloseTo(before + 0.1);
  });

  it("never move a device from a control inside it", () => {
    const controls = elements("input, button");
    // Source mode, blocker, analyzer type, magnet field and magnet type at least.
    expect(controls.length).toBeGreaterThan(10);
    const before = positions();
    for (const control of controls) {
      for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
        press(control, key);
      }
      press(control, "d", "KeyD");
    }
    expect(positions()).toEqual(before);
  });

  it("leave the browser free to move between radio buttons inside a device", () => {
    const radios = elements("input[type='radio']");
    expect(radios.length).toBeGreaterThan(8);
    // Focus the device first: that is where Tab comes from, with its drag listener attached.
    named("[tabindex='0']", "Stern–Gerlach analyzer 1").focus();
    expect(radios.filter((radio) => !press(radio, "ArrowRight"))).toHaveLength(0);
  });
});

describe("keyboard wiring", () => {
  it("names each port with its device and current connection, updated on activation", () => {
    const port = named("button", "plus output of Stern–Gerlach analyzer 1");
    expect(port.textContent).toContain("not connected");
    port.focus();
    port.click();
    display.updateDisplay();
    expect(model.graph.getNext(analyzer, 0)?.id).toBe(magnet.id);
    expect(document.activeElement?.textContent).toBe("plus output of Stern–Gerlach analyzer 1, connected to Magnet 1");
    (document.activeElement as HTMLElement).click();
    display.updateDisplay();
    expect(model.graph.getNext(analyzer, 0)?.id).toBe(counter.id);
    expect(document.activeElement?.textContent).toBe(
      "plus output of Stern–Gerlach analyzer 1, connected to Particle counter 1",
    );
  });

  it("numbers devices of the same kind", () => {
    model.graph.addDevice(new Analyzer(new Vector2(2.5, 0.8)));
    display.updateDisplay();
    expect(named("[tabindex='0']", "Stern–Gerlach analyzer 2")).toBeDefined();
  });
});

describe("deleting by keyboard", () => {
  it("moves focus to the device that takes its place", () => {
    press(named("[tabindex='0']", "Magnet 1"), "Delete");
    expect(model.graph.devices.includes(magnet)).toBe(false);
    expect(document.activeElement).toBe(named("[tabindex='0']", "Particle counter 1"));
  });

  it("moves focus to the previous device after deleting the last one with its delete button", () => {
    const button = named("button", "Delete Particle counter 1");
    button.focus();
    button.click();
    expect(model.graph.devices.includes(counter)).toBe(false);
    expect(document.activeElement).toBe(named("[tabindex='0']", "Magnet 1"));
  });
});

describe("counter results", () => {
  it("are in the parallel DOM with source port, count, percentage and expected value", () => {
    model.experimentProperty.value = ExperimentDefinition.DEFAULT;
    model.doN(100);
    display.updateDisplay();
    const paragraphs = () => elements("p").map((element) => element.textContent);
    expect(paragraphs()).toContain(
      "Particle counter 1, fed by plus output of Stern–Gerlach analyzer 1: count 100, 100.0% of detected atoms",
    );
    model.expectedValuesVisibleProperty.value = true;
    expect(paragraphs()).toContain(
      "Particle counter 2, fed by minus output of Stern–Gerlach analyzer 1: count 0, 0.0% of detected atoms, expected 0.0%",
    );
  });
});
