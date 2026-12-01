# Architecture and verification

Keep Web Audio in `src/lib/audio`, the WASM binding in `src/lib/modem`, and the product interface in `src`. GSTP will layer above the modem. Derive payload capacity from measured and documented limits, bound memory and retries, and require a matching ACK before marking delivery. Use generated tests for framing, order, duplicates, corruption and state transitions once that protocol is authorized. Separate real modem samples, browser behavior and physical test results. Record browser, device and failures only when measured.
