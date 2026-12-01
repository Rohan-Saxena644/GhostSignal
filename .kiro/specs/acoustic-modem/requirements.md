# Acoustic modem requirements

1. WHEN a user plays valid UTF-8 text, THE SYSTEM SHALL encode it with the selected audible ggwave profile and play the actual samples.
2. WHEN a user explicitly starts listening, THE SYSTEM SHALL request microphone access and display live audio and only frames decoded by ggwave.
3. WHEN capture stops or fails, THE SYSTEM SHALL release all media tracks, including tracks provided after a cancelled permission request.
4. WHEN software loopback is requested, THE SYSTEM SHALL feed generated PCM into a separate decoder and report success only for one exact match.
5. WHEN a frame is invalid UTF-8, empty, contains NUL or exceeds the app bound, THE SYSTEM SHALL ignore it.
