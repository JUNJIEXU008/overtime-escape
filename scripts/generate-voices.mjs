import fs from 'node:fs';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const OUT_DIR = path.resolve('public/assets/voice');
fs.mkdirSync(OUT_DIR, { recursive: true });

const VOICES = [
  // === Worker (zh-CN-YunxiNeural) - 14 lines ===
  { file: 'voice_worker_poke1.mp3', voice: 'zh-CN-YunxiNeural', rate: '+14%', pitch: '+6Hz', text: '别戳了，我在摸鱼呢！' },
  { file: 'voice_worker_poke2.mp3', voice: 'zh-CN-YunxiNeural', rate: '+12%', pitch: '+8Hz', text: '谢谢续命！' },
  { file: 'voice_worker_bigclear.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+6Hz', text: '驳回需求，准点下班！' },
  { file: 'voice_worker_danger.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+10Hz', text: '救命啊，要通宵了！' },
  { file: 'voice_worker_win.mp3', voice: 'zh-CN-YunxiNeural', rate: '+14%', pitch: '+10Hz', text: '耶！打卡下班！' },
  { file: 'voice_worker_laser.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+8Hz', text: '摸鱼激光，一键清屏！' },
  { file: 'voice_worker_bomb.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+8Hz', text: '年假轰炸，全部弹走！' },
  { file: 'voice_worker_resign.mp3', voice: 'zh-CN-YunxiNeural', rate: '+15%', pitch: '+6Hz', text: '世界那么大，这班我不加了！' },
  { file: 'voice_worker_freeze.mp3', voice: 'zh-CN-YunxiNeural', rate: '+14%', pitch: '+6Hz', text: '请假条已批，老板先冻一会儿！' },
  { file: 'voice_worker_undo.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+8Hz', text: '已撤回一条加班通知！' },
  { file: 'voice_worker_shuffle.mp3', voice: 'zh-CN-YunxiNeural', rate: '+15%', pitch: '+6Hz', text: '换个工位，转转运！' },
  { file: 'voice_worker_retort1.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+6Hz', text: '已读不回，明天再说！' },
  { file: 'voice_worker_retort2.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+8Hz', text: '收到，但我不改！' },
  { file: 'voice_worker_retort3.mp3', voice: 'zh-CN-YunxiNeural', rate: '+16%', pitch: '+8Hz', text: '别画饼了，我要准点下班！' },
  { file: 'voice_worker_chain.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+10Hz', text: '连锁爆破，爽翻天！' },
  { file: 'voice_worker_fever.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+8Hz', text: '狂热摸鱼模式，全速开火！' },
  { file: 'voice_worker_superfever.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+10Hz', text: '紫金觉醒，谁也挡不住我下班！' },
  { file: 'voice_worker_epic.mp3', voice: 'zh-CN-YunxiNeural', rate: '+18%', pitch: '+10Hz', text: '史诗大片消，直接清场！' },

  // === Boss / Client (zh-CN-YunjianNeural) - 12 lines ===
  { file: 'voice_boss_start.mp3', voice: 'zh-CN-YunjianNeural', rate: '+12%', pitch: '-4Hz', text: '今晚必须上线！' },
  { file: 'voice_boss_urgent.mp3', voice: 'zh-CN-YunjianNeural', rate: '+12%', pitch: '-2Hz', text: '再改最后一版！' },
  { file: 'voice_boss_poked.mp3', voice: 'zh-CN-YunjianNeural', rate: '+15%', pitch: '+2Hz', text: '哎哟，反了天了敢戳老板！' },
  { file: 'voice_client_hammer.mp3', voice: 'zh-CN-YunjianNeural', rate: '+10%', pitch: '-6Hz', text: '感觉不对，给我重做！' },
  { file: 'voice_client_broken.mp3', voice: 'zh-CN-YunjianNeural', rate: '+16%', pitch: '+4Hz', text: '哎呀，我的墨镜！' },
  { file: 'voice_boss_beg1.mp3', voice: 'zh-CN-YunjianNeural', rate: '+16%', pitch: '+4Hz', text: '别走啊，工资好商量！' },
  { file: 'voice_boss_beg2.mp3', voice: 'zh-CN-YunjianNeural', rate: '+15%', pitch: '+4Hz', text: '有话好好说，先把离职信拿开！' },
  { file: 'voice_boss_angry1.mp3', voice: 'zh-CN-YunjianNeural', rate: '+14%', pitch: '-4Hz', text: '谁准你下班的，给我回来！' },
  { file: 'voice_boss_angry2.mp3', voice: 'zh-CN-YunjianNeural', rate: '+14%', pitch: '-2Hz', text: '钉钉都响爆了，快回复！' },
  { file: 'voice_boss_frozen.mp3', voice: 'zh-CN-YunjianNeural', rate: '+10%', pitch: '+2Hz', text: '好冷啊，谁批的假条！' },
  { file: 'voice_boss_undo.mp3', voice: 'zh-CN-YunjianNeural', rate: '+16%', pitch: '+0Hz', text: '喂，我的需求怎么倒回去了！' },
  { file: 'voice_client_rage.mp3', voice: 'zh-CN-YunjianNeural', rate: '+14%', pitch: '-6Hz', text: '我要五彩斑斓的黑，全部重做！' },
  { file: 'voice_boss_ding_all.mp3', voice: 'zh-CN-YunjianNeural', rate: '+14%', pitch: '-2Hz', text: '艾特全体成员，立刻给我回复！' },
  { file: 'voice_client_shield.mp3', voice: 'zh-CN-YunjianNeural', rate: '+12%', pitch: '-6Hz', text: '双倍终版护盾，我看你怎么破！' },

  // === PM (zh-CN-YunyangNeural) - 5 lines ===
  { file: 'voice_pm_line.mp3', voice: 'zh-CN-YunyangNeural', rate: '+18%', pitch: '+4Hz', text: '这需求很简单，顺手改一下！' },
  { file: 'voice_pm_bsod.mp3', voice: 'zh-CN-YunyangNeural', rate: '+16%', pitch: '+2Hz', text: '系统蓝屏了，赶紧重启抢修！' },
  { file: 'voice_pm_align.mp3', voice: 'zh-CN-YunyangNeural', rate: '+16%', pitch: '+4Hz', text: '拉个五分钟小会，对齐一下颗粒度！' },
  { file: 'voice_pm_rush.mp3', voice: 'zh-CN-YunyangNeural', rate: '+18%', pitch: '+6Hz', text: '排期不能动，加急全部上！' },
  { file: 'voice_pm_beg.mp3', voice: 'zh-CN-YunyangNeural', rate: '+16%', pitch: '+6Hz', text: '大佬手下留情，不改了还不行吗！' },

  // === HR (zh-CN-XiaoyiNeural) - 5 lines ===
  { file: 'voice_hr_line.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+10%', pitch: '+4Hz', text: '年轻人多锻炼，公司不会亏待你！' },
  { file: 'voice_hr_pancake.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+12%', pitch: '+6Hz', text: '年底给你画个超大双层饼！' },
  { file: 'voice_hr_deadline.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+14%', pitch: '+4Hz', text: '死线倒计时五秒，全员冲刺！' },
  { file: 'voice_hr_team.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+12%', pitch: '+6Hz', text: '咱们是一家人，别计较下班时间嘛！' },
  { file: 'voice_hr_beg.mp3', voice: 'zh-CN-XiaoyiNeural', rate: '+14%', pitch: '+8Hz', text: '别提离职呀，下个月一定涨薪！' },
];

async function generateOne(item) {
  const outPath = path.join(OUT_DIR, item.file);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 3072) {
    console.log(`  SKIP ${item.file.padEnd(28)} (exists)`);
    return;
  }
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
  fs.writeFileSync(outPath, buf);
  if (buf.length <= 3072) {
    throw new Error(`${item.file} too small (${buf.length} bytes)`);
  }
  console.log(`  OK   ${item.file.padEnd(28)} ${(buf.length / 1024).toFixed(1)}KB  (${item.voice})`);
}

async function main() {
  // Run in batches of 4 for speed
  for (let i = 0; i < VOICES.length; i += 4) {
    const batch = VOICES.slice(i, i + 4);
    await Promise.all(batch.map((item) => generateOne(item)));
  }
  console.log(`\nVerified/generated all ${VOICES.length} neural voice MP3s.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
