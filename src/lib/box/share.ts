/**
 * Box 跨端离线同步编解码（短码 WB... 与链接 #b=...）：
 * - 按稳定槽位表对本季可持有干员的 6 种状态进行 3-bit 位流打包；
 * - 自动在「稀疏列表 / 稠密位图」与「原始 / raw DEFLATE」间选最短结果；
 * - 附带 8-bit 校验字节，损坏或截断的短码直接返回 null。
 */
import {SHORT_CODE_MARKER} from './shareInput.ts';
export {isBoxShareInput} from './shareInput.ts';
import {deflateSync, inflateSync} from 'fflate';
import {
  LEGACY_SEASON_ID,
  PLAN_OPERATOR,
  SEASON_META,
  isRetiredPlanOperator,
} from '../../../data/index.ts';
import {
  BitReader,
  BitWriter,
  fromBase64Url,
  toBase64Url,
} from '../shareBits.ts';
import {
  BOX_RANK_BORROWED,
  OWNABLE_OPERATORS,
  boxRankOf,
  isBorrowableAvatar,
  isBorrowableSixStar,
  type OperatorBox,
} from './model.ts';

export const BOX_CODE_PREFIX = 'WB';
const {version: FORMAT_VERSION, operatorIds: BOX_SLOT_IDS} =
  SEASON_META.boxShare;
const MAX_SLOT_COUNT = 511;
const SEASON_FLAG = 4;
// 未标记的 WB 永久归 S1。其他赛季使用保留位并把长度及赛季 ID 放进原校验字节覆盖的包头。
const scoped = SEASON_META.id !== LEGACY_SEASON_ID;
const seasonBytes = scoped
  ? new TextEncoder().encode(SEASON_META.id)
  : new Uint8Array();
const prefixSize = scoped ? 1 + seasonBytes.length : 0;
const validFormat =
  Number.isInteger(FORMAT_VERSION) &&
  FORMAT_VERSION >= 1 &&
  FORMAT_VERSION <= 15 &&
  BOX_SLOT_IDS.length <= MAX_SLOT_COUNT &&
  new Set(BOX_SLOT_IDS).size === BOX_SLOT_IDS.length &&
  BOX_SLOT_IDS.every((id) => Number.isSafeInteger(id) && id > 0) &&
  /^[A-Za-z0-9_-]{1,255}$/.test(SEASON_META.id);
const MAX_DECODED_BYTES = 512;
const COMPRESSION = {level: 9, mem: 4} as const;

const charIdOf = (avatar: string): number =>
  Number(avatar.match(/^char_(\d+)_/)?.[1] ?? 0);

// 旧码使用稳定槽位。保留历史身份和当时的借用规则，现役身份优先。
const retired = Object.values(PLAN_OPERATOR).filter(
  (op) => op.stars > 0 && isRetiredPlanOperator(op.name),
);
const slotOwners = new Map(
  [...retired, ...OWNABLE_OPERATORS].map((op) => [
    charIdOf(op.avatar),
    op.avatar,
  ]),
);
const retiredBorrowable = new Set(
  retired.filter(isBorrowableSixStar).map((op) => op.avatar),
);
function canBorrowSlot(avatar: string): boolean {
  return isBorrowableAvatar(avatar) || retiredBorrowable.has(avatar);
}
const BOX_SLOT_AVATARS = BOX_SLOT_IDS.map((id) => slotOwners.get(id));
// 下标是线上格式的 3-bit 码值；6、7 保留。
const WIRE_RANKS = [-1, 0, 1, 2, 3, BOX_RANK_BORROWED] as const;

function checksum8(bytes: Uint8Array): number {
  let h = 0x5a;
  for (const byte of bytes) {
    h = ((h ^ byte) * 33) & 0xff;
  }
  return h;
}

function buildDensePayload(codes: readonly number[]): Uint8Array {
  const writer = new BitWriter();
  writer.write(codes.length, 9);
  for (const code of codes) writer.write(code, 3);
  return writer.finish();
}

function buildSparsePayload(codes: readonly number[]): Uint8Array {
  const writer = new BitWriter();
  writer.write(
    codes.reduce((n, code) => n + Number(code !== 0), 0),
    9,
  );
  for (const [index, code] of codes.entries()) {
    if (!code) continue;
    writer.write(index, 9);
    writer.write(code, 3);
  }
  return writer.finish();
}

/** 将当前赛季 Box 编码为紧凑短码（前缀 WB）。 */
export function encodeBox(box: Readonly<OperatorBox>): string {
  if (!validFormat)
    throw new Error('本赛季 Box 同步码版本或槽位表超出协议范围。');
  const codes = BOX_SLOT_AVATARS.map((avatar) => {
    if (!avatar) return 0;
    const rank = boxRankOf(box, avatar);
    if (rank === BOX_RANK_BORROWED && !canBorrowSlot(avatar)) return 0;
    return WIRE_RANKS.indexOf(rank);
  });
  const candidates: {mode: 0 | 1; raw: Uint8Array}[] = [
    {mode: 0, raw: buildDensePayload(codes)},
    {mode: 1, raw: buildSparsePayload(codes)},
  ];

  let body = candidates[0].raw;
  let flags = 0;
  for (const {mode, raw} of candidates) {
    if (raw.length > MAX_DECODED_BYTES) continue;
    const compressed = deflateSync(raw, COMPRESSION);
    const deflated = compressed.length < raw.length;
    const shortest = deflated ? compressed : raw;
    if (shortest.length < body.length) {
      body = shortest;
      flags = (mode << 1) | Number(deflated);
    }
  }
  const packet = new Uint8Array(prefixSize + body.length + 2);
  packet[0] = (FORMAT_VERSION << 4) | (scoped ? SEASON_FLAG : 0) | flags;
  if (scoped) {
    packet[1] = seasonBytes.length;
    packet.set(seasonBytes, 2);
  }
  packet.set(body, 1 + prefixSize);
  packet[packet.length - 1] = checksum8(packet.subarray(0, -1));
  return BOX_CODE_PREFIX + toBase64Url(packet);
}

/** 提取并解码 WB 短码或 #b= 链接；无效、篡改或截断返回 null。 */
export function decodeBox(input: string): OperatorBox | null {
  if (!validFormat || !input || input.length > 4096) return null;
  const marker = input.includes('#b=') ? /#b=/ : SHORT_CODE_MARKER;
  const match = marker.exec(input);
  if (!match) return null;
  const token = input
    .slice(match.index + match[0].length)
    .match(/^([A-Za-z0-9_-]+)(?=$|[\s，。；！？）】])/u)?.[1];
  if (!token) return null;

  const packet = fromBase64Url(token);
  if (!packet || packet.length < 3 + prefixSize) return null;
  const expectedChecksum = packet[packet.length - 1];
  if (checksum8(packet.subarray(0, packet.length - 1)) !== expectedChecksum) {
    return null;
  }

  const header = packet[0];
  const version = header >> 4;
  if (
    version !== FORMAT_VERSION ||
    header & 8 ||
    !!(header & SEASON_FLAG) !== scoped
  )
    return null;
  if (
    scoped &&
    (packet[1] !== seasonBytes.length ||
      !seasonBytes.every((byte, i) => packet[i + 2] === byte))
  )
    return null;
  const mode = (header >> 1) & 1;
  const deflated = (header & 1) === 1;
  const body = packet.subarray(1 + prefixSize, packet.length - 1);

  let payload: Uint8Array;
  try {
    // 多留一字节检测溢出，即使短码损坏也不会按输入请求分配任意大小的缓冲区。
    payload = deflated
      ? inflateSync(body, {out: new Uint8Array(MAX_DECODED_BYTES + 1)})
      : body;
  } catch {
    return null;
  }
  if (payload.length > MAX_DECODED_BYTES) return null;

  try {
    const reader = new BitReader(payload);
    const result: OperatorBox = {};
    const count = reader.read(9);
    if (count > BOX_SLOT_AVATARS.length) return null;
    let previousIndex = -1;
    for (let i = 0; i < count; i++) {
      const index = mode === 0 ? i : reader.read(9);
      const rank = WIRE_RANKS[reader.read(3)];
      if (
        index >= BOX_SLOT_AVATARS.length ||
        index <= previousIndex ||
        rank === undefined
      )
        return null;
      previousIndex = index;
      if (rank === -1) {
        if (mode === 1) return null;
        continue;
      }
      const avatar = BOX_SLOT_AVATARS[index];
      if (!avatar || (rank === BOX_RANK_BORROWED && !canBorrowSlot(avatar)))
        return null;
      result[avatar] = rank;
    }
    reader.finish();
    return result;
  } catch {
    return null;
  }
}

/** 构造可供手机扫码直接打开导入的离线同步链接（/#b=<payload>）。 */
export function boxShareUrl(code: string): string {
  const payload = code.startsWith(BOX_CODE_PREFIX)
    ? code.slice(BOX_CODE_PREFIX.length)
    : code;
  const origin =
    typeof location !== 'undefined' &&
    location.origin &&
    location.origin !== 'null'
      ? location.origin
      : '';
  return `${origin}/#b=${payload}`;
}

/** 按需生成同步链接的矢量二维码 SVG，不拖慢首屏加载。 */
export async function renderBoxQrSvg(url: string): Promise<string> {
  const {default: qrcode} = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 4;
  const size = count + quiet * 2;
  const cells: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        cells.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Box 跨端同步二维码"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${cells.join('')}" fill="#122220"/></svg>`;
}

/** 将同步链接转为可直接放进 <img> 的 SVG Data URL，高清无锯齿。 */
export async function renderBoxQrDataUrl(url: string): Promise<string> {
  const svg = await renderBoxQrSvg(url);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
