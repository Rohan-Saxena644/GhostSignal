# Acoustic modem design

Use an Emscripten factory behind a typed adapter. Copy temporary WASM return views. Generate mono 48 kHz float PCM for output and configure decoder input to the AudioContext rate. The AudioWorklet forwards 1,024 samples at a time with a muted output path. Draw time-domain samples from an AnalyserNode. Keep one active console operation. Limit app text to 96 UTF-8 bytes.

Coverage includes real ggwave PCM loopback and a physical device checklist. The software test does not validate browser resampling, room noise or consumer hardware.
