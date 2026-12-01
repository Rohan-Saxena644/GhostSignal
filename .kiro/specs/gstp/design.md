# GSTP design

See [protocol specification](../../../docs/PROTOCOL.md). DATA carries indexed fragments. END explicitly grants an ACK opportunity. The receiver validates the envelope before it sends an ACK. The session controller drives bounded whole-message retries over a half-duplex link.
