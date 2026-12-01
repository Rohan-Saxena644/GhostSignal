# GSTP requirements

1. WHEN a valid payload fits the app bound, THE SYSTEM SHALL encode each frame within the modem input budget.
2. WHEN valid fragments arrive out of order or repeat, THE SYSTEM SHALL reconstruct the original bytes once.
3. WHEN END arrives without every fragment or integrity verification fails, THE SYSTEM SHALL withhold ACK.
4. WHEN a verified transfer's END repeats within the cache lifetime, THE SYSTEM SHALL acknowledge it without redisplaying the message.
5. WHEN a matching ACK is absent, THE SYSTEM SHALL retry at most twice and report unconfirmed delivery.
6. WHEN a transfer is cancelled, THE SYSTEM SHALL stop playback or listening, release audio resources and remove ACK waiters.
