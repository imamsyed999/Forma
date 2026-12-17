class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.chunk = new Int16Array(1200)
    this.n = 0
  }
  process(inputs) {
    const data = inputs[0]?.[0]
    if (data)
      for (const x of data) {
        this.chunk[this.n++] = Math.min(32767, Math.max(-32768, x * 32768))
        if (this.n === this.chunk.length) {
          this.port.postMessage(this.chunk, [this.chunk.buffer])
          this.chunk = new Int16Array(1200)
          this.n = 0
        }
      }
    return true
  }
}
registerProcessor('capture', Capture)
