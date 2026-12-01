# GSTP tasks

Prepared in Codex for actual Kiro review.

- [x] Add GSTP wire framing, semantic bounds, reassembly and digest checks.
- [x] Add browser transport control, turnaround, ACK matching, bounded retries, and cancellation.
- [x] Add generated protocol properties and a dependency-free Node suite.
- [ ] In Kiro, exercise fast-check, tighten the properties around ACK loss and cancellation, and review the implementation against the requirements.
- [ ] In Kiro, verify the scoped hook and run the ggwave suite. Use two devices to measure whether the turnaround and ACK timeout fit audible Fast and Normal.
