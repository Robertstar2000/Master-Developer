# Bounded process and thermal screening

These browser-local adapters create traceable calculation packets, not detailed engineering, fabrication, certification or physical validation. Both are deterministic and take optional records. They return summary text, check messages, and named SVG/CSV/JSON/Markdown files. User-edited real inputs are not automatically verified evidence. Values marked "within" only passed the named model and bounds.

## Nonreactive, water-only steady-state mixer

- Nominal inputs: feed A/B mass flow (kg/h) and inlet temperatures (°C).
- Optional uncertainties: independent relative flow bounds (% of reading) and absolute temperature bounds (°C); do not describe statistical confidence. Enter 0 for each to evaluate nominal only.
- Specify an outlet temperature planning range. Margin is distance to nearest boundary and is negative if any condition is out of band. Measured uncertainty must be established separately.
- The optional comparison accepts only the four nominal feed inputs as overrides. It uses the same uncertainties, target and governing equations. The packet keeps absolute results and the change between cases.
- One process-flow diagram and synchronized streams/equipment registers accompany the calculation. MX-01 is a concept tag only. No pipe/pump/valve selection, pressure drop, installed volume, residence time, reaction, safety review or detailed P&ID is implied.
- The method calculates corner extrema, not sensitivity-extrapolated extrema. For the ideal blend, derivative sign in one input is fixed when other inputs are fixed. For example, the sign of ∂T_out/∂m_A depends only on the temperature difference if both flows remain positive. Sectional monotonicity ensures extrema occur at corners. Local nominal derivatives are a separate input-prioritization tool.

## Passive desktop enclosure thermal screen

- Nominal inputs: fixed ambient (°C), constant heat power (W), effective exposed area (m²), wall thickness (mm) and conductivity (W/(m·K)), inside/outside film coefficients (W/(m²·K)), and bulk-air planning limit (°C).
- Transient inputs: effective thermal mass (kg), effective specific heat (J/(kg·K)), duration (minutes), and starting temperature (°C). If starting temperature is omitted, it tracks ambient. A supplied starting temperature remains fixed under the sensitivity bounds.
- Input bounds vary ambient, power, and the two film coefficients independently. With a fixed starting temperature, separate mathematical bounds on ambient relaxation and positive heat rise are summed conservatively. Geometry, wall conductivity, effective mass and specific heat are not varied. Finite-run peak and steady-state bounds/margins are reported separately.
- The reported time to reach the limit uses exact nominal exponential response, distinguishes a crossing after the specified run, and represents an asymptote or no crossing as no finite time. It does not predict the first physical component failure.
- Validity flags discourage fixed-film reliance for air rise >40 K or estimates above 85 °C. These are app screening limits, not standards or safe thresholds. Bulk-air output does not stand in for measured component temperatures, reliability or safety. An effective one-node RC cannot resolve hotspots, forced-flow specifics, multiple coupled masses or nonlinear radiation.
- The review worksheet specifies independent data to measure before using this model to make real decisions. Do not confuse a digital regression, closure check, or nominal planning margin with physical validation.
