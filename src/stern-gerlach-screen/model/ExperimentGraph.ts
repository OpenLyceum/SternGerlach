/**
 * ExperimentGraph.ts
 *
 * The device graph of an experiment: observable collections of devices and
 * wires, plus the connectivity queries the engine and views need. One graph
 * model serves both preset experiments (populated by an
 * ExperimentDefinition) and the free-form builder (edited directly).
 *
 * Structural invariants, enforced on mutation (violations throw — Java would
 * hang or mis-compute on such graphs):
 *   - at most one wire per output port
 *   - every wire into a device comes from the same source device (this is
 *     what makes coherent recombination well-defined)
 *   - no cycles
 *   - at most one ParticleSource, and it cannot be wired into
 *
 * Structural changes are announced through coalesced emitters
 * (devicesChangedEmitter / wiresChangedEmitter / changedEmitter). Multi-step edits should be
 * wrapped in batch() so listeners rebuild once per edit rather than once per element.
 */

import { createObservableArray, Emitter, type ObservableArray } from "scenerystack/axon";
import { Counter } from "./devices/Counter.js";
import type { ExperimentDevice } from "./devices/ExperimentDevice.js";
import { ParticleSource } from "./devices/ParticleSource.js";
import type { Wire } from "./Wire.js";

/** Why a wire is illegal: `kind` lets the view explain a refusal, `message` is for thrown errors. */
export type WireProblem = {
  readonly kind: "invalidEndpoint" | "outputOccupied" | "differentSource" | "cycle";
  readonly message: string;
};

export class ExperimentGraph {
  /** All devices on the board, including the source. */
  public readonly devices: ObservableArray<ExperimentDevice>;

  /** All wires connecting output ports to input ports. */
  public readonly wires: ObservableArray<Wire>;

  /** Fires after any structural change (device or wire added/removed). Coalesced per batch. */
  public readonly changedEmitter: Emitter;

  /**
   * Fires when the device collection changed. Coalesced per batch, so a bulk rebuild emits once
   * instead of once per device — views rebuilding their device layer should listen here rather
   * than to `devices.elementAddedEmitter` / `elementRemovedEmitter`.
   */
  public readonly devicesChangedEmitter: Emitter;

  /**
   * Fires when the wire collection changed. Coalesced per batch, and kept separate from
   * `devicesChangedEmitter` so adding a wire never forces a device-layer rebuild — that would
   * dispose the very output port an in-progress wiring drag started from.
   */
  public readonly wiresChangedEmitter: Emitter;

  // Depth of nested batch() calls; change signals are held until this returns to zero.
  private batchDepth: number;
  private devicesDirty: boolean;
  private wiresDirty: boolean;

  public constructor() {
    this.devices = createObservableArray();
    this.wires = createObservableArray();
    this.changedEmitter = new Emitter();
    this.devicesChangedEmitter = new Emitter();
    this.wiresChangedEmitter = new Emitter();
    this.batchDepth = 0;
    this.devicesDirty = false;
    this.wiresDirty = false;

    const markDevices = () => {
      this.devicesDirty = true;
      this.flush();
    };
    const markWires = () => {
      this.wiresDirty = true;
      this.flush();
    };
    this.devices.elementAddedEmitter.addListener(markDevices);
    this.devices.elementRemovedEmitter.addListener(markDevices);
    this.wires.elementAddedEmitter.addListener(markWires);
    this.wires.elementRemovedEmitter.addListener(markWires);
  }

  /**
   * Runs `work` as one structural edit: change signals raised inside it are coalesced and emitted
   * once, after it returns. Nests safely, and still flushes if `work` throws. Without this, a
   * multi-device rebuild emits per element and listeners do O(n) full rebuilds for one edit.
   */
  public batch<T>(work: () => T): T {
    this.batchDepth++;
    try {
      return work();
    } finally {
      this.batchDepth--;
      this.flush();
    }
  }

  /** Emits any pending change signals, unless a batch is still open. */
  private flush(): void {
    if (this.batchDepth > 0) {
      return;
    }
    const devicesChanged = this.devicesDirty;
    const wiresChanged = this.wiresDirty;
    this.devicesDirty = false;
    this.wiresDirty = false;

    // Clear the flags before emitting: a listener may edit the graph re-entrantly.
    if (devicesChanged) {
      this.devicesChangedEmitter.emit();
    }
    if (wiresChanged) {
      this.wiresChangedEmitter.emit();
    }
    if (devicesChanged || wiresChanged) {
      this.changedEmitter.emit();
    }
  }

  /** Adds a device. At most one ParticleSource may exist. */
  public addDevice(device: ExperimentDevice): void {
    if (device instanceof ParticleSource && this.getSource() !== null) {
      throw new Error("the graph already has a particle source");
    }
    if (this.devices.includes(device)) {
      throw new Error(`device ${device.id} is already in the graph`);
    }
    this.devices.push(device);
  }

  /** Removes a device and every wire attached to it, as one structural edit. */
  public removeDevice(device: ExperimentDevice): void {
    this.batch(() => {
      for (const wire of this.wires.filter((w) => w.source === device || w.target === device)) {
        this.wires.remove(wire);
      }
      this.devices.remove(device);
    });
  }

  /**
   * Adds a wire, enforcing the structural invariants. Throws on violation; callers performing
   * user-driven edits should validate with canAddWire first.
   */
  public addWire(wire: Wire): void {
    const problem = this.wireProblem(wire, null);
    if (problem !== null) {
      throw new Error(problem.message);
    }
    this.wires.push(wire);
  }

  /** Whether the wire could be added without violating any invariant. */
  public canAddWire(wire: Wire): boolean {
    return this.wireProblem(wire, null) === null;
  }

  /**
   * Whether the wire would be legal if it replaced the wire currently on the same output port.
   * Lets a re-route be validated without mutating the graph (and so without a change signal).
   */
  public canRewire(wire: Wire): boolean {
    return this.getRewireProblem(wire) === null;
  }

  /** As canRewire, but says which invariant the re-route would violate (null when it is legal). */
  public getRewireProblem(wire: Wire): WireProblem | null {
    return this.wireProblem(wire, this.getWireFrom(wire.source, wire.outputIndex));
  }

  /** Removes a wire. */
  public removeWire(wire: Wire): void {
    this.wires.remove(wire);
  }

  /** Removes every device and wire, as one structural edit. */
  public clear(): void {
    this.batch(() => {
      // Copy before iterating: removal mutates the observable arrays.
      for (const wire of this.wires.slice()) {
        this.wires.remove(wire);
      }
      for (const device of this.devices.slice()) {
        this.devices.remove(device);
      }
    });
  }

  /** The device wired to the given output port, or null if the port is unwired (Java getNextComponent). */
  public getNext(device: ExperimentDevice, outputIndex: number): ExperimentDevice | null {
    const wire = this.wires.find((w) => w.source === device && w.outputIndex === outputIndex);
    return wire ? wire.target : null;
  }

  /** All wires whose target is the given device. */
  public getWiresInto(device: ExperimentDevice): Wire[] {
    return this.wires.filter((w) => w.target === device);
  }

  /** The wire leaving the given output port, if any. */
  public getWireFrom(device: ExperimentDevice, outputIndex: number): Wire | null {
    return this.wires.find((w) => w.source === device && w.outputIndex === outputIndex) ?? null;
  }

  /** The experiment's single particle source, or null while the graph is empty. */
  public getSource(): ParticleSource | null {
    return (this.devices.find((device) => device instanceof ParticleSource) as ParticleSource | undefined) ?? null;
  }

  /** 1-based position of a device among the devices of its own kind, in board order ("Analyzer 2"). */
  public getOrdinal(device: ExperimentDevice): number {
    return this.devices.filter((other) => other.constructor === device.constructor).indexOf(device) + 1;
  }

  /** All counters, in insertion order (presets insert top-to-bottom). */
  public getCounters(): Counter[] {
    return this.devices.filter((device) => device instanceof Counter) as Counter[];
  }

  /**
   * Null if the wire is legal, otherwise a description of the violated invariant. A non-null
   * `replacing` wire is treated as already removed.
   */
  private wireProblem(wire: Wire, replacing: Wire | null): WireProblem | null {
    if (!(this.devices.includes(wire.source) && this.devices.includes(wire.target))) {
      return { kind: "invalidEndpoint", message: "both wire endpoints must be devices in the graph" };
    }
    if (!wire.target.hasInput) {
      return { kind: "invalidEndpoint", message: `${wire.target.id} has no input port` };
    }
    if (wire.source === wire.target) {
      return { kind: "cycle", message: "a device cannot be wired to itself" };
    }
    const occupant = this.getWireFrom(wire.source, wire.outputIndex);
    if (occupant !== null && occupant !== replacing) {
      return { kind: "outputOccupied", message: `output ${wire.outputIndex} of ${wire.source.id} is already wired` };
    }

    // Recombination requires every wire into a device to come from the same source device.
    const wiresIn = this.getWiresInto(wire.target).filter((w) => w !== replacing);
    if (wiresIn.some((w) => w.source !== wire.source)) {
      return { kind: "differentSource", message: `${wire.target.id} already receives input from a different device` };
    }

    // Reject cycles: the wire may not make its source reachable from its target.
    if (this.isReachable(wire.target, wire.source, replacing)) {
      return { kind: "cycle", message: "the wire would create a cycle" };
    }

    return null;
  }

  /** Whether `to` can be reached from `from` by following wires forward, skipping `ignored`. */
  private isReachable(from: ExperimentDevice, to: ExperimentDevice, ignored: Wire | null): boolean {
    if (from === to) {
      return true;
    }
    const visited = new Set<ExperimentDevice>([from]);
    const frontier: ExperimentDevice[] = [from];
    while (frontier.length > 0) {
      const device = frontier.pop() as ExperimentDevice;
      for (const wire of this.wires) {
        if (wire !== ignored && wire.source === device && !visited.has(wire.target)) {
          if (wire.target === to) {
            return true;
          }
          visited.add(wire.target);
          frontier.push(wire.target);
        }
      }
    }
    return false;
  }
}
