/**
 * 阵容分享一图流海报：战术档案风格头部、干员配装卡片阵列、策略与图文配装胶囊、编号运营要点、盟约进度条与高清扫码导入区。
 * 所有素材均来自同源 assets/，Canvas 不受跨域污染，可直接导出高清 PNG 或写入剪贴板。
 */
import {covenantTint} from '../ui/entityColors.ts';
import {
  PLAN_OPERATOR,
  SEASON_META,
  STRATEGY,
  TIERS,
  TIER_LABELS,
  buildByName,
  isRetiredPlanOperator,
  isSelectablePlanOperator,
  resolveOperatorSkill,
} from '../../../data/index.ts';
import {
  avatarSrc,
  covenantIconSrc,
  equipIconSrc,
  planIconSrc,
  portraitSrc,
} from '../ui/assets.ts';
import {
  loadPosterImage,
  posterPng,
  renderCanvasPoster,
  sizePoster,
} from '../ui/canvasPoster.ts';
import {covenantStats} from './covenants.ts';
import {planCost} from './costs.ts';
import {effectivePlanIcon, planSlotTier, type Plan} from './model.ts';
import {settings} from '../settings/index.ts';
import {canShareViaQr, stageRoundLabel} from './sharing.ts';

const BASE_WIDTH = 804;
const OUTER = 18;
const INNER = 26;
const OP_W = 82;
const OP_H = 100;
const OP_GAP_X = 7;
const OP_GAP_Y = 9;
const QR_MIN = 156;
const QR_MODULE = 2;

// 部分系统的 Canvas 字体缺少 Ⅰ–Ⅵ 字形，转成等价的拉丁字母后仍按罗马数字显示。
const POSTER_TIER_LABELS = TIER_LABELS.map((label) => label.normalize('NFKC'));
const FONT = '"Noto Sans SC","Microsoft YaHei",sans-serif';
const NUM_FONT = '"JetBrains Mono","DIN Alternate","Noto Sans SC",sans-serif';

const INK = '#13202c';
const INK2 = '#435464';
const INK3 = '#768796';
const LINE = '#dbe3ec';
const SURFACE_SUB = '#f5f8fb';
const DEFAULT_ACCENT = '#c87416';
const TEAL = '#0f766c';

function round(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(200, 116, 22, ${alpha})`;
}

/** 按最大像素宽度逐字折行 */
function wrapLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const lines: string[] = [];
  let line = '';
  for (const ch of trimmed) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function wrapParagraphs(
  ctx: CanvasRenderingContext2D,
  paragraphs: readonly string[],
  maxWidth: number,
): string[] {
  const out: string[] = [];
  for (const p of paragraphs) {
    out.push(...wrapLine(ctx, p, maxWidth));
  }
  return out;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

/** 完整显示干员名字：超宽时优先缩字号，仅极端长名再省略号截断 */
function drawSlotName(
  ctx: CanvasRenderingContext2D,
  name: string,
  cx: number,
  y: number,
  maxWidth: number,
): void {
  ctx.font = `600 12px ${FONT}`;
  if (ctx.measureText(name).width <= maxWidth) {
    ctx.fillText(name, cx, y);
    return;
  }
  ctx.font = `600 10.5px ${FONT}`;
  if (ctx.measureText(name).width <= maxWidth) {
    ctx.fillText(name, cx, y);
    return;
  }
  ctx.fillText(truncateText(ctx, name, maxWidth), cx, y);
}

function drawSectionHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  x: number,
  y: number,
  width: number,
  accent: string,
  rightHint?: string,
): void {
  ctx.fillStyle = accent;
  round(ctx, x, y + 2, 4, 14, 2);
  ctx.fill();

  ctx.fillStyle = INK;
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 10, y + 14);

  const titleW = ctx.measureText(title).width;
  let lineEnd = x + width;
  if (rightHint) {
    ctx.font = `500 11.5px ${FONT}`;
    ctx.fillStyle = INK3;
    ctx.textAlign = 'right';
    ctx.fillText(rightHint, x + width, y + 13.5);
    lineEnd = x + width - ctx.measureText(rightHint).width - 12;
    ctx.textAlign = 'left';
  }
  const lineStart = x + 10 + titleW + 10;
  if (lineEnd - lineStart > 24) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lineStart, y + 9.5);
    ctx.lineTo(lineEnd, y + 9.5);
    ctx.stroke();
  }
}

interface EquipChipLayout {
  opName: string;
  opAvatar: HTMLImageElement | null;
  eqName: string;
  eqIcon: HTMLImageElement | null;
  width: number;
  x: number;
  row: number;
}

interface NoteBlock {
  badge: string;
  lines: string[];
}

/** 绘制终盘和分段概览。可容纳的链接嵌入二维码，超长链接使用配套文件提示。 */
export async function planImage(
  plan: Plan,
  link: string,
): Promise<Blob | null> {
  return renderCanvasPoster((ctx) => drawPlanImage(ctx, plan, link));
}

async function drawPlanImage(
  ctx: CanvasRenderingContext2D,
  plan: Plan,
  link: string,
): Promise<Blob | null> {
  // Canvas 不能直接读取 var()，导出时取一次页面上的等阶色及白字角标底色。
  const theme = getComputedStyle(document.documentElement);
  const tierColors = new Map(
    TIERS.map((tier) => {
      const color = theme.getPropertyValue(`--t${tier}`).trim() || INK2;
      const badge = theme.getPropertyValue(`--t${tier}-label`).trim() || color;
      return [tier, {color, badge}] as const;
    }),
  );
  const stats = covenantStats(plan.ops, plan.layers);
  const activeStats = stats.filter((s) => s.active);
  const cost = planCost(plan.ops);
  const baseBuild = plan.base ? buildByName(plan.base) : undefined;

  const icon = effectivePlanIcon(plan);
  const primaryAccent = activeStats.length
    ? covenantTint(activeStats[0].name)
    : icon?.kind === 'covenant'
      ? covenantTint(icon.name)
      : DEFAULT_ACCENT;

  const qr = canShareViaQr(link)
    ? (await import('qrcode-generator')).default(0, 'M')
    : null;
  if (qr) {
    qr.addData(link, 'Byte');
    qr.make();
  }
  const QR = qr ? Math.max(QR_MIN, (qr.getModuleCount() + 8) * QR_MODULE) : 0;
  const QR_BOX_W = qr ? QR + 24 : 0;
  const QR_BOX_H = qr ? QR + 56 : 0;
  const fullText = qr ? '扫码导入完整方案' : '完整方案见配套分享码或 JSON 文件';

  const st = STRATEGY[plan.strategy];
  const cache = new Map<string, Promise<HTMLImageElement | null>>();
  const asset = (src: string): Promise<HTMLImageElement | null> => {
    if (!cache.has(src)) cache.set(src, loadPosterImage(src, 8000));
    return cache.get(src)!;
  };

  // 并行加载所有图标与头像，同一 URL 自动复用缓存
  const [images, eqImages, covImages, strategyImage, emblem] =
    await Promise.all([
      Promise.all(plan.ops.map((o) => asset(avatarSrc(o.name)))),
      Promise.all(
        plan.ops.map((o) =>
          Promise.all(o.eq.map((e) => asset(equipIconSrc(e)))),
        ),
      ),
      Promise.all(stats.map((s) => asset(covenantIconSrc(s.name)))),
      st ? asset(portraitSrc(st.name)) : Promise.resolve(null),
      icon ? asset(planIconSrc(icon)) : Promise.resolve(null),
    ]);

  const cellsOf = (s: (typeof stats)[number]): number =>
    Math.max(s.count, s.bonusNeed && !s.bonusElite ? s.bonusNeed : 0, s.need);
  const tagOf = (s: (typeof stats)[number]): string =>
    (s.broken
      ? '失效'
      : s.bonusActive
        ? '已强化'
        : s.active
          ? '已激活'
          : `差 ${s.next}`) +
    (plan.layers[s.name] ? ` · ${plan.layers[s.name]}层` : '');

  ctx.font = `600 11.5px ${FONT}`;
  const statWidth = Math.max(
    0,
    ...stats.map(
      (s) => 104 + cellsOf(s) * 23 + 12 + ctx.measureText(tagOf(s)).width + 18,
    ),
  );

  const W = Math.max(
    BASE_WIDTH,
    Math.ceil((OUTER + INNER) * 2 + statWidth + (qr ? 24 + QR_BOX_W : 0)),
  );
  const CARD_X = OUTER;
  const CARD_Y = OUTER;
  const CARD_W = W - OUTER * 2;
  const X0 = CARD_X + INNER;
  const CW = CARD_W - INNER * 2;

  /* ---------- 1. 预排计算各区块高度 ---------- */
  // 头部成型盟约胶囊排布
  ctx.font = `700 12px ${FONT}`;
  const heroCovPills: {
    name: string;
    label: string;
    color: string;
    bonus: boolean;
    icon: HTMLImageElement | null;
    w: number;
    x: number;
    row: number;
  }[] = [];
  let covCursorX = 0;
  let covRow = 0;
  stats.forEach((s, idx) => {
    if (!s.active) return;
    const label = `${s.name} ${s.count}/${s.need}`;
    const w =
      Math.ceil(ctx.measureText(label).width) + (covImages[idx] ? 34 : 18);
    if (covCursorX > 0 && covCursorX + w > CW) {
      covRow++;
      covCursorX = 0;
    }
    heroCovPills.push({
      name: s.name,
      label,
      color: covenantTint(s.name),
      bonus: s.bonusActive,
      icon: covImages[idx],
      w,
      x: covCursorX,
      row: covRow,
    });
    covCursorX += w + 7;
  });
  const tagline = baseBuild?.tagline?.trim() ?? '';
  const heroCovRows = heroCovPills.length ? covRow + 1 : 0;
  const HERO_H =
    24 +
    52 +
    (tagline ? 22 : 0) +
    (heroCovRows ? 12 + heroCovRows * 26 + (heroCovRows - 1) * 6 : 0) +
    18;

  // 阵容卡片排布
  const opCols = Math.max(1, Math.floor((CW + OP_GAP_X) / (OP_W + OP_GAP_X)));
  const opRows = Math.max(1, Math.ceil(Math.max(1, plan.ops.length) / opCols));
  const rosterGridH = plan.ops.length
    ? opRows * OP_H + (opRows - 1) * OP_GAP_Y
    : 46;

  // 过渡 / 备选行
  const altEntries = plan.ops.flatMap((slot) =>
    slot.alt.map((a) => {
      const tier = PLAN_OPERATOR[a]?.tier ?? 0;
      const label = isRetiredPlanOperator(a)
        ? '已离池'
        : isSelectablePlanOperator(a)
          ? '自选'
          : (POSTER_TIER_LABELS[tier] ?? tier);
      return `${a}(${label}) → 替 ${slot.name}`;
    }),
  );
  ctx.font = `12px ${FONT}`;
  const altLines = altEntries.length
    ? wrapParagraphs(
        ctx,
        [`过渡 / 备选：${altEntries.join('   ·   ')}`],
        CW - 24,
      )
    : [];
  const altBoxH = altLines.length ? 12 + altLines.length * 18 : 0;

  // 策略与配装胶囊排布
  const altStText = plan.strategyAlternates?.length
    ? `备选策略：${plan.strategyAlternates.join('、')}`
    : '';
  ctx.font = `12px ${FONT}`;
  const altStLines = altStText ? wrapLine(ctx, altStText, CW - 28) : [];
  let strategyEffectLines: string[] = [];
  if (st?.effect) {
    const plainFx = st.effect.replace(/<[^>]+>/g, '').trim();
    if (plainFx) {
      ctx.font = `12px ${FONT}`;
      strategyEffectLines = wrapLine(ctx, plainFx, CW - 76).slice(0, 2);
    }
  }

  const equipChips: EquipChipLayout[] = [];
  let eqCursorX = 0;
  let eqRow = 0;
  const eqMaxW = CW - 28;
  plan.ops.forEach((slot, opIdx) => {
    slot.eq.forEach((eqName, eqIdx) => {
      ctx.font = `600 12px ${FONT}`;
      const opW = ctx.measureText(slot.name).width;
      const eqW = ctx.measureText(eqName).width;
      const chipW = Math.min(eqMaxW, Math.ceil(26 + opW + 20 + 22 + eqW + 12));
      if (eqCursorX > 0 && eqCursorX + chipW > eqMaxW) {
        eqRow++;
        eqCursorX = 0;
      }
      equipChips.push({
        opName: slot.name,
        opAvatar: images[opIdx] ?? null,
        eqName,
        eqIcon: eqImages[opIdx]?.[eqIdx] ?? null,
        width: chipW,
        x: eqCursorX,
        row: eqRow,
      });
      eqCursorX += chipW + 8;
    });
  });
  const eqChipRows = equipChips.length ? eqRow + 1 : 0;
  const loadoutCardH =
    13 +
    (st ? Math.max(38, 22 + strategyEffectLines.length * 17) : 24) +
    (altStLines.length ? 6 + altStLines.length * 17 : 0) +
    (eqChipRows ? 16 + 18 + eqChipRows * 28 + (eqChipRows - 1) * 6 : 0) +
    13;

  // 运营与站位要点（带圆标序号）
  const rawNotes = plan.note
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  ctx.font = `13px ${FONT}`;
  const noteBlocks: NoteBlock[] = [];
  let totalNoteLines = 0;
  const MAX_NOTE_LINES = 8;
  let notesTruncated = false;
  for (let i = 0; i < rawNotes.length; i++) {
    const cleaned = rawNotes[i].replace(/^\d+[.、)\s]+/, '').trim();
    const wrapped = wrapLine(ctx, cleaned, CW - 48);
    if (!wrapped.length) continue;
    if (totalNoteLines + wrapped.length > MAX_NOTE_LINES) {
      const remain = MAX_NOTE_LINES - totalNoteLines;
      if (remain > 0) {
        const sliced = wrapped.slice(0, remain);
        sliced[sliced.length - 1] = truncateText(
          ctx,
          sliced[sliced.length - 1],
          CW - 70,
        );
        noteBlocks.push({badge: String(i + 1), lines: sliced});
        totalNoteLines += sliced.length;
      }
      notesTruncated = true;
      break;
    }
    noteBlocks.push({badge: String(i + 1), lines: wrapped});
    totalNoteLines += wrapped.length;
  }
  const notesCardH = noteBlocks.length
    ? 12 +
      totalNoteLines * 20 +
      noteBlocks.length * 5 +
      (notesTruncated ? 18 : 0) +
      8
    : 0;

  // 分阶段概览
  ctx.font = `12px ${FONT}`;
  const stages = plan.stages ?? [];
  const stageRows: {round: string; lines: string[]}[] = [];
  for (const stg of stages.slice(0, 4)) {
    const roundLabel = stageRoundLabel(stg.from, stg.to);
    const members = stg.ops
      .map((op) => {
        const status = isRetiredPlanOperator(op.name) ? '(已离池)' : '';
        return `${op.core ? '★' : ''}${op.name}${status}`;
      })
      .join('、');
    const summary =
      (members || '未选干员') +
      (stg.note.trim() ? `  ｜  ${stg.note.trim().split('\n')[0].trim()}` : '');
    stageRows.push({
      round: roundLabel,
      lines: wrapLine(ctx, summary, CW - 112).slice(0, 2),
    });
  }
  const stageCardH = stageRows.length
    ? 12 +
      stageRows.reduce(
        (acc, r) => acc + Math.max(22, r.lines.length * 18) + 6,
        0,
      ) +
      (stages.length > 4 ? 18 : 0) +
      6
    : 0;

  // 底部盟约矩阵与二维码区高度
  const covRowsCount = Math.max(1, stats.length);
  const covMatrixH = 26 + covRowsCount * 27;
  const bottomZoneH = Math.max(covMatrixH, qr ? QR_BOX_H : 0);

  const FOOTER_BAR_H = 34;

  // 汇总画布总高
  let contentH = HERO_H + 18;
  contentH += 24 + rosterGridH + (altBoxH ? 10 + altBoxH : 0) + 18; // 阵容区
  contentH += 24 + loadoutCardH + 18; // 策略与配装区
  if (notesCardH) contentH += 24 + notesCardH + 18; // 运营要点区
  if (stageCardH) contentH += 24 + stageCardH + 18; // 阶段路线区
  contentH += bottomZoneH + 14 + FOOTER_BAR_H;

  const H = OUTER * 2 + contentH;
  const posterScale = sizePoster(ctx, W, H);

  /* ---------- 2. 绘制外围战术底板与主卡片 ---------- */
  ctx.fillStyle = '#e8eef3';
  ctx.fillRect(0, 0, W, H);

  // 细腻战术坐标点阵底纹
  ctx.strokeStyle = 'rgba(19, 32, 44, 0.035)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < W; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 24; gy < H; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // 主卡片投影与白底圆角外框
  ctx.save();
  ctx.shadowColor = 'rgba(12, 24, 38, 0.10)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#ffffff';
  round(ctx, CARD_X, CARD_Y, CARD_W, contentH, 18);
  ctx.fill();
  ctx.restore();

  // 裁剪在主卡片圆角内绘制深色 Hero 横幅
  ctx.save();
  round(ctx, CARD_X, CARD_Y, CARD_W, contentH, 18);
  ctx.clip();

  /* ---------- 3. 绘制深色战术 Hero 横幅 ---------- */
  const heroGrad = ctx.createLinearGradient(
    CARD_X,
    CARD_Y,
    CARD_X + CARD_W,
    CARD_Y + HERO_H,
  );
  heroGrad.addColorStop(0, '#131c27');
  heroGrad.addColorStop(0.65, '#1a2634');
  heroGrad.addColorStop(1, '#1e2c3c');
  ctx.fillStyle = heroGrad;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, HERO_H);

  // 右侧主题色斜切战术光带
  ctx.fillStyle = hexAlpha(primaryAccent, 0.14);
  ctx.beginPath();
  ctx.moveTo(CARD_X + CARD_W - 250, CARD_Y);
  ctx.lineTo(CARD_X + CARD_W, CARD_Y);
  ctx.lineTo(CARD_X + CARD_W, CARD_Y + HERO_H);
  ctx.lineTo(CARD_X + CARD_W - 330, CARD_Y + HERO_H);
  ctx.closePath();
  ctx.fill();

  // 顶部 4px 主题高亮色条
  ctx.fillStyle = primaryAccent;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, 4);

  const heroTopY = CARD_Y + 22;
  let titleX = X0;

  // 流派徽章
  if (emblem) {
    ctx.save();
    round(ctx, X0, heroTopY, 48, 48, 11);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = hexAlpha(primaryAccent, 0.72);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    round(ctx, X0 + 1, heroTopY + 1, 46, 46, 10);
    ctx.clip();
    const targetSize = icon?.kind === 'covenant' ? 32 : 46;
    const s = Math.min(
      targetSize / emblem.naturalWidth,
      targetSize / emblem.naturalHeight,
    );
    const ew = emblem.naturalWidth * s;
    const eh = emblem.naturalHeight * s;
    ctx.drawImage(emblem, X0 + (48 - ew) / 2, heroTopY + (48 - eh) / 2, ew, eh);
    ctx.restore();
    titleX += 60;
  }

  // 右侧 HUD 造价统计舱
  const activeCount = plan.ops.filter(
    (slot) => !isRetiredPlanOperator(slot.name),
  ).length;
  const metrics = [
    {
      label: activeCount === plan.ops.length ? '成型人数' : '可用人数',
      value:
        activeCount === plan.ops.length
          ? `${activeCount}`
          : `${activeCount}/${plan.ops.length}`,
    },
    {label: '招募费用', value: `${cost.recruit}`},
    cost.elites
      ? {label: '精锐需求', value: `${cost.elites}`}
      : {label: '佩戴装备', value: `${cost.equipment}`},
  ];
  const hudW = 198;
  const hudH = 48;
  const hudX = CARD_X + CARD_W - INNER - hudW;
  round(ctx, hudX, heroTopY, hudW, hudH, 10);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const colW = hudW / metrics.length;
  metrics.forEach((m, idx) => {
    const mx = hudX + colW * idx + colW / 2;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.moveTo(hudX + colW * idx, heroTopY + 10);
      ctx.lineTo(hudX + colW * idx, heroTopY + hudH - 10);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 16px ${NUM_FONT}`;
    ctx.fillText(m.value, mx, heroTopY + 23);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.font = `500 10.5px ${FONT}`;
    ctx.fillText(m.label, mx, heroTopY + 40);
  });
  ctx.textAlign = 'left';

  // Kicker 与主标题
  const maxTitleW = hudX - titleX - 16;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText(
    `卫戍速查 · ${SEASON_META.title} · 战术流派档案`,
    titleX,
    heroTopY + 13,
  );

  const planTitle = plan.name || '未命名流派';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 25px ${FONT}`;
  if (ctx.measureText(planTitle).width > maxTitleW) {
    ctx.font = `700 21px ${FONT}`;
  }
  ctx.fillText(truncateText(ctx, planTitle, maxTitleW), titleX, heroTopY + 43);

  let heroCursorY = heroTopY + 54;
  if (tagline) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.font = `400 12.5px ${FONT}`;
    ctx.fillText(truncateText(ctx, tagline, CW), X0, heroCursorY + 14);
    heroCursorY += 22;
  }

  // Hero 底部成型盟约胶囊栏
  if (heroCovPills.length) {
    heroCursorY += 10;
    for (const pill of heroCovPills) {
      const px = X0 + pill.x;
      const py = heroCursorY + pill.row * 32;
      round(ctx, px, py, pill.w, 25, 12.5);
      ctx.fillStyle = pill.bonus ? pill.color : hexAlpha(pill.color, 0.24);
      ctx.fill();
      ctx.strokeStyle = pill.bonus
        ? 'rgba(255, 255, 255, 0.45)'
        : hexAlpha(pill.color, 0.72);
      ctx.lineWidth = 1;
      ctx.stroke();

      let tx = px + 9;
      if (pill.icon) {
        round(ctx, px + 5, py + 4.5, 16, 16, 4);
        ctx.fillStyle = pill.bonus ? 'rgba(0,0,0,0.2)' : pill.color;
        ctx.fill();
        ctx.drawImage(pill.icon, px + 6.5, py + 6, 13, 13);
        tx = px + 25;
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText(pill.label, tx, py + 17);
    }
  }

  ctx.restore(); // 结束主卡片裁剪

  // 主卡片外边框描边
  ctx.strokeStyle = '#d4dde6';
  ctx.lineWidth = 1;
  round(ctx, CARD_X, CARD_Y, CARD_W, contentH, 18);
  ctx.stroke();

  /* ---------- 4. 核心成型阵容区 ---------- */
  let y = CARD_Y + HERO_H + 18;
  drawSectionHeader(
    ctx,
    '核心成型阵容',
    X0,
    y,
    CW,
    primaryAccent,
    '★ 核心主 C  ·  右上精锐  ·  左下配装  ·  右下技能',
  );
  y += 24;

  if (!plan.ops.length) {
    round(ctx, X0, y, CW, 42, 10);
    ctx.fillStyle = SURFACE_SUB;
    ctx.fill();
    ctx.fillStyle = INK3;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('暂未配置成型阵容干员', X0 + 16, y + 26);
    y += 46;
  } else {
    plan.ops.forEach((slot, i) => {
      const col = i % opCols;
      const row = Math.floor(i / opCols);
      const cx = X0 + col * (OP_W + OP_GAP_X);
      const cy = y + row * (OP_H + OP_GAP_Y);
      const tier = planSlotTier(slot);
      const tierColor = tierColors.get(tier)?.color ?? INK2;

      // 干员迷你卡底框
      round(ctx, cx, cy, OP_W, OP_H, 10);
      ctx.fillStyle = slot.core ? '#fffaf2' : SURFACE_SUB;
      ctx.fill();
      ctx.strokeStyle = slot.core ? '#df8b24' : '#dde5ee';
      ctx.lineWidth = slot.core ? 1.5 : 1;
      ctx.stroke();

      // 头像框 (70×70)
      const avX = cx + 6;
      const avY = cy + 6;
      const avS = 70;
      round(ctx, avX, avY, avS, avS, 8);
      ctx.fillStyle = tierColor;
      ctx.fill();

      const img = images[i];
      if (img) {
        ctx.save();
        round(ctx, avX, avY, avS, avS, 8);
        ctx.clip();
        ctx.drawImage(img, avX, avY, avS, avS);
        // 底部等阶色带
        ctx.fillStyle = tierColor;
        ctx.fillRect(avX, avY + avS - 3, avS, 3);
        ctx.restore();
      }

      if (isRetiredPlanOperator(slot.name)) {
        ctx.fillStyle = 'rgba(32, 18, 18, 0.84)';
        ctx.fillRect(avX, avY + 25, avS, 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 10.5px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('已离开固定池', avX + avS / 2, avY + 39);
        ctx.textAlign = 'left';
      }

      // 左上角等阶角标与核心星标
      ctx.fillStyle = tierColors.get(tier)?.badge ?? tierColor;
      round(ctx, avX + 2, avY + 2, 20, 15, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 10.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(POSTER_TIER_LABELS[tier] ?? '', avX + 12, avY + 13);
      if (slot.core) {
        ctx.fillStyle = '#d97a10';
        round(ctx, avX + 23, avY + 2, 15, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 10.5px ${FONT}`;
        ctx.fillText('★', avX + 30.5, avY + 13.2);
      }
      ctx.textAlign = 'left';

      // 右上角精锐标签
      if (slot.elite) {
        ctx.fillStyle = '#d97a10';
        round(ctx, avX + avS - 28, avY + 2, 26, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 9.5px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('精锐', avX + avS - 15, avY + 12.8);
        ctx.textAlign = 'left';
      }

      // 左下角装备小图标
      eqImages[i].forEach((eqImg, k) => {
        if (!eqImg || k >= 3) return;
        const ex = avX + 2 + k * 21;
        const ey = avY + avS - 23;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        round(ctx, ex, ey, 20, 20, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(19, 32, 44, 0.16)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.drawImage(eqImg, ex + 1.5, ey + 1.5, 17, 17);
      });

      // 右下角推荐/指定技能序号（仅多技能现役干员展示）
      const resolvedSkill =
        !isRetiredPlanOperator(slot.name) &&
        (Boolean(slot.skill) || settings.showSkillRecommendations)
          ? resolveOperatorSkill(slot.name, {
              slotSkill: slot.skill,
              buildName: plan.base,
            })
          : undefined;
      if (resolvedSkill && resolvedSkill.profile.skills.length > 1) {
        ctx.fillStyle = resolvedSkill.isOverride
          ? 'rgba(15, 118, 108, 0.92)'
          : 'rgba(15, 23, 32, 0.78)';
        round(ctx, avX + avS - 24, avY + avS - 17, 22, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 9.5px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(
          `${resolvedSkill.meta.index}技`,
          avX + avS - 13,
          avY + avS - 6.2,
        );
        ctx.textAlign = 'left';
      }

      // 干员姓名
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      drawSlotName(ctx, slot.name, cx + OP_W / 2, cy + 92, OP_W - 8);
      ctx.textAlign = 'left';
    });
    y += rosterGridH;
  }

  // 过渡 / 备选提示条
  if (altLines.length) {
    y += 10;
    round(ctx, X0, y, CW, altBoxH, 8);
    ctx.fillStyle = '#f2f7f6';
    ctx.fill();
    ctx.fillStyle = TEAL;
    round(ctx, X0, y, 3.5, altBoxH, [8, 0, 0, 8]);
    ctx.fill();
    ctx.fillStyle = INK2;
    ctx.font = `12px ${FONT}`;
    altLines.forEach((line, idx) => {
      ctx.fillText(line, X0 + 12, y + 19 + idx * 18);
    });
    y += altBoxH;
  }

  y += 18;

  /* ---------- 5. 推荐策略与核心配装区 ---------- */
  drawSectionHeader(ctx, '推荐策略与配装分配', X0, y, CW, primaryAccent);
  y += 24;

  round(ctx, X0, y, CW, loadoutCardH, 12);
  ctx.fillStyle = SURFACE_SUB;
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();

  let ly = y + 13;
  const lx = X0 + 14;
  if (st) {
    // 策略圆形头像
    ctx.save();
    round(ctx, lx, ly, 36, 36, 18);
    ctx.fillStyle = '#142628';
    ctx.fill();
    if (strategyImage) {
      ctx.clip();
      ctx.drawImage(strategyImage, lx, ly, 36, 36);
    }
    ctx.restore();
    ctx.strokeStyle = hexAlpha(TEAL, 0.5);
    ctx.lineWidth = 1.5;
    round(ctx, lx, ly, 36, 36, 18);
    ctx.stroke();

    const stTitle = `首选策略 · ${st.name}`;
    ctx.fillStyle = INK;
    ctx.font = `700 13.5px ${FONT}`;
    ctx.fillText(stTitle, lx + 46, ly + 15);

    const stTitleW = ctx.measureText(stTitle).width;
    const skillLabel = st.skill;
    ctx.font = `600 11px ${FONT}`;
    const skillW = ctx.measureText(skillLabel).width + 14;
    round(ctx, lx + 46 + stTitleW + 8, ly + 2, skillW, 18, 9);
    ctx.fillStyle = hexAlpha(TEAL, 0.12);
    ctx.fill();
    ctx.fillStyle = TEAL;
    ctx.fillText(skillLabel, lx + 46 + stTitleW + 15, ly + 15);

    if (strategyEffectLines.length) {
      ctx.fillStyle = INK2;
      ctx.font = `12px ${FONT}`;
      strategyEffectLines.forEach((line, idx) => {
        ctx.fillText(line, lx + 46, ly + 33 + idx * 17);
      });
    }
    ly += Math.max(38, 22 + strategyEffectLines.length * 17);
  } else {
    ctx.fillStyle = INK3;
    ctx.font = `12.5px ${FONT}`;
    ctx.fillText('首选策略 · 未指定', lx, ly + 17);
    ly += 24;
  }

  if (altStLines.length) {
    ly += 6;
    ctx.fillStyle = INK2;
    ctx.font = `12px ${FONT}`;
    altStLines.forEach((line, idx) => {
      ctx.fillText(line, lx, ly + 13 + idx * 17);
    });
    ly += altStLines.length * 17;
  }

  // 图文配装胶囊
  if (equipChips.length) {
    ly += 8;
    ctx.strokeStyle = '#dde5ee';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(X0 + CW - 14, ly);
    ctx.stroke();
    ctx.setLineDash([]);
    ly += 8;

    ctx.fillStyle = INK3;
    ctx.font = `600 11.5px ${FONT}`;
    ctx.fillText('干员专属配装：', lx, ly + 12);
    ly += 18;

    for (const chip of equipChips) {
      const cx = lx + chip.x;
      const cy = ly + chip.row * 34;
      round(ctx, cx, cy, chip.width, 28, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#d5dfe9';
      ctx.lineWidth = 1;
      ctx.stroke();

      let curX = cx + 5;
      if (chip.opAvatar) {
        ctx.save();
        round(ctx, curX, cy + 4, 20, 20, 4);
        ctx.clip();
        ctx.drawImage(chip.opAvatar, curX, cy + 4, 20, 20);
        ctx.restore();
        curX += 24;
      } else {
        curX += 4;
      }

      ctx.fillStyle = INK;
      ctx.font = `600 12px ${FONT}`;
      ctx.fillText(chip.opName, curX, cy + 18.5);
      curX += ctx.measureText(chip.opName).width + 5;

      ctx.fillStyle = INK3;
      ctx.font = `12px ${FONT}`;
      ctx.fillText('→', curX, cy + 18.5);
      curX += 16;

      if (chip.eqIcon) {
        round(ctx, curX, cy + 4, 20, 20, 4);
        ctx.fillStyle = '#2d3a46';
        ctx.fill();
        ctx.drawImage(chip.eqIcon, curX + 1, cy + 5, 18, 18);
        curX += 24;
      }

      ctx.fillStyle = TEAL;
      ctx.font = `600 12px ${FONT}`;
      const remainW = Math.max(24, cx + chip.width - curX - 6);
      ctx.fillText(truncateText(ctx, chip.eqName, remainW), curX, cy + 18.5);
    }
  }

  y += loadoutCardH + 18;

  /* ---------- 6. 运营与站位要点区 ---------- */
  if (noteBlocks.length) {
    drawSectionHeader(ctx, '运营与站位要点', X0, y, CW, primaryAccent);
    y += 24;

    round(ctx, X0, y, CW, notesCardH, 11);
    ctx.fillStyle = '#fafbfc';
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = primaryAccent;
    round(ctx, X0, y, 4, notesCardH, [11, 0, 0, 11]);
    ctx.fill();

    let ny = y + 12;
    for (const block of noteBlocks) {
      // 圆形序号徽章
      round(ctx, X0 + 13, ny + 1, 18, 18, 9);
      ctx.fillStyle = primaryAccent;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 11px ${NUM_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(block.badge, X0 + 22, ny + 14);
      ctx.textAlign = 'left';

      ctx.fillStyle = INK;
      ctx.font = `13px ${FONT}`;
      block.lines.forEach((line, idx) => {
        ctx.fillText(line, X0 + 38, ny + 14.5 + idx * 20);
      });
      ny += block.lines.length * 20 + 5;
    }

    if (notesTruncated) {
      ctx.fillStyle = INK3;
      ctx.font = `11.5px ${FONT}`;
      ctx.fillText(`完整运营细节请${fullText}`, X0 + 38, ny + 12);
    }
    y += notesCardH + 18;
  }

  /* ---------- 7. 分阶段过渡概览区（含阶段方案时显示） ---------- */
  if (stageRows.length) {
    drawSectionHeader(ctx, '分阶段过渡路线', X0, y, CW, primaryAccent);
    y += 24;

    round(ctx, X0, y, CW, stageCardH, 11);
    ctx.fillStyle = SURFACE_SUB;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    let sy = y + 12;
    for (const row of stageRows) {
      round(ctx, X0 + 12, sy + 1, 84, 20, 6);
      ctx.fillStyle = hexAlpha(TEAL, 0.12);
      ctx.fill();
      ctx.fillStyle = TEAL;
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(row.round, X0 + 54, sy + 15);
      ctx.textAlign = 'left';

      ctx.fillStyle = INK;
      ctx.font = `12px ${FONT}`;
      row.lines.forEach((line, idx) => {
        ctx.fillText(line, X0 + 104, sy + 15 + idx * 18);
      });
      sy += Math.max(22, row.lines.length * 18) + 6;
    }
    if (stages.length > 4) {
      ctx.fillStyle = INK3;
      ctx.font = `11.5px ${FONT}`;
      ctx.fillText(
        `另有 ${stages.length - 4} 个阶段 · ${fullText}`,
        X0 + 12,
        sy + 12,
      );
    }
    y += stageCardH + 18;
  }

  /* ---------- 8. 底部盟约成型矩阵与高清二维码卡 ---------- */
  const bottomStartY = y;
  const covColW = qr ? CW - QR_BOX_W - 22 : CW;
  drawSectionHeader(ctx, '盟约成型进度', X0, y, covColW, primaryAccent);
  let cy = y + 26;

  stats.forEach((s, idx) => {
    const c = covenantTint(s.name);
    const covIcon = covImages[idx];
    ctx.globalAlpha = s.active ? 1 : 0.52;

    if (covIcon) {
      ctx.fillStyle = c;
      round(ctx, X0, cy, 20, 20, 5);
      ctx.fill();
      ctx.drawImage(covIcon, X0 + 2.5, cy + 2.5, 15, 15);
    }

    ctx.fillStyle = c;
    ctx.font = `700 13.5px ${FONT}`;
    ctx.fillText(s.name, covIcon ? X0 + 26 : X0, cy + 15);

    const cells = cellsOf(s);
    for (let k = 0; k < cells; k++) {
      const px = X0 + 102 + k * 23;
      ctx.fillStyle = k < s.count ? c : '#e2e9ef';
      round(ctx, px, cy + 3, 19, 13, 3.5);
      ctx.fill();
      if (k + 1 === s.need || (s.bonusNeed && k + 1 === s.bonusNeed)) {
        ctx.fillStyle = INK;
        ctx.fillRect(px + 20, cy + 1, 2, 17);
      }
    }

    const tag = tagOf(s);
    const tx = X0 + 102 + cells * 23 + 10;
    ctx.font = `600 11.5px ${FONT}`;
    const tw = ctx.measureText(tag).width + 12;
    round(ctx, tx, cy + 1.5, tw, 17, 8.5);
    ctx.fillStyle = s.active ? hexAlpha(c, 0.13) : '#edf1f5';
    ctx.fill();
    ctx.fillStyle = s.active ? c : INK3;
    ctx.fillText(tag, tx + 6, cy + 14);

    ctx.globalAlpha = 1;
    cy += 27;
  });

  if (!stats.length) {
    ctx.fillStyle = INK3;
    ctx.font = `12.5px ${FONT}`;
    ctx.fillText('暂无盟约统计', X0, cy + 14);
  }

  // 右侧独立扫码卡片
  if (qr) {
    const boxX = X0 + CW - QR_BOX_W;
    const boxY = bottomStartY;
    round(ctx, boxX, boxY, QR_BOX_W, QR_BOX_H, 12);
    ctx.fillStyle = SURFACE_SUB;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    const qx = boxX + 12;
    const qy = boxY + 10;
    round(ctx, qx, qy, QR, QR, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e1e8ef';
    ctx.stroke();

    // 物理像素整数网格绘制二维码模块，保证微信/相机识别率
    const n = qr.getModuleCount();
    const left = Math.ceil(qx * posterScale);
    const top = Math.ceil(qy * posterScale);
    const width = Math.floor((qx + QR) * posterScale) - left;
    const height = Math.floor((qy + QR) * posterScale) - top;
    const modulePixels = Math.floor(Math.min(width, height) / (n + 6));
    if (modulePixels > 0) {
      const rx = left + Math.floor((width - modulePixels * n) / 2);
      const ry = top + Math.floor((height - modulePixels * n) / 2);
      ctx.save();
      ctx.resetTransform();
      ctx.fillStyle = INK;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(
              rx + c * modulePixels,
              ry + r * modulePixels,
              modulePixels,
              modulePixels,
            );
          }
        }
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = `700 12.5px ${FONT}`;
    ctx.fillText(
      modulePixels > 0 ? '扫码一键导入阵容' : '请使用配套分享码',
      boxX + QR_BOX_W / 2,
      qy + QR + 19,
    );
    ctx.fillStyle = primaryAccent;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('卫戍速查 · 规程', boxX + QR_BOX_W / 2, qy + QR + 35);
    ctx.textAlign = 'left';
  }

  /* ---------- 9. 底部版权与来源水印栏 ---------- */
  const footY = CARD_Y + contentH - FOOTER_BAR_H;
  ctx.strokeStyle = '#e6edf3';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(X0, footY);
  ctx.lineTo(X0 + CW, footY);
  ctx.stroke();

  ctx.fillStyle = INK3;
  ctx.font = `500 11.5px ${FONT}`;
  ctx.fillText(
    qr
      ? '卫戍速查 · 明日方舟卫戍协议对局速查与配队工具'
      : `卫戍速查 · ${fullText}`,
    X0,
    footY + 21,
  );
  const now = new Date();
  const dateStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  ctx.textAlign = 'right';
  ctx.font = `500 11.5px ${NUM_FONT}`;
  ctx.fillText(dateStr, X0 + CW, footY + 21);
  ctx.textAlign = 'left';

  return posterPng(ctx.canvas);
}
