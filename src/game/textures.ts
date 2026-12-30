import Phaser from 'phaser';

export function createProceduralParticleTextures(scene: Phaser.Scene): void {
  // 1. Soft additive glow orb (64x64)
  if (!scene.textures.exists('glow_orb')) {
    const tex = scene.textures.createCanvas('glow_orb', 64, 64);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      tex.refresh();
    }
  }

  // 2. Crisp 4-point star spark (32x32)
  if (!scene.textures.exists('star_spark')) {
    const tex = scene.textures.createCanvas('star_spark', 32, 32);
    if (tex) {
      const ctx = tex.getContext();
      ctx.translate(16, 16);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 15 : 3.6;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }

  // 3. Shockwave ring (128x128)
  if (!scene.textures.exists('shockwave_ring')) {
    const tex = scene.textures.createCanvas('shockwave_ring', 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(64, 64, 42, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.82, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      tex.refresh();
    }
  }

  // 4. Confetti / paper shard (16x10)
  if (!scene.textures.exists('confetti_shard')) {
    const tex = scene.textures.createCanvas('confetti_shard', 16, 10);
    if (tex) {
      const ctx = tex.getContext();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, 1, 14, 8);
      tex.refresh();
    }
  }

  // 5. Sweat drop (16x22)
  if (!scene.textures.exists('sweat_drop')) {
    const tex = scene.textures.createCanvas('sweat_drop', 16, 22);
    if (tex) {
      const ctx = tex.getContext();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(8, 1);
      ctx.quadraticCurveTo(15, 11, 14, 15);
      ctx.arc(8, 15, 6, 0, Math.PI, false);
      ctx.quadraticCurveTo(1, 11, 8, 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(6, 14, 2, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }

  // 6. Laser beam strip (64x32)
  if (!scene.textures.exists('laser_beam')) {
    const tex = scene.textures.createCanvas('laser_beam', 64, 32);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(0, 0, 0, 32);
      grad.addColorStop(0, 'rgba(56,189,248,0)');
      grad.addColorStop(0.25, 'rgba(56,189,248,0.65)');
      grad.addColorStop(0.5, 'rgba(255,255,255,1)');
      grad.addColorStop(0.75, 'rgba(56,189,248,0.65)');
      grad.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 32);
      tex.refresh();
    }
  }

  // 7. Softly tinted rounded tile bases (192x192 for ultra-sharp 3x Retina DPR + fast visual scanning)
  const tintedTiles: Array<{ key: string; lip: string; top: string; bottom: string; rim: string }> = [
    { key: 'tile_bg_coffee', lip: '#d8bc93', top: '#fffaf2', bottom: '#f8e6ca', rim: 'rgba(255,255,255,0.92)' },
    { key: 'tile_bg_fish', lip: '#a9cde9', top: '#f4faff', bottom: '#ddf0ff', rim: 'rgba(255,255,255,0.92)' },
    { key: 'tile_bg_leave', lip: '#a5d7b7', top: '#f3fdf6', bottom: '#dbf6e4', rim: 'rgba(255,255,255,0.92)' },
    { key: 'tile_bg_redbull', lip: '#dfa97d', top: '#fff8ef', bottom: '#fde3c0', rim: 'rgba(255,255,255,0.92)' },
  ];
  for (const cfg of tintedTiles) {
    if (!scene.textures.exists(cfg.key)) {
      const tex = scene.textures.createCanvas(cfg.key, 192, 192);
      if (tex) {
        const ctx = tex.getContext();
        ctx.scale(1.5, 1.5);
        const r = 26;
        ctx.fillStyle = cfg.lip;
        roundRectPath(ctx, 4, 9, 120, 115, r);
        ctx.fill();

        const grad = ctx.createLinearGradient(0, 4, 0, 116);
        grad.addColorStop(0, cfg.top);
        grad.addColorStop(1, cfg.bottom);
        ctx.fillStyle = grad;
        roundRectPath(ctx, 4, 4, 120, 112, r);
        ctx.fill();

        ctx.strokeStyle = cfg.rim;
        ctx.lineWidth = 3;
        roundRectPath(ctx, 6.5, 6.5, 115, 107, r - 2.5);
        ctx.stroke();
        tex.refresh();
      }
    }
  }

  // 7b. Clean glowing frames for 2K hand-drawn special sprites (laser / bomb / resign)
  const specialFrames: Array<{ key: string; lip: string; c0: string; c1: string; rim: string }> = [
    { key: 'tile_frame_laser', lip: '#075985', c0: '#38bdf8', c1: '#2563eb', rim: '#bae6fd' },
    { key: 'tile_frame_bomb', lip: '#881337', c0: '#fb923c', c1: '#dc2626', rim: '#fde047' },
    { key: 'tile_frame_resign', lip: '#4c1d95', c0: '#c084fc', c1: '#6d28d9', rim: '#fde68a' },
  ];
  for (const sf of specialFrames) {
    if (!scene.textures.exists(sf.key)) {
      const tex = scene.textures.createCanvas(sf.key, 192, 192);
      if (tex) {
        const ctx = tex.getContext();
        ctx.scale(1.5, 1.5);
        const r = 26;
        ctx.fillStyle = sf.lip;
        roundRectPath(ctx, 4, 9, 120, 115, r);
        ctx.fill();
        const grad = ctx.createLinearGradient(4, 4, 124, 116);
        grad.addColorStop(0, sf.c0);
        grad.addColorStop(1, sf.c1);
        ctx.fillStyle = grad;
        roundRectPath(ctx, 4, 4, 120, 112, r);
        ctx.fill();
        ctx.strokeStyle = sf.rim;
        ctx.lineWidth = 4;
        roundRectPath(ctx, 6.5, 6.5, 115, 107, r - 2.5);
        ctx.stroke();
        tex.refresh();
      }
    }
  }

  // 7c. Stage 2 Unread Red Dot Lock overlay (192x192)
  if (!scene.textures.exists('overlay_unread_lock')) {
    const tex = scene.textures.createCanvas('overlay_unread_lock', 192, 192);
    if (tex) {
      const ctx = tex.getContext();
      ctx.scale(1.5, 1.5);
      // Soft crimson translucent lock tint over tile
      ctx.fillStyle = 'rgba(220, 38, 38, 0.24)';
      roundRectPath(ctx, 6, 6, 116, 110, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
      ctx.lineWidth = 4;
      roundRectPath(ctx, 8, 8, 112, 106, 22);
      ctx.stroke();
      // Top-right red unread notification pill "99+"
      ctx.fillStyle = '#ef4444';
      roundRectPath(ctx, 62, 8, 56, 36, 18);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      roundRectPath(ctx, 62, 8, 56, 36, 18);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('99+', 90, 27);
      tex.refresh();
    }
  }

  // 8. Special 5-6 Clear: 「摸鱼激光」 Cyan-Blue Horizontal Bi-Directional Laser Tile (192x192)
  if (!scene.textures.exists('tile_bg_laser')) {
    const tex = scene.textures.createCanvas('tile_bg_laser', 192, 192);
    if (tex) {
      const ctx = tex.getContext();
      ctx.scale(1.5, 1.5);
      const r = 26;
      ctx.fillStyle = '#075985';
      roundRectPath(ctx, 4, 9, 120, 115, r);
      ctx.fill();

      const grad = ctx.createLinearGradient(4, 4, 124, 116);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.5, '#0284c7');
      grad.addColorStop(1, '#4f46e5');
      ctx.fillStyle = grad;
      roundRectPath(ctx, 4, 4, 120, 112, r);
      ctx.fill();

      const beamG = ctx.createLinearGradient(0, 36, 0, 84);
      beamG.addColorStop(0, 'rgba(186,230,253,0)');
      beamG.addColorStop(0.5, 'rgba(224,242,254,0.85)');
      beamG.addColorStop(1, 'rgba(186,230,253,0)');
      ctx.fillStyle = beamG;
      ctx.fillRect(10, 36, 108, 48);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(14, 60);
      ctx.lineTo(38, 38);
      ctx.lineTo(38, 51);
      ctx.lineTo(90, 51);
      ctx.lineTo(90, 38);
      ctx.lineTo(114, 60);
      ctx.lineTo(90, 82);
      ctx.lineTo(90, 69);
      ctx.lineTo(38, 69);
      ctx.lineTo(38, 82);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(64, 60, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 4;
      roundRectPath(ctx, 6.5, 6.5, 115, 107, r - 2.5);
      ctx.stroke();
      tex.refresh();
    }
  }

  // 9. Special 7-8 Clear: 「年假炸弹」 Red-Gold Cartoon Round Bomb with Sparking Fuse (192x192)
  if (!scene.textures.exists('tile_bg_bomb')) {
    const tex = scene.textures.createCanvas('tile_bg_bomb', 192, 192);
    if (tex) {
      const ctx = tex.getContext();
      ctx.scale(1.5, 1.5);
      const r = 26;
      ctx.fillStyle = '#881337';
      roundRectPath(ctx, 4, 9, 120, 115, r);
      ctx.fill();

      const grad = ctx.createLinearGradient(4, 4, 124, 116);
      grad.addColorStop(0, '#fb923c');
      grad.addColorStop(0.5, '#ef4444');
      grad.addColorStop(1, '#be123c');
      ctx.fillStyle = grad;
      roundRectPath(ctx, 4, 4, 120, 112, r);
      ctx.fill();

      const bombGrad = ctx.createRadialGradient(48, 58, 4, 58, 70, 34);
      bombGrad.addColorStop(0, '#64748b');
      bombGrad.addColorStop(0.45, '#1e293b');
      bombGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = bombGrad;
      ctx.beginPath();
      ctx.arc(58, 72, 31, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(46, 60, 7, 11, -0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      roundRectPath(ctx, 50, 35, 16, 10, 3);
      ctx.fill();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(58, 36);
      ctx.quadraticCurveTo(66, 18, 86, 26);
      ctx.stroke();

      ctx.save();
      ctx.translate(90, 27);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 15 : 6;
        const ang = (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      roundRectPath(ctx, 6.5, 6.5, 115, 107, r - 2.5);
      ctx.stroke();
      tex.refresh();
    }
  }

  // 10. Special 9+ Clear: 「离职信」 Purple-Gold Envelope with Red Wax Seal (192x192)
  if (!scene.textures.exists('tile_bg_resign')) {
    const tex = scene.textures.createCanvas('tile_bg_resign', 192, 192);
    if (tex) {
      const ctx = tex.getContext();
      ctx.scale(1.5, 1.5);
      const r = 26;
      ctx.fillStyle = '#4c1d95';
      roundRectPath(ctx, 4, 9, 120, 115, r);
      ctx.fill();

      const grad = ctx.createLinearGradient(4, 4, 124, 116);
      grad.addColorStop(0, '#c084fc');
      grad.addColorStop(0.5, '#7c3aed');
      grad.addColorStop(1, '#4338ca');
      ctx.fillStyle = grad;
      roundRectPath(ctx, 4, 4, 120, 112, r);
      ctx.fill();

      ctx.fillStyle = '#fffbeb';
      roundRectPath(ctx, 20, 32, 88, 60, 10);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      roundRectPath(ctx, 20, 32, 88, 60, 10);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(22, 35);
      ctx.lineTo(64, 66);
      ctx.lineTo(106, 35);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(22, 89);
      ctx.lineTo(50, 62);
      ctx.moveTo(106, 89);
      ctx.lineTo(78, 62);
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(64, 64, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(64, 64, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 4;
      roundRectPath(ctx, 6.5, 6.5, 115, 107, r - 2.5);
      ctx.stroke();
      tex.refresh();
    }
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
