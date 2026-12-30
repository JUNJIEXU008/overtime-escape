import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('public/assets/audio');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SR = 44100;

function encodeWav(samples) {
  const numSamples = samples.length;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  let peak = 0;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.92 ? 0.92 / peak : 1.0;
  for (let i = 0; i < numSamples; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * gain));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

function makeNoise(n, seed = 1337) {
  const out = new Float32Array(n);
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    out[i] = (s / 4294967296) * 2 - 1;
  }
  return out;
}

function biquadFilter(input, type, freq, q) {
  const out = new Float32Array(input.length);
  const w0 = (2 * Math.PI * freq) / SR;
  const alpha = Math.sin(w0) / (2 * q);
  const cosw0 = Math.cos(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') {
    b0 = (1 - cosw0) / 2; b1 = 1 - cosw0; b2 = (1 - cosw0) / 2;
    a0 = 1 + alpha; a1 = -2 * cosw0; a2 = 1 - alpha;
  } else if (type === 'bandpass') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cosw0; a2 = 1 - alpha;
  } else {
    b0 = (1 + cosw0) / 2; b1 = -(1 + cosw0); b2 = (1 + cosw0) / 2;
    a0 = 1 + alpha; a1 = -2 * cosw0; a2 = 1 - alpha;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y0;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
  }
  return out;
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function synthBgmLoop() {
  // Catchy, bouncy upbeat office groove @ 126 BPM, 8 bars (15.238s) seamless loop
  // Warm marimba/kalimba pluck melody + bouncy slap bass + crisp hi-hat/kick/rim percussion
  const bpm = 126;
  const stepSec = 60 / bpm / 4; // 16th note
  const totalSteps = 128; // 8 bars * 16 steps
  const totalSamples = Math.round(totalSteps * stepSec * SR);
  const out = new Float32Array(totalSamples);

  const noise = makeNoise(totalSamples, 9091);
  const hihatN = biquadFilter(noise, 'highpass', 7200, 0.9);
  const snareN = biquadFilter(noise, 'bandpass', 2200, 1.1);

  // C major / A minor playful pentatonic office motif (MIDI notes, 0 = rest)
  const melodyBarA = [72, 0, 76, 79, 0, 76, 81, 0, 79, 0, 76, 74, 72, 0, 74, 0];
  const melodyBarB = [76, 0, 79, 84, 0, 81, 79, 0, 76, 74, 72, 0, 74, 76, 79, 0];
  const melodyBarC = [81, 0, 79, 76, 0, 74, 72, 0, 74, 0, 76, 79, 81, 0, 84, 0];
  const melodyBarD = [79, 0, 76, 74, 72, 0, 74, 76, 79, 0, 74, 0, 72, 0, 0, 0];
  const melody = [
    ...melodyBarA, ...melodyBarB, ...melodyBarA, ...melodyBarD,
    ...melodyBarC, ...melodyBarB, ...melodyBarA, ...melodyBarD,
  ];

  // Bouncy bassline per bar (C - Am - F - G progression x2)
  const bassRoots = [48, 45, 41, 43, 48, 45, 41, 43];
  const chordRoots = [
    [60, 64, 67], // C
    [57, 60, 64], // Am
    [53, 57, 60], // F
    [55, 59, 62], // G
    [60, 64, 67],
    [57, 60, 64],
    [53, 57, 60],
    [55, 59, 62],
  ];

  for (let step = 0; step < totalSteps; step++) {
    const startIdx = Math.floor(step * stepSec * SR);
    const bar = Math.floor(step / 16);
    const inBar = step % 16;

    // 1. Warm marimba pluck melody
    const note = melody[step];
    if (note > 0) {
      const f = midiToHz(note);
      const dur = Math.floor(0.24 * SR);
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 11.5);
        const s =
          Math.sin(2 * Math.PI * f * t) * 0.65 +
          Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * Math.exp(-t * 16) +
          Math.sin(2 * Math.PI * f * 3 * t) * 0.08 * Math.exp(-t * 28);
        out[idx] += s * env * 0.28;
      }
    }

    // 2. Soft electric piano off-beat chord stabs (steps 2, 6, 10, 14)
    if (inBar === 2 || inBar === 6 || inBar === 10 || inBar === 14) {
      const chord = chordRoots[bar];
      const dur = Math.floor(0.16 * SR);
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 16);
        let sum = 0;
        for (const m of chord) {
          const cf = midiToHz(m);
          sum += Math.sin(2 * Math.PI * cf * t) * 0.7 + Math.sin(2 * Math.PI * cf * 2 * t) * 0.15;
        }
        out[idx] += sum * env * 0.085;
      }
    }

    // 3. Elastic bouncy bass (steps 0, 3, 6, 8, 11, 14)
    if (inBar === 0 || inBar === 3 || inBar === 6 || inBar === 8 || inBar === 11 || inBar === 14) {
      const root = bassRoots[bar] + (inBar === 6 || inBar === 14 ? 7 : inBar === 11 ? 12 : 0);
      const bf = midiToHz(root);
      const dur = Math.floor(0.19 * SR);
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 12);
        const s = Math.sin(2 * Math.PI * bf * t) * 0.78 + Math.sin(2 * Math.PI * bf * 2 * t) * 0.22;
        out[idx] += Math.tanh(s * 1.25) * env * 0.26;
      }
    }

    // 4. Kick drum (steps 0, 4, 8, 12)
    if (inBar % 4 === 0) {
      const dur = Math.floor(0.14 * SR);
      let ph = 0;
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        const kf = 128 * Math.exp(-t * 32) + 46;
        ph += (2 * Math.PI * kf) / SR;
        const env = Math.exp(-t * 22);
        out[idx] += Math.sin(ph) * env * 0.28;
      }
    }

    // 5. Crisp woodblock/rim snare (steps 4, 12)
    if (inBar === 4 || inBar === 12) {
      const dur = Math.floor(0.09 * SR);
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        const env = Math.exp(-t * 48);
        const tone = Math.sin(2 * Math.PI * 340 * t) * Math.exp(-t * 65) * 0.25;
        out[idx] += (snareN[idx] * env * 0.22 + tone);
      }
    }

    // 6. Light shuffling hi-hat (every 2 steps)
    if (inBar % 2 === 0) {
      const dur = Math.floor(0.045 * SR);
      const accent = inBar % 4 === 2 ? 0.13 : 0.075;
      for (let i = 0; i < dur; i++) {
        const idx = (startIdx + i) % totalSamples;
        const t = i / SR;
        out[idx] += hihatN[idx] * Math.exp(-t * 95) * accent;
      }
    }
  }

  return encodeWav(out);
}

function synthFoley(name) {
  if (name === 'bgm') {
    return synthBgmLoop();
  }
  if (name === 'pop') {
    // Juicy water-drop + woody marimba bubble pop
    const len = Math.floor(SR * 0.17);
    const out = new Float32Array(len);
    const noise = biquadFilter(makeNoise(len, 11), 'bandpass', 2700, 2.2);
    let ph1 = 0, ph2 = 0, ph3 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f1 = 260 + 620 * (1 - Math.exp(-t * 58));
      const f2 = f1 * 2.01;
      const f3 = 135 * Math.exp(-t * 28) + 65;
      ph1 += (2 * Math.PI * f1) / SR;
      ph2 += (2 * Math.PI * f2) / SR;
      ph3 += (2 * Math.PI * f3) / SR;
      const env = Math.min(1, t / 0.003) * Math.exp(-t * 26);
      const body = (Math.sin(ph1) * 0.72 + Math.sin(ph2) * 0.28) * env;
      const punch = Math.sin(ph3) * Math.exp(-t * 42) * 0.35;
      const snap = noise[i] * Math.exp(-t * 145) * 0.52;
      out[i] = Math.tanh((body + punch + snap) * 1.18);
    }
    return encodeWav(out);
  }
  if (name === 'blast') {
    // Heavy commercial sub-bass impact + punchy crack + explosive debris tail
    const len = Math.floor(SR * 0.62);
    const out = new Float32Array(len);
    const raw = makeNoise(len, 22);
    const lowN = biquadFilter(raw, 'lowpass', 380, 0.85);
    const midN = biquadFilter(raw, 'bandpass', 1550, 1.1);
    const hiN = biquadFilter(raw, 'highpass', 3400, 0.8);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f = 175 * Math.exp(-t * 16) + 34;
      phase += (2 * Math.PI * f) / SR;
      const sub = Math.tanh(Math.sin(phase) * 2.3) * Math.exp(-t * 6.8) * 1.05;
      const crack = (midN[i] * 0.85 + hiN[i] * 0.45) * Math.exp(-t * 32);
      const rumble = lowN[i] * Math.exp(-t * 5.2) * 0.8;
      out[i] = Math.tanh((sub + crack + rumble) * 1.3);
    }
    return encodeWav(out);
  }
  if (name === 'whoosh') {
    const len = Math.floor(SR * 0.24);
    const raw = makeNoise(len, 33);
    const low = biquadFilter(raw, 'bandpass', 540, 1.6);
    const high = biquadFilter(raw, 'bandpass', 2100, 1.8);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.sin(Math.PI * u) * Math.pow(1 - u, 0.45);
      out[i] = (low[i] * (1 - u) + high[i] * u * 1.3) * env * 1.65;
    }
    return encodeWav(out);
  }
  if (name === 'printer') {
    const len = Math.floor(SR * 0.13);
    const raw = makeNoise(len, 44);
    const click = biquadFilter(raw, 'bandpass', 3200, 3.0);
    const body = biquadFilter(raw, 'bandpass', 920, 2.2);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const e1 = Math.exp(-t * 165);
      const e2 = t > 0.03 ? Math.exp(-(t - 0.03) * 90) : 0;
      const roller = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 48) * 0.35;
      out[i] = click[i] * (e1 * 0.88 + e2 * 0.6) + body[i] * e2 * 0.48 + roller;
    }
    return encodeWav(out);
  }
  if (name === 'hit') {
    const len = Math.floor(SR * 0.19);
    const raw = makeNoise(len, 55);
    const smack = biquadFilter(raw, 'bandpass', 2200, 1.4);
    const out = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f = 240 * Math.exp(-t * 30) + 78;
      phase += (2 * Math.PI * f) / SR;
      const thud = Math.sin(phase) * Math.exp(-t * 22) * 0.82;
      const slap = smack[i] * Math.exp(-t * 68) * 0.95;
      out[i] = Math.tanh((thud + slap) * 1.25);
    }
    return encodeWav(out);
  }
  if (name === 'freeze') {
    // Shimmering crystalline ice chime + frosty wind swell
    const len = Math.floor(SR * 0.72);
    const out = new Float32Array(len);
    const shimmerN = biquadFilter(makeNoise(len, 77), 'highpass', 4800, 1.2);
    const freqs = [1174.66, 1567.98, 2093.0, 2637.02];
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      let bells = 0;
      freqs.forEach((f, idx) => {
        const dt = t - idx * 0.045;
        if (dt > 0) {
          const env = Math.min(1, dt / 0.008) * Math.exp(-dt * 5.2);
          bells += (Math.sin(2 * Math.PI * f * dt) * 0.65 + Math.sin(2 * Math.PI * f * 2.4 * dt) * 0.2) * env;
        }
      });
      const frost = shimmerN[i] * Math.sin(Math.PI * Math.min(1, t / 0.55)) * Math.exp(-t * 3.5) * 0.45;
      out[i] = Math.tanh((bells * 0.45 + frost) * 1.1);
    }
    return encodeWav(out);
  }
  if (name === 'invalid') {
    // Soft muted wooden thud for tapping an isolated tile
    const len = Math.floor(SR * 0.11);
    const out = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f = 165 * Math.exp(-t * 25) + 90;
      phase += (2 * Math.PI * f) / SR;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 36);
      out[i] = Math.sin(phase) * env * 0.72;
    }
    return encodeWav(out);
  }
  if (name === 'alarm') {
    const len = Math.floor(SR * 0.36);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const p1 = Math.exp(-Math.pow((t - 0.07) / 0.042, 2));
      const p2 = Math.exp(-Math.pow((t - 0.21) / 0.052, 2));
      const env = p1 * 0.9 + p2 * 0.75;
      const tone =
        Math.sin(2 * Math.PI * 220 * t) * 0.6 +
        Math.sin(2 * Math.PI * 330 * t) * 0.28 +
        Math.sin(2 * Math.PI * 440 * t) * 0.12;
      out[i] = tone * env * 0.8;
    }
    return encodeWav(out);
  }
  if (name === 'win') {
    const len = Math.floor(SR * 0.95);
    const out = new Float32Array(len);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = Math.floor(idx * 0.095 * SR);
      for (let i = start; i < len; i++) {
        const t = (i - start) / SR;
        const env = Math.min(1, t / 0.008) * Math.exp(-t * 4.2);
        out[i] += (
          Math.sin(2 * Math.PI * freq * t) * 0.55 +
          Math.sin(2 * Math.PI * freq * 2.0 * t) * 0.22 * Math.exp(-t * 6) +
          Math.sin(2 * Math.PI * freq * 3.0 * t) * 0.1 * Math.exp(-t * 10)
        ) * env * 0.42;
      }
    });
    return encodeWav(out);
  }
  // lose
  const len = Math.floor(SR * 0.75);
  const out = new Float32Array(len);
  const notes = [
    { start: 0.0, dur: 0.22, f0: 349.2, f1: 329.6 },
    { start: 0.21, dur: 0.22, f0: 311.1, f1: 293.7 },
    { start: 0.42, dur: 0.33, f0: 277.2, f1: 205.0 },
  ];
  for (const n of notes) {
    const s0 = Math.floor(n.start * SR);
    const s1 = Math.min(len, Math.floor((n.start + n.dur) * SR));
    let phase = 0;
    for (let i = s0; i < s1; i++) {
      const u = (i - s0) / (s1 - s0);
      const f = n.f0 + (n.f1 - n.f0) * u * u;
      phase += (2 * Math.PI * f) / SR;
      const env = Math.min(1, u / 0.08) * (1 - Math.pow(u, 2.2));
      const sig = Math.sin(phase) * 0.6 + Math.sin(phase * 2) * 0.28 + Math.sin(phase * 3) * 0.12;
      out[i] += sig * env * 0.75;
    }
  }
  return encodeWav(out);
}

const KEYS = ['pop', 'blast', 'whoosh', 'printer', 'hit', 'freeze', 'invalid', 'alarm', 'win', 'lose', 'bgm'];

async function main() {
  const manifest = {};
  for (const key of KEYS) {
    const wav = synthFoley(key);
    const fileName = `${key}.wav`;
    fs.writeFileSync(path.join(OUT_DIR, fileName), wav);
    manifest[key] = `assets/audio/${fileName}`;
    console.log(`  [AUDIO] ${fileName.padEnd(14)} ${(wav.length / 1024).toFixed(1)}KB`);
  }

  const tsPath = path.resolve('src/game/audioAssets.ts');
  fs.mkdirSync(path.dirname(tsPath), { recursive: true });
  const lines = [
    '// Auto-generated by scripts/prepare-audio.mjs',
    'export const AUDIO_ASSETS: Record<string, string> = {',
    ...Object.entries(manifest).map(([k, v]) => `  ${k}: '${v}',`),
    '};',
    '',
  ];
  fs.writeFileSync(tsPath, lines.join('\n'), 'utf8');
  console.log(`\nWrote ${tsPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
