// ==================== BloodWolf 水墨招式特效、頓幀震動與書法飄字模組 (vfx.js) ====================
const InkVFX = (() => {
  const effects = [];
  const floatTexts = [];
  let shakeMag = 0;
  let freezeFrames = 0; // 黑白硃砂一瞬定格剩餘幀數

  function triggerShake(mag = 10) {
    shakeMag = Math.max(shakeMag, mag);
  }

  function triggerInkFreeze(frames = 10) {
    freezeFrames = Math.max(freezeFrames, frames);
  }

  function getShakeOffset() {
    if (shakeMag <= 0.4) {
      shakeMag = 0;
      return { x: 0, y: 0 };
    }
    const ox = (Math.random() - 0.5) * 2 * shakeMag;
    const oy = (Math.random() - 0.5) * 2 * shakeMag;
    shakeMag *= 0.84;
    return { x: ox, y: oy };
  }

  function isFrozen() {
    if (freezeFrames > 0) {
      freezeFrames -= 1;
      return true;
    }
    return false;
  }

  // 1. 潑墨刀光弧（含飛濺墨點）
  function spawnSlash(nx, ny, color = '#9e221b', heavy = false) {
    const droplets = Array.from({ length: heavy ? 14 : 8 }, () => ({
      ang: Math.random() * Math.PI * 2,
      spd: 2 + Math.random() * (heavy ? 7 : 4.5),
      r: 2 + Math.random() * 4.5,
      dist: 0,
    }));
    effects.push({
      type: 'slash',
      nx,
      ny,
      color,
      heavy,
      life: 1.0,
      decay: heavy ? 0.036 : 0.048,
      angle: -0.65 + (Math.random() - 0.5) * 0.5,
      droplets,
    });
    triggerShake(heavy ? 13 : 7);
  }

  // 2. 連珠騎射箭矢（從來源飛向目標）
  function spawnArrow(fromX, fromY, toX, toY, color = '#a62c2b') {
    effects.push({
      type: 'arrow',
      fromX,
      fromY,
      toX,
      toY,
      color,
      life: 1.0,
      decay: 0.075,
    });
    triggerShake(5);
  }

  // 3. 中原點穴青玉氣勁（同心擴散墨環）
  function spawnPierce(nx, ny, color = '#2e7d6b') {
    effects.push({
      type: 'pierce',
      nx,
      ny,
      color,
      life: 1.0,
      decay: 0.042,
    });
    triggerShake(8);
  }

  // 4. 馬拉蓋火油灼燒（墨焰＋火星）
  function spawnFire(nx, ny) {
    const sparks = Array.from({ length: 16 }, () => ({
      ox: (Math.random() - 0.5) * 90,
      oy: (Math.random() - 0.5) * 40,
      vy: -1.8 - Math.random() * 3.2,
      r: 2.5 + Math.random() * 4.5,
    }));
    effects.push({
      type: 'fire',
      nx,
      ny,
      life: 1.0,
      decay: 0.032,
      sparks,
    });
    triggerShake(9);
  }

  // 5. 堅守反擊金墨震波
  function spawnGuardWave(nx, ny) {
    effects.push({
      type: 'guard_wave',
      nx,
      ny,
      life: 1.0,
      decay: 0.045,
    });
    triggerShake(10);
  }

  // 6. 書法飄字（傷害／弱點／回能／回血）
  function spawnFloatText(nx, ny, text, style = 'dmg') {
    floatTexts.push({
      nx,
      ny: ny - 0.14,
      text,
      style, // 'dmg' | 'crit' | 'heal' | 'energy' | 'status'
      life: 1.0,
      vy: -0.0014,
    });
  }

  function drawAll(ctx, W, H, camX) {
    // 繪製招式特效
    for (let i = effects.length - 1; i >= 0; i--) {
      const fx = effects[i];
      fx.life -= fx.decay;
      if (fx.life <= 0) {
        effects.splice(i, 1);
        continue;
      }

      ctx.save();
      const a = Math.max(0, fx.life);

      if (fx.type === 'slash') {
        const cx = fx.nx * W + camX;
        const cy = fx.ny * H;
        ctx.translate(cx, cy);
        ctx.rotate(fx.angle);
        ctx.globalAlpha = a;

        // 濃墨外弧
        ctx.strokeStyle = '#181512';
        ctx.lineWidth = (fx.heavy ? 18 : 11) * a;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, fx.heavy ? 95 : 68, -1.1, 1.1);
        ctx.stroke();

        // 硃砂／金光核心刃弧
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (fx.heavy ? 8 : 5) * a;
        ctx.beginPath();
        ctx.arc(0, 0, fx.heavy ? 95 : 68, -0.95, 0.95);
        ctx.stroke();

        // 飛濺墨點
        ctx.fillStyle = '#1c1815';
        fx.droplets.forEach((d) => {
          d.dist += d.spd;
          ctx.beginPath();
          ctx.arc(Math.cos(d.ang) * d.dist, Math.sin(d.ang) * d.dist, d.r * a, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (fx.type === 'arrow') {
        const p = 1 - fx.life;
        const x1 = fx.fromX * W + camX;
        const y1 = fx.fromY * H - 55;
        const x2 = fx.toX * W + camX;
        const y2 = fx.toY * H - 55;
        const curX = x1 + (x2 - x1) * Math.min(1, p * 1.4);
        const curY = y1 + (y2 - y1) * Math.min(1, p * 1.4);
        const tailX = x1 + (x2 - x1) * Math.max(0, p * 1.4 - 0.35);
        const tailY = y1 + (y2 - y1) * Math.max(0, p * 1.4 - 0.35);

        ctx.globalAlpha = a;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.strokeStyle = '#fff5dc';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();
      } else if (fx.type === 'pierce') {
        const cx = fx.nx * W + camX;
        const cy = fx.ny * H - 45;
        const r = (1 - fx.life) * 85 + 16;
        ctx.globalAlpha = a;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 6 * a;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#d7f7eb';
        ctx.lineWidth = 2.5 * a;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.type === 'fire') {
        const cx = fx.nx * W + camX;
        const cy = fx.ny * H - 35;
        ctx.globalAlpha = a;
        fx.sparks.forEach((s) => {
          s.oy += s.vy;
          ctx.fillStyle = Math.random() > 0.35 ? '#d94d26' : '#f7c252';
          ctx.beginPath();
          ctx.arc(cx + s.ox, cy + s.oy, s.r * a, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (fx.type === 'guard_wave') {
        const cx = fx.nx * W + camX;
        const cy = fx.ny * H - 50;
        const r = (1 - fx.life) * 110 + 24;
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#e6b85c';
        ctx.lineWidth = 8 * a;
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 繪製書法浮動傷害大字
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= 0.018;
      ft.ny += ft.vy;
      if (ft.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }

      ctx.save();
      const x = ft.nx * W + camX;
      const y = ft.ny * H;
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.textAlign = 'center';

      let fontSize = 26;
      let fill = '#1f1a16';
      let stroke = '#f6efe0';
      if (ft.style === 'crit') {
        fontSize = 36;
        fill = '#b51f19';
        stroke = '#ffe9a8';
      } else if (ft.style === 'heal') {
        fontSize = 24;
        fill = '#1f7a52';
        stroke = '#f6efe0';
      } else if (ft.style === 'energy') {
        fontSize = 24;
        fill = '#c98816';
        stroke = '#1f1a16';
      } else if (ft.style === 'status') {
        fontSize = 20;
        fill = '#7a1f1b';
        stroke = '#f6efe0';
      }

      ctx.font = `900 ${fontSize}px "KaiTi", "DFKai-SB", "Noto Serif TC", serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = stroke;
      ctx.strokeText(ft.text, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(ft.text, x, y);
      ctx.restore();
    }
  }

  return {
    spawnSlash,
    spawnArrow,
    spawnPierce,
    spawnFire,
    spawnGuardWave,
    spawnFloatText,
    triggerShake,
    triggerInkFreeze,
    getShakeOffset,
    isFrozen,
    drawAll,
  };
})();
