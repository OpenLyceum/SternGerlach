# Stern Gerlach — Implementation Notes

Notes for maintainers. The physics is documented for educators in [model.md](./model.md).

## Architecture

A single-screen port of David McIntyre's SPINS Java program (`../Baseline/SG/spins/source/`).
Three layers:

```
src/common/quantum/            pure math: no axon/scenery imports, unit-tested in tests/quantum/
  ├─ Complex / ComplexVector / ComplexMatrix   immutable complex arithmetic (ports of the Java classes)
  ├─ OperatorTable             operators, eigenvectors, unknown states, Random bases; Sn(θ, φ) lookups are PURE
  ├─ SpinSystem                spin-½ / spin-1 (state count, operator indices)
  └─ StateDisplay              ket / Bloch / probability formatting

src/stern-gerlach-screen/model/
  ├─ SternGerlachModel         coordinator: preset, system, initial state, Watch, snapshots, Do N
  ├─ ExperimentGraph           devices + wires with enforced invariants; batch() coalesces change events
  ├─ ExperimentEngine          Monte-Carlo transit (port of NextComp) and the exact analytic path sum
  ├─ ExperimentDefinition      the 17 preset recipes plus the CUSTOM sentinel
  ├─ ParticleSystem            spawns and flies animated particles along WireGeometry béziers
  └─ devices/                  ParticleSource, Analyzer, Magnet, Counter: state only, no physics

src/stern-gerlach-screen/view/
  ├─ ExperimentAreaNode        the board: layers (wires < devices < particles < overlay) and
  │                            builder-mode editing (drag, wire, delete; pointer and keyboard)
  ├─ BeamCanvasNode            continuous-beam particles drawn on one CanvasNode
  ├─ ParticleLayerNode         single-mode particles as scenery circles
  ├─ ExperimentControlPanel / StatePreparationAreaNode / DeviceToolboxNode
  ├─ nodes/                    one node per device type, plus Bloch and direction spheres
  └─ dialogs/                  AnglesDialog (per-device θ, φ), UserStateDialog, HowToUseDialog
```

Model → view flows through axon Properties; the view never computes physics and the model never
touches scenery. `SternGerlachPreferencesModel.spinOneEnabledProperty` (seeded from `?spinOne=true`)
is built in `src/main.ts` and passed to the model and the preferences node. The model owns a
`TimeModel` started playing (`initiallyPlaying: true`); particles only advance while it plays.

## Key design decisions

- **Per-device n̂ angles.** SPINS shared one global (θ, φ) across all n̂ devices; here each
  analyzer and magnet owns `thetaProperty`/`phiProperty`. `OperatorTable`'s direction operators
  (indices 6–7) are pure lookups: callers pass (θ, φ) explicitly and the table holds no mutable
  direction state; results are memoized per operator on the last (θ, φ) only. Never reintroduce
  a shared "current angles" setter: the recursive `computeCounterProbabilities` walk visits
  devices with different angles mid-recursion.
- **Eigenvector index order is +1, −1, 0** for every operator (matching analyzer ports UP = 0,
  DOWN = 1, NONE = 2), as in SPINS. `UserStateModel` remaps from the user's eigenvalue order
  (+1, 0, −1) with `NORMAL_TO_TABLE`.
- **Two propagation paths, one physics.** `ExperimentEngine.transitDevice` (per particle) and
  `computeCounterProbabilities` (exact path sum, forward depth-first instead of Java's backward
  walk) must agree. The path sum is watch-aware, which keeps Do N valid under Watch. Coherent
  pass-through applies only when Watch is off and every output of an analyzer reaches the same
  next device (a blocked exit counts as a dead end via `nextOf`).
- **Graph invariants are enforced, not assumed.** `ExperimentGraph` throws on a second wire from
  one output, a merge from different upstream devices, a cycle, or a second source. Java hung or
  mis-computed on such graphs.
- **Configuration changes clear statistics.** `handleConfigurationChange` clears in-flight
  particles, zeroes counters and recomputes probabilities on preset, system, initial-state, Watch,
  user-state (only while Custom… is selected), wiring, and analyzer/magnet setting changes.
  Device moves only retarget flying particles; source mode and rate do not invalidate counts.
  During `rebuildGraph` the handler is suppressed so a preset switch clears once.
- **Custom build survives preset browsing.** Leaving Custom captures a `GraphSnapshot`;
  returning restores it. A system switch rebuilds presets but only re-themes the custom graph in
  place. Reset All discards the snapshot.
- **A preset's own initial state is temporary.** The Unknown-State Lab prepares Unknown #1; leaving
  it restores the state it replaced, unless the user picked another one there.
- **The board and the control panel never overlap.** The panel has a fixed width
  (`CONTROL_PANEL_WIDTH`), counter readouts a maximum one, and the board is placed by its origin,
  not its bounds, which also cover controls hanging over its edges.
- **Injected RNG.** Every random draw goes through an injected `Rng`: `dotRandom` in production,
  seeded mulberry32 (`tests/model/testUtilities.ts`) in tests.
- **Continuous beam draws on one canvas.** `BeamCanvasNode` paints up to `MAX_LIVE_PARTICLES`
  (500) dots per frame rather than one scenery node each; single mode keeps crisper circles.

## Rebuilt view nodes and disposal

Device and wire nodes are rebuilt whenever the graph changes, so each one registers its unlinks
on `disposeEmitter` and disposes its owned visuals through `src/common/disposeOwnedChildren.ts`,
which skips `RichText`'s pooled internal nodes. `ExperimentAreaNode` also disposes the
per-device controls it creates (angles button and `AnglesDialog`, delete button, counter
`barFillProperty`). Multi-step graph edits must go through `ExperimentGraph.batch()` so each
board layer rebuilds once per edit; adding a wire never rebuilds the device layer, because an
in-progress wiring drag owns a port node. Screen-lifetime panels never dispose.

## Accessibility

- `SternGerlachScreenSummaryContent` exposes live `currentDetailsContent` derived from the model;
  the ScreenView sets an explicit `pdomOrder`.
- Builder mode is fully keyboard-operable: arrow keys or WASD move the focused device,
  Delete/Backspace removes it, Enter/Space on an output port cycles its connection through the
  valid targets, and arrow keys on an analyzer's blocker choose Open or Block. These rows are
  in `SternGerlachKeyboardHelpContent` beside the standard combo-box, slider and spinner sections.
- A device's keyboard drag listener is attached only while the device container itself has focus.
  Left on, it would swallow the arrow keys of the radio buttons, spinner and slider inside.
- `DeviceDescriber` supplies the words: numbered device names, each output port's current
  connection, and each counter's source, count and percentage (also listed in the screen summary).
  Wiring and deletion are announced, and focus moves to a neighbouring device after a deletion.
- Do N announces the batch result; a11y strings live under `a11y.sim` in each locale file
  (`StringManager.getSimA11yStrings()`).

## Testing

- `tests/quantum/`: complex algebra, operator and eigenvector invariants, and purity of the
  Sn(θ, φ) lookups.
- `tests/model/ExperimentEngine.test.ts`: engine invariants, preset pedagogy, and Monte-Carlo vs
  analytic agreement at 10 000–20 000 seeded shots, including chains of n̂ devices with different
  angles. Other `tests/model/` suites cover the graph invariants and `batch()` coalescing, the
  coordinator (configuration, reset, snapshots), `UserStateModel`, `Magnet`, `Counter` and
  `WireGeometry`.
- `tests/view/ExperimentAreaNode.test.ts`: one rebuild per preset switch, wires not rebuilding
  devices, no listener growth across rebuilds, and an n̂ analyzer's Angles control present in
  presets. `keyboardEditing.test.ts` sends real key events through a `Display` in Custom mode;
  `presetLayout.test.ts` checks counter readouts and toolbox placement for overlaps;
  `tests/model/guidance.test.ts` checks the "Try this" predictions against the path sum.
  `tests/view/UserStateDialog.test.ts` builds the dialog with assertions enabled
  (the shared setup leaves them off). View tests that build a `Dialog` call `installSimStub()`
  from `tests/view/simStub.ts` first.
- `tests/memory-leak.test.ts` covers `TimeModel`, `AnglesDialog`, `BlochSphereNode`,
  `DirectionSphereNode`, `AnalyzerNode`, `CounterNode`, `MagnetNode`, `SourceNode` and `WireNode`.
- `npm run test:soak:long` runs both soaks for 60 rounds (`SOAK_ROUNDS=60`); hand-run only.
