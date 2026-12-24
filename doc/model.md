# Stern Gerlach — Model

The physics and pedagogy of the simulation, for educators. Code structure is in
[implementation-notes.md](./implementation-notes.md).

## Overview

The simulation models **sequential Stern–Gerlach experiments** on individual quantum particles.
A source emits atoms one at a time (or as a continuous beam) into an apparatus built from
analyzers, magnets and counters, either chosen from a list of preset experiments or assembled by
hand in Custom mode. Every atom carries a complex state vector, analyzers collapse it according
to the Born rule, and magnets apply unitary time evolution. Counts accumulate on the counters, so
students watch probabilistic single events converge to the quantum-mechanical prediction.

The model is a port of David McIntyre's **SPINS** program (Oregon State University), which
descends from D. V. Schroeder and T. A. Moore's Macintosh program. The key ideas:

- A measurement along one axis **destroys** prior information about incompatible observables
  (measuring Sx erases a previous Sz result).
- Repeating the same measurement gives the same answer (the state has collapsed).
- If an analyzer's outputs are **recombined without leaving a record**, no measurement has
  happened and the original superposition is restored (the spin interferometer). Turning on
  *Watch* (which-path lights) restores the measurement and destroys the interference.
- A magnetic field **precesses** the spin coherently; precession is unitary evolution, not
  measurement.

## Quantities and units

The model is abstract quantum mechanics; there are no SI quantities. Spin operators are expressed
in units of ħ, and spin-½ analyzers report ±1 rather than ±ħ/2, as in SPINS.

| Quantity | Symbol | Values / default |
|---|---|---|
| Quantum state | \|ψ⟩ | unit vector in ℂ² (spin-½) or ℂ³ (spin-1) |
| Measured spin component | Sn | eigenvalues +1, −1 (spin-½); +1, 0, −1 (spin-1) |
| Analyzer or magnet direction | n̂(θ, φ) | θ ∈ [0, π] (default π/2), φ ∈ [0, 2π] (default π/4); **each n̂ device owns its own pair** |
| Magnet field dial | n | integer 0–99 (default 0); propagator phase φ = 2π·n/72 |
| Continuous beam rate | — | 0–60 atoms/s ("None" … "Lots", default 20) |
| Batch run | — | Do 10, Do 100, Do 1000 |

## Governing equations

**Measurement (analyzers).** An analyzer measuring observable A with eigenvectors |aₖ⟩ routes the
atom out of port k with Born probability P(k) = |⟨aₖ|ψ⟩|², and the state collapses to |aₖ⟩.
Analyzers measure Sx, Sy, Sz or Sn(θ, φ).

**Precession (magnets).** A magnet applies the propagator

U = exp(−iHφ) = 1 − i·sin(φ)·H + (cos φ − 1)·H²

which is the closed form of the exponential for any observable H whose eigenvalues lie in
{−1, 0, +1}, true of every operator in the simulation. For an n̂-type magnet, H is Sn at that
magnet's own (θ, φ).

**Precession rate (SPINS convention, kept deliberately).** Spin-½ operators are the Pauli
matrices σ = 2S/ħ, so for spin-½ U = exp(−iφσ) turns the Bloch vector through **2φ**, while for
spin-1 (H = S/ħ) the spin turns through **φ**. On the 0–99 dial:

| Field n | φ | Spin-½ rotation | Spin-1 rotation |
|---|---|---|---|
| 9 | π/4 | π/2 (quarter turn) | π/4 |
| 18 | π/2 | π (\|+z⟩ → \|−z⟩) | π/2 (quarter turn) |
| 36 | π | 2π: U = −I, a global phase | π (half turn) |
| 72 | 2π | 4π: U = I | 2π: U = I |

Field 72 is therefore the identity for both systems. Spin-½ shows the 4π periodicity: at 36 the
state has turned a full circle but picked up a sign, which no counter in a single beam can detect.

**Coherent recombination.** When *all* outputs of an analyzer are wired into the same downstream
device and Watch is off, no record of the intermediate result exists, so the state passes through
**unchanged**. When two of a spin-1 analyzer's three outputs are recombined and the third is
separate, the separate branch k is taken with probability |⟨aₖ|ψ⟩|², and the merged branch
carries the renormalized projection of |ψ⟩ onto the plane perpendicular to |aₖ⟩ with probability
1 − |⟨aₖ|ψ⟩|². With Watch on, every branch is measured and the interference disappears.

On a merged branch the drawn atom must still leave by *some* port, so the animation picks one
with the Born weights. The choice is cosmetic; the carried state stays in superposition.

**Exit blockers.** Each analyzer has one blocker setting: Open, Block +, Block −, or (spin-1)
Block 0, so at most one exit per analyzer is blocked. Blocking an exit discards the atoms that would leave there, so a blocked path
*is* a measurement. The "Lost to filters/dead ends" readout reports the discarded probability,
including outputs left unwired. Counter bars and the green expected-value lines are both
normalized to **detected** atoms, so they agree even when probability is lost.

**Expected values and Do N.** The expected-value lines come from an exact path sum over the
apparatus. The Do 10 / 100 / 1000 buttons draw that many atoms at once from the same exact
distribution, without animation; lost probability adds no counts.

## Initial states

- **|+z⟩** (default), **|−z⟩**, **|+x⟩**, **|−x⟩**: eigenstates of Sz or Sx for the active system
  (for spin-1, the +1 and −1 eigenstates).
- **Random**: each atom is emitted in a randomly chosen eigenstate of a fixed basis (Sz for
  spin-½, Sy for spin-1) with equal probability. This is a *statistical mixture*, not a
  superposition: it gives equal counts through every analyzer direction.
- **Unknown #1–#4**: hard-coded mystery states for the classic lab exercise of determining an
  unknown state experimentally. They are never displayed.
- **Custom…** (user state): amplitudes typed in a chosen basis (Z, X or Y); the model normalizes
  them and rotates them into the Z basis. For spin-1, components are entered in eigenvalue order
  (+1, 0, −1).

The prepared-state panel shows the probabilities for a definite state (and, for spin-½, its Bloch
vector); Random shows equal probabilities and Unknown shows nothing.

## Preset experiments

The Experiment menu offers 17 presets, each with a "Try this" hint, plus Custom (free-form
builder). Changing preset, system, initial state, Watch, wiring, or any analyzer or magnet setting
clears the counters, so counts from different configurations never mix. The Unknown-State Lab
prepares Unknown #1 while it is selected; leaving it restores the earlier initial state. Moving a device or
changing the beam rate does not.

| Group | Presets |
|---|---|
| Single measurements | Single Analyzer (Z), (X), (Y); Arbitrary Direction (n̂) |
| Sequential measurements | Z then X; Z then Y; X then Z; Repeated Z |
| Filters and interference | Spin Filter (DOWN blocked); Three Polarizers; Interferometer; Blocked-Arm Interferometer; Recombination |
| Precession | Magnet Precession (field 0); Magnet Full Turn (field 72) |
| Labs | Unknown-State Lab (Unknown #1, Z then X); Spin-1 Intro |

## The two systems

- **Spin ½**: 2-dimensional; analyzers split into 2 beams; observables Sx, Sy, Sz, Sn(θ, φ).
- **Spin 1**: 3-dimensional; analyzers split into 3 beams (+1 top, 0 middle, −1 bottom).
  Offered only when Preferences → Simulation enables Spin 1 (or `?spinOne=true`); otherwise the
  system choice is hidden and the sim stays on spin-½.

## Simplifications and assumptions

- **Geometry is schematic.** Atoms travel along drawn wires at a fixed animation speed; distances,
  beam deflections and field gradients are not modelled. Only the quantum state matters.
- **Each n̂ device owns its own direction**, a deliberate departure from SPINS, where one global
  (θ, φ) pair was shared by every n̂-type analyzer and magnet. Apparatus with several
  differently-oriented n̂ devices therefore behave correctly.
- **Recombination requires a common upstream device.** All wires into a device must come from the
  same device; this is what makes the coherent-recombination rule well-defined. The builder
  refuses other merges, and also refuses loops.
- **Magnets are lossless and instantaneous**: pure unitaries, with no traversal-time physics
  beyond the dialled precession angle.
- Only spin-½ and spin-1 are modelled; the SU(3) systems of SPINS were dropped.

## References

- D. H. McIntyre, *Quantum Mechanics: A Paradigms Approach* (Pearson, 2012), Chapter 1: the
  SPINS-based introduction this simulation is designed to accompany.
- D. V. Schroeder and T. A. Moore, "A computer-simulated Stern-Gerlach laboratory",
  *Am. J. Phys.* **61**, 798 (1993).
- SPINS Java program and documentation, pinned in the OpenLyceum `Baseline` repo
  (`../Baseline/SG/spins/`).
- PhET *Quantum Measurement* (Spin screen), for comparative UI and pedagogy patterns.
