class GhostSignalCapture extends AudioWorkletProcessor {
  #samples = new Float32Array(1024);
  #offset = 0;

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (let start = 0; start < channel.length;) {
      const count = Math.min(channel.length - start, this.#samples.length - this.#offset);
      this.#samples.set(channel.subarray(start, start + count), this.#offset);
      this.#offset += count;
      start += count;
      if (this.#offset === this.#samples.length) {
        this.port.postMessage(this.#samples, [this.#samples.buffer]);
        this.#samples = new Float32Array(1024);
        this.#offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("ghostsignal-capture", GhostSignalCapture);
