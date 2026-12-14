# Electrical reference workflow: passive desktop divider

This workflow takes a bounded DC design requirement through functional blocks, two resistor values, a shared pin/net model, native KiCad schematic and PCB, an illustrative assembly view, and matching parts/commissioning documents. It does not design arbitrary circuits or qualify a product for fabrication.

## Inputs and outputs

`electricalDemo()` produces the 5 V, 10 kΩ / 10 kΩ, ±1%, unloaded reference. Pass an object to configure `inputV` (0–5), `r1Ohm` and `r2Ohm` (1,000–1,000,000 each), `resistorTolerancePct` (0.1–5), and `loadOhm` (1,000–100,000,000 or blank/open). Fields omitted retain their defaults. Resistances describe real-world nominal procurement targets, not selected stock. Source voltage is the DC voltage at the board; external load is fixed to GND and is not a board item.

The block graph identifies all three terminal nets and references. Two 0805 footprints and three plated wire pads remain in a 38 × 12 mm template. Changing resistance updates the schematic, PCB value, parts list, illustrations and analyses but does not move a footprint or copper track. The native project includes embedded generic symbol and footprint definitions in local libraries. Open the project from its extracted folder. The netlist and design source are machine-readable. Topology and layout remain explicitly limited to this teaching template.

`evaluateDivider(input)` returns an ideal DC report including gain, output, source current, maximum individual resistor power, unloaded output and output resistance. For loaded gain, the parallel combination of the lower resistor and load replaces the lower resistor in the divider equation. Min/max voltage assumes independent resistor tolerance and fixed input and external load. Resistor dissipation extrema are evaluated at the worst admissible source resistance and the stationary point if it falls inside the component tolerance band; a resistor power peak need not occur at a tolerance corner. The operating-domain pane also gives a conservative resistor-power ceiling for a positive source of up to 5 V within the 1 kΩ–1 MΩ nominal-resistance domain.

`recommendDivider({inputV,targetOutV,maxErrorV,resistorTolerancePct,loadOhm,maxSourceMa})` screens the preferred E24 nominal grid within the supported resistance domain and sorts passing-current options by worst output error over tolerance, nominal error, then source burden. It returns the top three options, explicitly distinguishing an unattainable current/materialized tolerance target from a passing design. These are nominal candidate values, not stock/price confirmation.

## Validation and limitations

Run `node --test tests/discipline-electrical.test.mjs`. When KiCad 10+ CLI is available, the tests open both default and a loaded 3.3 V / 22 kΩ / 10 kΩ variant, run ERC and DRC with schematic parity, export a native netlist and check each node against the canonical netlist. The test demonstrates that parity detects an intentionally stale PCB after a schematic-only resistance change. It also runs the KiCad Gerber and Excellon exporters against the alternate; the browser packet contains instructions, never pre-rendered production plots. Node-only tests independently solve the loaded network and check resistance-tolerance extremes, pack synchronization and rejected inputs. The optional nominal operating-point SPICE deck is an interchange file; the app uses the analytical model and does not report a simulator run.

Static checks do not use a supplier's actual landing pattern or design rules. Part availability, source transients, ADC acquisition effects, ground noise, thermal drift, load uncertainty, power-rail operation, and hardware qualification are outside this workflow. Use only a current-limited low-voltage teaching setup. The provided draft commissioning procedure and pre-fabrication review remain **not performed**.

Before any fabrication: confirm actual resistor footprints and rated parts; review the real load and supply envelope; rerun ERC/DRC and schematic parity; confirm manufacturing rules independently; inspect generated Gerber and plated drill data together with an actual board vendor; verify a first article. The packet does not authorize a purchase, fabrication or physical test.

## Passive RC low-pass teaching workflow

`rcFilterDraft(options)` composes the same controlled PCB generation path for a different topology: a series resistor, shunt capacitor, and an optional external resistive measurement load. It emits a canonical functional block/port table, parts and netlists, schematic graphic, native KiCad project, frequency-response and step-response plots plus CSVs, nominal SPICE interchange, and draft verification/plot instructions.

The default case is a 10 kΩ / 100 nF unloaded low-pass with a nominal 159.2 Hz corner. The source is restricted to 0–5 V and the design accepts only the published bounded fields; there is no arbitrary router, simulation solver, hardware control or custom symbol inference. The fixed 38 × 12 mm board uses one 0805 resistor and capacitor plus three wire pads. The manufacturer part and footprint suitability remain to be confirmed.

The time constant is `(R || RL) C`, where the external load is open if omitted. DC magnitude is `RL / (R + RL)`. The corner is −3 dB relative to that loaded DC magnitude, not relative to unity. The plots show nominal and independent effective component tolerance bounds; they do not include supply tolerances, temperature or voltage-dependent behavior unless those effects have already been bounded into the effective capacitor tolerance. The nominal SPICE deck is supplied for interchange, not labeled as a simulator run.

Method references: [Analog Devices’ passive RC lab](https://wiki.analog.com/university/courses/electronics/lp_hp_filters) treats the unloaded single-pole case; [Murata’s DC-bias FAQ](https://www.murata.com/support/faqs/capacitor/ceramiccapacitor/char/0005) explains why nominal capacitor tolerance by itself may not bound bias-reduced capacitance.

Run `node --test tests/discipline-rc-filter.test.mjs`. The tests independently solve the loaded complex nodal equation, integrate the step response, check tolerance bounds over a resistance/capacitance grid, and compare the canonical netlist with KiCad's exported native nodes. KiCad 10 passes ERC, DRC, and schematic parity on both the default and a loaded 3.3 V / 22 kΩ / 470 nF alternate. No physical approval is implied.
