import fs from 'node:fs';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const OUT_DIR = path.resolve('public/assets/voice');
fs.mkdirSync(OUT_DIR, { recursive: true });

const VOICES = [
  // Worker (zh-CN-YunxiNeural)
  { file: 'voice_worker_poke1.mp3', voice: 'zh-CN-YunxiNeural', rate: '+14%', pitch: '+6Hz', text: '别戳了，我在摸鱼呢！' },
  { file: 'voice_worker_poke2.mp3', voice: 'zh-CN-YunxiNeural', rate: '+12%', pitch: '+8Hz', text: '谢谢续命！' },
  { file: 'voice_worker_bigclear.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+6Hz', text: '驳回需求，准点下班！' },
  { file: 'voice_worker_danger.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+10Hz', text: '救命啊，要通宵了！' },
  { file: 'voice_worker_win.mp3', voice: 'zh-CN-YunxiNeural', rate: '+14%', pitch: '+10Hz', text: '耶！打卡下班！' },
  // Boss / Client (zh-CN-YunjianNeural)
  { file: 'voice_boss_start.mp3', voice: 'zh-CN-YunjianNeural', rate: '+12%', pitch: '-4Hz', text: '今晚必须上线！' },
  { file: 'voice_boss_urgent.mp3', voice: 'zh-CN-YunjianNeural', rate: '+12%', pitch: '-2Hz', text: '再改最后一版！' },
  { file: 'voice_boss_poked.mp3', voice: 'zh-CN-YunjianNeural', rate: '+15%', pitch: '+2Hz', text: '哎哟，反了天了敢戳老板！' },
  { file: 'voice_client_hammer.mp3', voice: 'zh-CN-YunjianNeural', rate: '+10%', pitch: '-6Hz', text: '感觉不对，给我重做！' },
  { file: 'voice_client_broken.mp3', voice: 'zh-CN-YunjianNeural', rate: '+16%', pitch: '+4Hz', text: '哎呀，我的墨镜！' },
  // PM (zh-CN-YunyangNeural)
  { file: 'voice_pm_line.mp3', voice: 'zh-CN-YunyangNeural', rate: '+18%', pitch: '+4Hz', text: '这需求很简单，顺手改一下！' },
  // HR (zh-CN-XiaoyiNeural)
  { file: 'voice_hr_line.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+10%', pitch: '+4Hz', text: '年轻人多锻炼，公司不会亏待你！' },
];

async function generateOne(item) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(item.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(item.text, { rate: item.rate, pitch: item.pitch });
  const chunks = [];
  await new Promise((resolve, reject) => {
    audioStream.on('data', (c) => chunks.push(c));
    audioStream.on('end', resolve);
    audioStream.on('error', reject);
  });
  const buf = Buffer.concat(chunks);
  const outPath = path.join(OUT_DIR, item.file);
  fs.writeFileSync(outPath, buf);
  if (buf.length <= 3072) {
    throw new Error(`${item.file} too small (${buf.length} bytes)`);
  }
  console.log(`  OK ${item.file.padEnd(28)} ${(buf.length / 1024).toFixed(1)}KB  (${item.voice})`);
}

async function main() {
  for (const item of VOICES) {
    await generateOne(item);
  }
  console.log(`\nGenerated all ${VOICES.length} neural voice MP3s.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
