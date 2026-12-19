/**
 * ExperimentAreaNode.ts
 *
 * The experiment board: owns the ModelViewTransform2 (inverted y,
 * MODEL_VIEW_SCALE px per model unit) and stacked layers — wires < devices <
 * particles < wiring overlay. Device nodes rebuild when devices are
 * added/removed; wire nodes rebuild when wires change, so an in-progress
 * wiring drag never disposes the port it started from.
 *
 * In builder (CUSTOM) mode, devices are draggable (pointer + keyboard),
 * deletable, and their output ports can be dragged to input ports to wire the
 * graph. The board and its devices follow the active default/projector color
 * profile.
 */

import { DerivedProperty, PatternStringProperty, Property, type TReadOnlyProperty } from "scenerystack/axon";
import { roundSymmetric, Vector2 } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { ModelViewTransform2 } from "scenerystack/phetcommon";
import type { PressListenerEvent, TColor } from "scenerystack/scenery";
import {
  DragListener,
  FireListener,
  Node,
  Path,
  Rectangle,
  RichDragListener,
  RichText,
  Text,
} from "scenerystack/scenery";
import { RectangularPushButton, RectangularRadioButtonGroup } from "scenerystack/sun";
import { AnalyzerType } from "../../common/quantum/AnalyzerType.js";
import { FLAT_RECTANGULAR_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../../common/SternGerlachButtonOptions.js";
import { FONTS, MARGINS, SPACING } from "../../common/SternGerlachViewConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import SternGerlachColors from "../../SternGerlachColors.js";
import {
  EXPERIMENT_AREA_HEIGHT,
  EXPERIMENT_AREA_WIDTH,
  MODEL_ORIGIN_IN_AREA_X,
  MODEL_ORIGIN_IN_AREA_Y,
  MODEL_VIEW_SCALE,
} from "../../SternGerlachConstants.js";
import { Analyzer, NO_BLOCKED_OUTPUT } from "../model/devices/Analyzer.js";
import { Counter } from "../model/devices/Counter.js";
import type { ExperimentDevice } from "../model/devices/ExperimentDevice.js";
import { Magnet } from "../model/devices/Magnet.js";
import { ParticleSource, SourceMode } from "../model/devices/ParticleSource.js";
import type { SternGerlachModel } from "../model/SternGerlachModel.js";
import { Wire } from "../model/Wire.js";
import { BeamCanvasNode } from "./BeamCanvasNode.js";
import { AnglesDialog } from "./dialogs/AnglesDialog.js";
import { AnalyzerNode, analyzerLabelMarkup } from "./nodes/AnalyzerNode.js";
import { CounterNode } from "./nodes/CounterNode.js";
import { MagnetNode, magnetLabelMarkup } from "./nodes/MagnetNode.js";
import { PortNode } from "./nodes/PortNode.js";
import { SourceNode } from "./nodes/SourceNode.js";
import { SourceSystemChooserNode } from "./nodes/SourceSystemChooserNode.js";
import { WireNode } from "./nodes/WireNode.js";
import { ParticleLayerNode } from "./ParticleLayerNode.js";

/** Coarse builder grid, model units: dropped devices snap to multiples of this. */
const GRID = 0.1;
/** Pointer must release within this many pixels of an input port to connect. */
const CONNECT_THRESHOLD = 26;
/** Keyboard nudge per arrow press, model units. */
const KEYBOARD_STEP = 0.1;
/** Extra padding (model units) keeping device bodies inside the board. */
const BOARD_MARGIN = 0.05;

export class ExperimentAreaNode extends Node {
  /** Maps between experiment model coordinates and this node's local view frame. */
  public readonly mvt: ModelViewTransform2;

  private readonly model: SternGerlachModel;
  private readonly wireLayer: Node;
  private readonly deviceLayer: Node;
  private readonly particleLayer: ParticleLayerNode;
  private readonly beamLayer: BeamCanvasNode;
  private readonly overlayLayer: Node;

  /** Persistent system chooser (not rebuilt with devices — see SourceSystemChooserNode). */
  private readonly systemChooser: SourceSystemChooserNode;

  /** Unhooks the chooser from the previous source's positionProperty. */
  private unlinkSystemChooser: (() => void) | null = null;

  // Analyzer nodes currently on the board, so their which-path flashes can be faded each frame.
  private analyzerNodes: AnalyzerNode[] = [];

  // Counter nodes currently on the board, so their detection flashes can be faded each frame.
  private counterNodes: CounterNode[] = [];

  // Input port handles for the current devices, for highlighting legal wiring targets.
  private inputPorts: Map<ExperimentDevice, PortNode> = new Map();

  // Body-move drag listeners for the current devices, so a toolbox drag-out can hand off to one.
  private deviceDragListeners: Map<ExperimentDevice, { listener: DragListener; visual: Node }> = new Map();

  public constructor(model: SternGerlachModel) {
    super();
    this.model = model;

    this.mvt = ModelViewTransform2.createSinglePointScaleInvertedYMapping(
      Vector2.ZERO,
      new Vector2(MODEL_ORIGIN_IN_AREA_X, MODEL_ORIGIN_IN_AREA_Y),
      MODEL_VIEW_SCALE,
    );

    const board = new Rectangle(0, 0, EXPERIMENT_AREA_WIDTH, EXPERIMENT_AREA_HEIGHT, {
      cornerRadius: 10,
      fill: SternGerlachColors.experimentAreaFillProperty,
      stroke: SternGerlachColors.experimentAreaStrokeProperty,
      lineWidth: 1.5,
    });
    this.addChild(board);

    this.wireLayer = new Node();
    this.deviceLayer = new Node();
    this.particleLayer = new ParticleLayerNode(model.particleSystem, this.mvt);
    this.beamLayer = new BeamCanvasNode(model.particleSystem, this.mvt);
    this.overlayLayer = new Node({ pickable: false });
    this.addChild(this.wireLayer);
    this.addChild(this.deviceLayer);
    this.addChild(this.particleLayer);
    this.addChild(this.beamLayer);
    this.addChild(this.overlayLayer);

    // System radios sit beside the source and outlive device-layer rebuilds.
    this.systemChooser = new SourceSystemChooserNode(model.systemProperty, model.spinOneEnabledProperty);
    this.addChild(this.systemChooser);

    // Devices and wires rebuild independently so a wiring drag never disposes its own port node.
    // Both signals are coalesced per graph.batch(), so a preset switch rebuilds each layer once
    // instead of once per device/wire added and removed.
    model.graph.devicesChangedEmitter.addListener(() => this.rebuildDevices());
    model.graph.wiresChangedEmitter.addListener(() => this.rebuildWires());
    model.isCustomProperty.link(() => this.rebuildDevices());
    // A system switch changes analyzer output counts and valid types; refresh ports and selectors.
    model.systemProperty.lazyLink(() => {
      this.rebuildDevices();
      this.rebuildWires();
    });

    this.rebuildDevices();
    this.rebuildWires();
  }

  /** Call once per frame so particles track their model positions and flashes fade. */
  public step(dt: number): void {
    // Continuous beams paint on the lightweight canvas; single fires use crisp circles.
    const source = this.model.graph.getSource();
    const continuous = source !== null && source.sourceModeProperty.value === SourceMode.CONTINUOUS;
    this.particleLayer.visible = !continuous;
    this.beamLayer.visible = continuous;
    if (continuous) {
      this.beamLayer.update();
    } else {
      this.particleLayer.update();
    }
    for (const analyzerNode of this.analyzerNodes) {
      analyzerNode.stepFlashes(dt);
    }
    for (const counterNode of this.counterNodes) {
      counterNode.stepFlash(dt);
    }
  }

  /**
   * Creates a device under the pointer (from a toolbox drag-out) and hands the in-progress press
   * off to that device's own body-move drag listener, so it follows the pointer onto the board.
   * @param factory - builds the device given its initial model position
   * @param event - the press event forwarded from the toolbox icon
   */
  public createAndDragDevice(factory: (position: Vector2) => ExperimentDevice, event: PressListenerEvent): void {
    const modelPosition = this.mvt.viewToModelPosition(this.globalToLocalPoint(event.pointer.point));
    const device = factory(modelPosition);
    this.clampToBoard(device);
    // Adding the device rebuilds the device layer synchronously, populating deviceDragListeners.
    this.model.graph.addDevice(device);
    const entry = this.deviceDragListeners.get(device);
    entry?.listener.press(event, entry.visual);
  }

  /**
   * Adds a child that must be disposed with its parent. Scenery's Node.dispose() only calls
   * removeAllChildren() — it does not dispose children — so any child holding links to
   * long-lived Properties (a localized accessibleName, a PatternStringProperty) would stay
   * registered on them forever across device-layer rebuilds.
   */
  private static addDisposableChild(parent: Node, child: Node): void {
    parent.addChild(child);
    parent.disposeEmitter.addListener(() => child.dispose());
  }

  /** Recreates all device nodes from the current graph. */
  private rebuildDevices(): void {
    for (const child of this.deviceLayer.children.slice()) {
      child.dispose();
    }
    this.analyzerNodes = [];
    this.counterNodes = [];
    this.inputPorts = new Map();
    this.deviceDragListeners = new Map();

    const editable = this.model.isCustomProperty.value;
    for (const device of this.model.graph.devices) {
      this.deviceLayer.addChild(this.createDeviceNode(device, editable));
    }
    this.syncSystemChooser();
  }

  /**
   * Pins the system chooser to the left of the current source. The chooser itself is not
   * disposed on rebuild — only its position tracking is rewired to the new source instance.
   */
  private syncSystemChooser(): void {
    this.unlinkSystemChooser?.();
    this.unlinkSystemChooser = null;

    const source = this.model.graph.getSource();
    if (!source) {
      return;
    }

    const layout = () => {
      const viewPos = this.mvt.modelToViewPosition(source.positionProperty.value);
      const halfWidth = source.halfWidth * MODEL_VIEW_SCALE;
      this.systemChooser.right = viewPos.x - halfWidth - 10;
      this.systemChooser.centerY = viewPos.y;
    };
    source.positionProperty.link(layout);
    this.unlinkSystemChooser = () => source.positionProperty.unlink(layout);
  }

  /** Recreates all wire nodes from the current graph. */
  private rebuildWires(): void {
    for (const child of this.wireLayer.children.slice()) {
      child.dispose();
    }
    for (const wire of this.model.graph.wires) {
      this.wireLayer.addChild(new WireNode(wire, this.model.systemProperty, this.mvt));
    }
  }

  private createDeviceNode(device: ExperimentDevice, editable: boolean): Node {
    const visual = this.createDeviceVisual(device);
    const container = new Node({ children: [visual] });
    const posListener = (position: Vector2) => {
      container.translation = this.mvt.modelToViewPosition(position);
    };
    device.positionProperty.link(posListener);
    container.disposeEmitter.addListener(() => {
      device.positionProperty.unlink(posListener);
      visual.dispose();
    });

    // Exit-blocker radios sit on every analyzer (presets and Custom); builder-only rows
    // (type selector, direction button) stack below it when present.
    let belowVisual: Node = visual;
    if (device instanceof Analyzer) {
      const blockerSelector = this.createBlockerSelector(device, visual);
      container.addChild(blockerSelector);
      container.disposeEmitter.addListener(() => blockerSelector.dispose());
      belowVisual = blockerSelector;
    }

    if (editable) {
      this.makeEditable(device, container, visual, belowVisual);
    } else if (device instanceof Analyzer || device instanceof Magnet) {
      // Presets lock the type, but an n̂ device's own direction stays adjustable (e.g. Single n̂).
      const directionButton = this.createDirectionButton(device, belowVisual);
      container.addChild(directionButton);
      container.disposeEmitter.addListener(() => directionButton.dispose());
    }
    return container;
  }

  private createDeviceVisual(device: ExperimentDevice): Node {
    if (device instanceof ParticleSource) {
      return new SourceNode(device, () => this.model.fireSingleParticle());
    }
    if (device instanceof Analyzer) {
      const analyzerNode = new AnalyzerNode(
        device,
        this.model.systemProperty,
        this.model.watchProperty,
        this.model.particleSystem.analyzerExitEmitter,
      );
      this.analyzerNodes.push(analyzerNode);
      return analyzerNode;
    }
    if (device instanceof Magnet) {
      return new MagnetNode(device, this.model.systemProperty);
    }
    if (device instanceof Counter) {
      // Bar color follows the feeding port (UP cyan, DOWN magenta, NONE amber) and is
      // recomputed whenever the wiring changes, so builder-mode rewiring recolors the bar.
      const barFillProperty = new Property<TColor>(this.counterBarFill(device));
      const wireListener = () => {
        barFillProperty.value = this.counterBarFill(device);
      };
      this.model.graph.wiresChangedEmitter.addListener(wireListener);
      const counterNode = new CounterNode(
        device,
        this.model.totalDetectedProperty,
        this.model.expectedValuesVisibleProperty,
        this.model.deadEndProbabilityProperty,
        barFillProperty,
        this.model.particleSystem.particleDetectedEmitter,
      );
      counterNode.disposeEmitter.addListener(() => {
        this.model.graph.wiresChangedEmitter.removeListener(wireListener);
        barFillProperty.dispose();
      });
      this.counterNodes.push(counterNode);
      return counterNode;
    }
    throw new Error(`no view for device ${device.id}`);
  }

  /** Bar color for a counter, decided by the output port feeding it (UP/DOWN/NONE). */
  private counterBarFill(counter: Counter): TColor {
    const feed = this.model.graph.getWiresInto(counter)[0];
    if (feed?.outputIndex === 1) {
      return SternGerlachColors.counterBarDownFillProperty;
    }
    if (feed?.outputIndex === 2) {
      return SternGerlachColors.counterBarZeroFillProperty;
    }
    return SternGerlachColors.counterBarUpFillProperty;
  }

  /** Adds builder-mode interactivity to a device container: drag-to-move, delete, and wiring ports. */
  private makeEditable(device: ExperimentDevice, container: Node, visual: Node, typeSelectorAnchor: Node): void {
    const system = () => this.model.systemProperty.value;

    // Drag to move (pointer). Ports sit on top and consume presses, so this only moves the body.
    let modelStart = device.positionProperty.value;
    let pointerStart = Vector2.ZERO;
    const moveListener = new RichDragListener({
      dragListenerOptions: {
        start: (event) => {
          modelStart = device.positionProperty.value;
          pointerStart = this.globalToLocalPoint(event.pointer.point);
        },
        drag: (event) => {
          const here = this.globalToLocalPoint(event.pointer.point);
          device.positionProperty.value = modelStart.plus(this.mvt.viewToModelDelta(here.minus(pointerStart)));
          this.clampToBoard(device);
        },
        end: () => this.snapToGrid(device),
      },
      keyboardDragListenerOptions: {
        dragSpeed: 0,
        dragDelta: KEYBOARD_STEP * MODEL_VIEW_SCALE,
        drag: (_event, listener) => {
          const modelDelta = this.mvt.viewToModelDelta(listener.modelDelta);
          device.positionProperty.value = device.positionProperty.value.plus(modelDelta);
          this.clampToBoard(device);
        },
        end: () => this.snapToGrid(device),
      },
    });
    // The two halves go on different Nodes (RichDragListener exposes them for exactly this).
    // Pointer drag belongs on `visual` so the ports and blocker radios stacked in `container`
    // keep consuming their own presses. The keyboard half must go on `container`, which is the
    // focusable Node — hotkeyManager only activates hotkeys for listeners on Nodes in the focus
    // trail, and `visual` is a descendant of the focused Node, not an ancestor.
    visual.addInputListener(moveListener.dragListener);
    visual.cursor = "pointer";
    container.addInputListener(moveListener.keyboardDragListener);
    container.disposeEmitter.addListener(() => {
      visual.removeInputListener(moveListener.dragListener);
      container.removeInputListener(moveListener.keyboardDragListener);
      moveListener.dispose();
    });
    this.deviceDragListeners.set(device, { listener: moveListener.dragListener, visual });

    // Keyboard: focusable, arrow-drag to move, Delete/Backspace to remove.
    container.tagName = "div";
    container.focusable = true;
    container.accessibleName = this.deviceAccessibleName(device);

    if (device.isDeletable) {
      container.addInputListener({
        keydown: (event) => {
          // Only when the device container itself is focused — not while a child control
          // (type radio, blocker radio, field spinner, ports) has focus.
          if (event.target !== container) {
            return;
          }
          const key = event.domEvent?.key;
          if (key === "Delete" || key === "Backspace") {
            this.model.graph.removeDevice(device);
          }
        },
      });
      ExperimentAreaNode.addDisposableChild(container, this.createDeleteButton(device, visual));
    }

    // Output ports: draggable wiring sources.
    for (let outputIndex = 0; outputIndex < device.outputCount(system()); outputIndex++) {
      ExperimentAreaNode.addDisposableChild(container, this.createOutputPort(device, outputIndex));
    }

    // Input port: a highlightable drop target.
    if (device.hasInput) {
      const offset = device.getInputPortOffset();
      const port = new PortNode(offset.x * MODEL_VIEW_SCALE, -offset.y * MODEL_VIEW_SCALE, false);
      this.inputPorts.set(device, port);
      ExperimentAreaNode.addDisposableChild(container, port);
    }

    // Type selector for analyzers and magnets (the valid types depend on the system).
    // Magnets are labeled by field direction (B_z), analyzers by measurement (SG_z).
    if (device instanceof Analyzer || device instanceof Magnet) {
      const a11y = StringManager.getInstance().getSimA11yStrings().builder;
      const markup = device instanceof Magnet ? magnetLabelMarkup : analyzerLabelMarkup;
      const typeAccessibleName =
        device instanceof Magnet ? a11y.magnetTypeRadioGroupStringProperty : a11y.analyzerTypeComboBoxStringProperty;
      const selector = this.createTypeSelector(device.typeProperty, typeSelectorAnchor, markup, typeAccessibleName);
      container.addChild(selector);
      container.disposeEmitter.addListener(() => selector.dispose());

      // Own n̂ direction control, visible only while this device's type is n̂.
      const directionButton = this.createDirectionButton(device, selector);
      container.addChild(directionButton);
      container.disposeEmitter.addListener(() => directionButton.dispose());
    }
  }

  /** Compact radio group that blocks one analyzer exit (or none). */
  private createBlockerSelector(analyzer: Analyzer, visual: Node): Node {
    const a11y = StringManager.getInstance().getSimA11yStrings();
    const controls = StringManager.getInstance().getControlStrings();
    const system = this.model.systemProperty.value;

    const items: { value: number; createNode: () => Node }[] = [
      {
        value: NO_BLOCKED_OUTPUT,
        createNode: () =>
          new Text(controls.blockNoneStringProperty, {
            font: FONTS.DEVICE_DETAIL,
            fill: SternGerlachColors.controlSurfaceTextColorProperty,
          }),
      },
      {
        value: 0,
        createNode: () =>
          new Text(controls.blockUpStringProperty, {
            font: FONTS.DEVICE_DETAIL,
            fill: SternGerlachColors.controlSurfaceTextColorProperty,
          }),
      },
      {
        value: 1,
        createNode: () =>
          new Text(controls.blockDownStringProperty, {
            font: FONTS.DEVICE_DETAIL,
            fill: SternGerlachColors.controlSurfaceTextColorProperty,
          }),
      },
    ];
    if (system.stateCount === 3) {
      items.push({
        value: 2,
        createNode: () =>
          new Text(controls.blockZeroStringProperty, {
            font: FONTS.DEVICE_DETAIL,
            fill: SternGerlachColors.controlSurfaceTextColorProperty,
          }),
      });
    }

    const group = new RectangularRadioButtonGroup(analyzer.blockedOutputProperty, items, {
      orientation: "horizontal",
      spacing: SPACING.COMPACT_DEVICE,
      radioButtonOptions: {
        baseColor: SternGerlachColors.controlSurfaceColorProperty,
        xMargin: MARGINS.COMPACT_X,
        yMargin: MARGINS.COMPACT_Y,
      },
      accessibleName: a11y.controls.blockerRadioGroupStringProperty,
    });
    group.centerX = 0;
    group.top = visual.bottom + 4;
    return group;
  }

  /** A flat radio group letting the user pick an analyzer/magnet type (builder mode). */
  private createTypeSelector(
    typeProperty: Property<AnalyzerType>,
    anchor: Node,
    labelMarkup: (type: AnalyzerType) => string,
    accessibleName: TReadOnlyProperty<string>,
  ): Node {
    const group = new RectangularRadioButtonGroup(
      typeProperty,
      this.model.systemProperty.value.analyzerTypes.map((type) => ({
        value: type,
        createNode: () =>
          new RichText(labelMarkup(type), {
            font: FONTS.SMALL,
            fill: SternGerlachColors.controlSurfaceTextColorProperty,
          }),
      })),
      {
        orientation: "horizontal",
        spacing: SPACING.DIRECTION_CHOICES,
        // Do not spread FLAT_RECTANGULAR_BUTTON_OPTIONS: that uses ButtonNode.FlatAppearanceStrategy,
        // which lacks SELECTED/DESELECTED. RectangularRadioButton already defaults to its own flat strategy.
        radioButtonOptions: {
          baseColor: SternGerlachColors.controlSurfaceColorProperty,
          xMargin: MARGINS.DIRECTION_X,
          yMargin: MARGINS.SMALL_Y,
        },
        accessibleName,
      },
    );
    group.centerX = 0;
    group.top = anchor.bottom + 4;
    return group;
  }

  /**
   * A small button, anchored just below the type selector, that opens a dialog for this
   * device's own n̂ direction (θ, φ). Only visible while the device's type is set to n̂ — each
   * analyzer/magnet owns its angles independently, so this dialog only ever touches one device.
   */
  private createDirectionButton(device: Analyzer | Magnet, anchor: Node): Node {
    const strings = StringManager.getInstance();
    const controls = strings.getControlStrings();
    const a11y = strings.getSimA11yStrings();

    const dialog = new AnglesDialog(device.thetaProperty, device.phiProperty);
    const isDirectionTypeProperty = new DerivedProperty([device.typeProperty], (type) => type === AnalyzerType.N);

    const label = new Text(controls.anglesStringProperty, {
      font: FONTS.DEVICE_DETAIL,
      fill: LIGHT_SURFACE_TEXT_FILL,
    });
    const button = new RectangularPushButton({
      ...FLAT_RECTANGULAR_BUTTON_OPTIONS,
      baseColor: SternGerlachColors.controlSurfaceColorProperty,
      content: label,
      listener: () => dialog.show(),
      visibleProperty: isDirectionTypeProperty,
      accessibleName: a11y.controls.anglesButtonStringProperty,
    });
    button.centerX = 0;
    button.top = anchor.bottom + 4;

    button.disposeEmitter.addListener(() => {
      label.dispose();
      dialog.dispose();
      isDirectionTypeProperty.dispose();
    });
    return button;
  }

  /** A small × button that deletes the device (builder mode). */
  private createDeleteButton(device: ExperimentDevice, visual: Node): Node {
    const strings = StringManager.getInstance();
    const label = new Text(strings.getControlStrings().deleteMarkStringProperty, {
      font: FONTS.SUBHEADING,
      fill: SternGerlachColors.analyzerLabelFillProperty,
    });
    const button = new Rectangle(0, 0, 18, 18, {
      cornerRadius: 4,
      fill: SternGerlachColors.destructiveButtonFillProperty,
      cursor: "pointer",
      children: [label],
      tagName: "button",
      accessibleName: strings.getSimA11yStrings().builder.deleteDeviceButtonStringProperty,
    });
    label.center = new Vector2(9, 9);
    button.right = visual.right + 6;
    button.bottom = visual.top - 2;
    const fireListener = new FireListener({
      fire: () => this.model.graph.removeDevice(device),
    });
    button.addInputListener(fireListener);
    button.disposeEmitter.addListener(() => {
      button.removeInputListener(fireListener);
      fireListener.dispose();
      label.dispose();
    });
    return button;
  }

  /**
   * An output port handle whose drag rubber-bands a wire to a legal input port. For keyboard
   * users, Enter/Space cycles the port's connection through every legal target, then unwired.
   */
  private createOutputPort(device: ExperimentDevice, outputIndex: number): PortNode {
    const a11y = StringManager.getInstance().getSimA11yStrings();
    const offset = device.getOutputPortOffset(outputIndex, this.model.systemProperty.value);
    const port = new PortNode(offset.x * MODEL_VIEW_SCALE, -offset.y * MODEL_VIEW_SCALE, true);
    port.tagName = "div";
    port.focusable = true;
    // Derived from a locale-lived string property, so it must be disposed with the port.
    const accessibleName = new PatternStringProperty(a11y.builder.outputPortPatternStringProperty, {
      index: outputIndex + 1,
    });
    port.accessibleName = accessibleName;

    // Keyboard wiring: each activation re-routes this output to the next legal target.
    port.addInputListener({
      keydown: (event) => {
        const key = event.domEvent?.key;
        if (key === "Enter" || key === " ") {
          this.cycleWireTarget(device, outputIndex);
        }
      },
    });

    let rubberBand: Path | null = null;
    const listener = new DragListener({
      start: () => {
        rubberBand = new Path(null, {
          stroke: SternGerlachColors.portHighlightProperty,
          lineWidth: 3,
          lineDash: [7, 5],
        });
        this.overlayLayer.addChild(rubberBand);
      },
      drag: (event) => {
        if (!rubberBand) {
          return;
        }
        const start = this.mvt.modelToViewPosition(
          device.getOutputPortPosition(outputIndex, this.model.systemProperty.value),
        );
        const here = this.globalToLocalPoint(event.pointer.point);
        rubberBand.shape = new Shape().moveTo(start.x, start.y).lineTo(here.x, here.y);
        this.highlightTarget(this.findTarget(here, device));
      },
      end: (event) => {
        // On interruption `event` is null; then just cancel (no connection).
        const target = event ? this.findTarget(this.globalToLocalPoint(event.pointer.point), device) : null;
        this.highlightTarget(null);
        if (rubberBand) {
          this.overlayLayer.removeChild(rubberBand);
          rubberBand.dispose();
          rubberBand = null;
        }
        // Mutate the graph last: adding a wire rebuilds the wire layer.
        if (target) {
          this.connect(device, outputIndex, target);
        }
      },
    });
    port.addInputListener(listener);
    // Node.dispose() emits disposeEmitter after it has unlinked accessibleName, so the
    // PatternStringProperty is safe to dispose here.
    port.disposeEmitter.addListener(() => {
      port.removeInputListener(listener);
      listener.dispose();
      accessibleName.dispose();
    });
    return port;
  }

  /**
   * Keyboard wiring: moves the wire on the given output port to the next legal target device
   * (in board order), and past the last target leaves the port unwired, so repeated Enter/Space
   * presses cycle through every possible connection.
   */
  private cycleWireTarget(source: ExperimentDevice, outputIndex: number): void {
    // One structural edit: the detach and the re-attach must not be seen as two separate changes.
    this.model.graph.batch(() => {
      const existing = this.model.graph.getWireFrom(source, outputIndex);
      const currentTarget = existing?.target ?? null;
      if (existing) {
        this.model.graph.removeWire(existing);
      }
      const candidates = this.model.graph.devices.filter(
        (device) =>
          device !== source && device.hasInput && this.model.graph.canAddWire(new Wire(source, outputIndex, device)),
      );
      // Cycle order: candidate 0 … n−1, then unwired, then back to candidate 0.
      const currentIndex = currentTarget === null ? -1 : candidates.indexOf(currentTarget);
      const next = currentIndex === -1 ? candidates[0] : candidates[currentIndex + 1];
      if (next) {
        this.model.graph.addWire(new Wire(source, outputIndex, next));
      }
    });
  }

  /** The device whose input port is closest to a point (within threshold), excluding the source. */
  private findTarget(point: Vector2, from: ExperimentDevice): ExperimentDevice | null {
    let best: ExperimentDevice | null = null;
    let bestDistance = CONNECT_THRESHOLD;
    for (const device of this.model.graph.devices) {
      if (device === from || !device.hasInput) {
        continue;
      }
      const portPos = this.mvt.modelToViewPosition(device.getInputPortPosition());
      const distance = portPos.distance(point);
      if (distance < bestDistance) {
        best = device;
        bestDistance = distance;
      }
    }
    return best;
  }

  private highlightTarget(target: ExperimentDevice | null): void {
    for (const [device, port] of this.inputPorts) {
      port.setHighlighted(device === target);
    }
  }

  /** Wires an output to a target input, re-routing (replacing) any wire already on that output. */
  private connect(source: ExperimentDevice, outputIndex: number, target: ExperimentDevice): void {
    const existing = this.model.graph.getWireFrom(source, outputIndex);
    const wire = new Wire(source, outputIndex, target);
    // Validate before touching the graph: re-dropping onto the current target or an illegal
    // target is a no-op and must not clear the counters as a configuration change would.
    if (existing?.target === target || !this.model.graph.canRewire(wire)) {
      return;
    }
    // One structural edit: a re-route must not surface as a disconnect followed by a connect.
    this.model.graph.batch(() => {
      if (existing) {
        this.model.graph.removeWire(existing);
      }
      this.model.graph.addWire(wire);
    });
  }

  /** Snaps a device to the coarse builder grid, then keeps it on the board. */
  private snapToGrid(device: ExperimentDevice): void {
    const p = device.positionProperty.value;
    device.positionProperty.value = new Vector2(roundSymmetric(p.x / GRID) * GRID, roundSymmetric(p.y / GRID) * GRID);
    this.clampToBoard(device);
  }

  /** Keeps a device's body inside the experiment board. */
  private clampToBoard(device: ExperimentDevice): void {
    const minViewX = (device.halfWidth + BOARD_MARGIN) * MODEL_VIEW_SCALE;
    const maxViewX = EXPERIMENT_AREA_WIDTH - (device.halfWidth + BOARD_MARGIN) * MODEL_VIEW_SCALE;
    const minViewY = (device.halfHeight + BOARD_MARGIN) * MODEL_VIEW_SCALE;
    const maxViewY = EXPERIMENT_AREA_HEIGHT - (device.halfHeight + BOARD_MARGIN) * MODEL_VIEW_SCALE;
    const view = this.mvt.modelToViewPosition(device.positionProperty.value);
    device.positionProperty.value = this.mvt.viewToModelPosition(
      new Vector2(Math.min(maxViewX, Math.max(minViewX, view.x)), Math.min(maxViewY, Math.max(minViewY, view.y))),
    );
  }

  /** Accessible name for a builder-mode device container (live StringProperty for locale switches). */
  private deviceAccessibleName(device: ExperimentDevice): TReadOnlyProperty<string> {
    const a11y = StringManager.getInstance().getSimA11yStrings().builder;
    if (device instanceof ParticleSource) {
      return a11y.sourceDeviceStringProperty;
    }
    if (device instanceof Analyzer) {
      return a11y.analyzerDeviceStringProperty;
    }
    if (device instanceof Magnet) {
      return a11y.magnetDeviceStringProperty;
    }
    return a11y.counterDeviceStringProperty;
  }
}
