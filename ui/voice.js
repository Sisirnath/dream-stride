// Records the microphone and returns a 16 kHz mono WAV, the format whisper.cpp reads.

export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.start();
  return async () => {
    await new Promise((ok) => { recorder.onstop = ok; recorder.stop(); });
    stream.getTracks().forEach((t) => t.stop());
    const context = new AudioContext();
    try {
      const audio = await context.decodeAudioData(await new Blob(parts).arrayBuffer());
      const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * 16000), 16000);
      const source = offline.createBufferSource();
      source.buffer = audio;
      source.connect(offline.destination);
      source.start();
      return toWav((await offline.startRendering()).getChannelData(0));
    } finally { context.close(); }
  };
}

export function toWav(samples, rate = 16000) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Uint8Array(view.buffer);
}
