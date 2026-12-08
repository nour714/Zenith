/**
 * AudioWorkletProcessor that collects mono Float32 mic frames and posts
 * buffered chunks to the main thread for 16kHz PCM encoding.
 */
class MasarPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._bufferSize = 2048;
    this._buffer = new Float32Array(this._bufferSize);
    this._offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }

    const channel = input[0];
    if (!channel) {
      return true;
    }

    for (let i = 0; i < channel.length; i += 1) {
      this._buffer[this._offset] = channel[i];
      this._offset += 1;

      if (this._offset >= this._bufferSize) {
        this.port.postMessage(this._buffer.slice(0));
        this._offset = 0;
      }
    }

    return true;
  }
}

registerProcessor('masar-pcm-processor', MasarPcmProcessor);
