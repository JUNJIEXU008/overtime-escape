import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const FFMPEG = 'C:\\Program Files\\iGameCenter\\SAVIConverter\\tools\\ffmpeg.exe';
const SOUNDS_ROOT = 'D:\\00AIshuju\\Kettu\\game\\sounds';
const AUDIO_DIR = path.resolve('public/assets/audio');

function runFfmpeg(args) {
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    windowsHide: true,
    stdio: 'pipe',
  });
}

// 1. Replace & add dedicated skill SFX
const SFX_COPY_MAP = [
  ['hit.wav', path.join(SOUNDS_ROOT, 'filmcow-sfx-4', 'Toons 48kHz', 'balloon pop 1.wav')],
  ['laser.wav', path.join(SOUNDS_ROOT, 'arcade-sound-effects-pack', 'laser_2.wav')],
  ['blast.wav', path.join(SOUNDS_ROOT, 'arcade-sound-effects-pack', 'explosion_2.wav')],
  ['undo.wav', path.join(SOUNDS_ROOT, '400-sounds-pack', 'Other', 'record_scratch.wav')],
  ['shuffle.wav', path.join(SOUNDS_ROOT, '400-sounds-pack', 'Items', 'broom_sweep_1.wav')],
];

console.log('=== 1. Updating dedicated skill SFX ===');
for (const [destName, srcPath] of SFX_COPY_MAP) {
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source SFX: ${srcPath}`);
  }
  const destPath = path.join(AUDIO_DIR, destName);
  // Convert to clean 16-bit PCM WAV preserving original sample rate
  runFfmpeg(['-i', srcPath, '-c:a', 'pcm_s16le', destPath]);
  console.log(`  [SFX] ${destName} <- ${path.basename(srcPath)}`);
}

// Mix resign.wav: paper_tear_1.wav (crisp paper slap) + holy-light-spell.wav (first 1.2s climax)
{
  const holySrc = path.join(
    SOUNDS_ROOT,
    'magic-sfx-spells-sparkles-teleports-portals',
    'chisper-magic-sound-effects',
    'Chisper Magic Sound Effects',
    'WAV',
    'holy-light-spell.wav'
  );
  const tearSrc = path.join(SOUNDS_ROOT, '400-sounds-pack', 'Materials', 'paper_tear_1.wav');
  const destPath = path.join(AUDIO_DIR, 'resign.wav');
  runFfmpeg([
    '-i', tearSrc,
    '-i', holySrc,
    '-filter_complex',
    '[0:a]aformat=sample_rates=44100:channel_layouts=mono,volume=1.15[tear];' +
    '[1:a]aformat=sample_rates=44100:channel_layouts=mono,atrim=0:1.25,afade=t=out:st=0.95:d=0.30,volume=0.92[holy];' +
    '[tear][holy]amix=inputs=2:duration=longest:dropout_transition=0,alimiter=limit=0.95[out]',
    '-map', '[out]',
    '-c:a', 'pcm_s16le',
    destPath,
  ]);
  console.log('  [SFX] resign.wav <- paper_tear_1.wav + holy-light-spell.wav (1.25s)');
}

// 2. Losslessly trim leading silence (< 2ms) on ALL WAVs in public/assets/audio/
function parseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Not a valid RIFF WAVE file');
  }
  let offset = 12;
  let fmt = null;
  let dataStart = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (id === 'fmt ') {
      fmt = {
        audioFormat: buf.readUInt16LE(bodyStart),
        numChannels: buf.readUInt16LE(bodyStart + 2),
        sampleRate: buf.readUInt32LE(bodyStart + 4),
        byteRate: buf.readUInt32LE(bodyStart + 8),
        blockAlign: buf.readUInt16LE(bodyStart + 12),
        bitsPerSample: buf.readUInt16LE(bodyStart + 14),
      };
    } else if (id === 'data') {
      dataStart = bodyStart;
      dataSize = Math.min(size, buf.length - bodyStart);
      break;
    }
    offset = bodyStart + size + (size % 2);
  }
  if (!fmt || dataStart < 0) throw new Error('Missing fmt or data chunk');
  return { fmt, dataStart, dataSize };
}

function writePcmWav(fmt, pcmData) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(fmt.audioFormat, 20);
  header.writeUInt16LE(fmt.numChannels, 22);
  header.writeUInt32LE(fmt.sampleRate, 24);
  header.writeUInt32LE(fmt.sampleRate * fmt.numChannels * (fmt.bitsPerSample / 8), 28);
  header.writeUInt16LE(fmt.numChannels * (fmt.bitsPerSample / 8), 32);
  header.writeUInt16LE(fmt.bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

function trimLeadingSilenceWav(filePath) {
  let buf = fs.readFileSync(filePath);
  let parsed;
  try {
    parsed = parseWav(buf);
  } catch {
    // Normalize non-standard container via ffmpeg first
    const tmp = `${filePath}.tmp.wav`;
    runFfmpeg(['-i', filePath, '-c:a', 'pcm_s16le', tmp]);
    fs.renameSync(tmp, filePath);
    buf = fs.readFileSync(filePath);
    parsed = parseWav(buf);
  }
  if (parsed.fmt.audioFormat !== 1 || parsed.fmt.bitsPerSample !== 16) {
    const tmp = `${filePath}.tmp.wav`;
    runFfmpeg(['-i', filePath, '-c:a', 'pcm_s16le', tmp]);
    fs.renameSync(tmp, filePath);
    buf = fs.readFileSync(filePath);
    parsed = parseWav(buf);
  }

  const { fmt, dataStart, dataSize } = parsed;
  const frameSize = fmt.numChannels * 2;
  const numFrames = Math.floor(dataSize / frameSize);

  // Find peak to compute relative threshold (1.2% of peak, min 160 in int16)
  let peak = 0;
  for (let f = 0; f < numFrames; f++) {
    const base = dataStart + f * frameSize;
    for (let ch = 0; ch < fmt.numChannels; ch++) {
      const a = Math.abs(buf.readInt16LE(base + ch * 2));
      if (a > peak) peak = a;
    }
  }
  const thresh = Math.max(160, Math.round(peak * 0.015));

  let firstActiveFrame = 0;
  for (let f = 0; f < numFrames; f++) {
    const base = dataStart + f * frameSize;
    let maxFrame = 0;
    for (let ch = 0; ch < fmt.numChannels; ch++) {
      const a = Math.abs(buf.readInt16LE(base + ch * 2));
      if (a > maxFrame) maxFrame = a;
    }
    if (maxFrame >= thresh) {
      firstActiveFrame = f;
      break;
    }
  }

  // Keep at most 1ms pre-roll (<= 48 frames @ 48kHz) to avoid zero-crossing click while staying < 2ms
  const keepPreRoll = Math.min(firstActiveFrame, Math.floor(fmt.sampleRate * 0.001));
  const trimFrames = Math.max(0, firstActiveFrame - keepPreRoll);
  const trimmedMs = (trimFrames / fmt.sampleRate) * 1000;
  const remainMs = ((firstActiveFrame - trimFrames) / fmt.sampleRate) * 1000;

  if (trimFrames > 0) {
    const trimmedData = buf.subarray(dataStart + trimFrames * frameSize, dataStart + numFrames * frameSize);
    fs.writeFileSync(filePath, writePcmWav(fmt, trimmedData));
  }
  return { trimmedMs, remainMs, sr: fmt.sampleRate };
}

console.log('\n=== 2. Losslessly trimming leading silence (< 2ms) on all WAVs ===');
const wavFiles = fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.wav')).sort();
for (const f of wavFiles) {
  const res = trimLeadingSilenceWav(path.join(AUDIO_DIR, f));
  console.log(
    `  [TRIM] ${f.padEnd(18)} trimmed=${res.trimmedMs.toFixed(1).padStart(6)}ms  lead=${res.remainMs.toFixed(2)}ms  (${res.sr}Hz)`
  );
}

// 3. Trim BGM intro -> 52s climax seamless loop (~700KB)
console.log('\n=== 3. Trimming BGM to 52s climax seamless loop ===');
const bgmPath = path.join(AUDIO_DIR, 'bgm.mp3');
const bgmBak = path.join(AUDIO_DIR, 'bgm.orig.mp3.bak');
const bgmStat = fs.statSync(bgmPath);
// Only cut if it's still the full-length (> 1.5MB) track or if backup exists
const srcBgm = fs.existsSync(bgmBak) ? bgmBak : bgmPath;
if (bgmStat.size > 1500000 && !fs.existsSync(bgmBak)) {
  fs.copyFileSync(bgmPath, bgmBak);
}

// Detect exact climax drum onset around 19.0s..21.5s
const pcmBuf = execFileSync(
  FFMPEG,
  ['-ss', '19.0', '-t', '2.5', '-i', srcBgm, '-f', 's16le', '-ac', '1', '-ar', '8000', 'pipe:1'],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
);
const probe = new Int16Array(pcmBuf.buffer, pcmBuf.byteOffset, pcmBuf.byteLength / 2);
let onsetOffset = 0.9; // fallback 19.9s
const hop = 400; // 50ms
for (let i = 0; i + hop < probe.length; i += hop) {
  let sum = 0;
  for (let j = 0; j < hop; j++) sum += probe[i + j] * probe[i + j];
  const rms = Math.sqrt(sum / hop) / 32768;
  if (rms >= 0.2) {
    onsetOffset = i / 8000;
    break;
  }
}
const climaxStart = (19.0 + onsetOffset).toFixed(3);
const loopDur = 52.0;
const tmpBgm = path.join(AUDIO_DIR, 'bgm.climax.mp3');
runFfmpeg([
  '-ss', climaxStart,
  '-t', String(loopDur),
  '-i', srcBgm,
  '-af', `afade=t=in:st=0:d=0.025,afade=t=out:st=${(loopDur - 0.045).toFixed(3)}:d=0.045`,
  '-c:a', 'libmp3lame',
  '-b:a', '112k',
  '-ar', '44100',
  '-ac', '2',
  tmpBgm,
]);
fs.renameSync(tmpBgm, bgmPath);
// Remove temporary backup so we don't bloat public/assets/audio/
if (fs.existsSync(bgmBak)) fs.unlinkSync(bgmBak);
const newBgmSize = fs.statSync(bgmPath).size;
console.log(`  [BGM] start=${climaxStart}s dur=${loopDur}s size=${(newBgmSize / 1024).toFixed(1)}KB`);
