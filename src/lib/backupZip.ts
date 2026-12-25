/**
 * Minimal ZIP writer/reader (stored entries, no compression) used for backup
 * archives. Images are already compressed JPEGs, so storing them raw avoids the
 * ~33% base64 overhead of the old JSON backup without paying for deflate.
 */

export type ZipEntry = {
  name: string;
  data: Uint8Array;
};

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const FLAG_UTF8 = 0x0800;
const VERSION = 20;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

export const isZipArchive = (bytes: Uint8Array) =>
  bytes.length >= 4 &&
  bytes[0] === 0x50 &&
  bytes[1] === 0x4b &&
  bytes[2] === 0x03 &&
  bytes[3] === 0x04;

export const createZip = (entries: ZipEntry[]): Uint8Array => {
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const prepared = entries.map((entry) => ({
    nameBytes: encoder.encode(entry.name),
    data: entry.data,
    crc: crc32(entry.data),
  }));

  const localSize = prepared.reduce((sum, item) => sum + 30 + item.nameBytes.length + item.data.length, 0);
  const centralSize = prepared.reduce((sum, item) => sum + 46 + item.nameBytes.length, 0);
  const output = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(output.buffer);
  const offsets: number[] = [];

  let cursor = 0;
  for (const item of prepared) {
    offsets.push(cursor);
    view.setUint32(cursor, LOCAL_SIG, true);
    view.setUint16(cursor + 4, VERSION, true);
    view.setUint16(cursor + 6, FLAG_UTF8, true);
    view.setUint16(cursor + 8, 0, true); // stored
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.data.length, true);
    view.setUint32(cursor + 22, item.data.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    output.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    output.set(item.data, cursor);
    cursor += item.data.length;
  }

  const centralOffset = cursor;
  prepared.forEach((item, index) => {
    view.setUint32(cursor, CENTRAL_SIG, true);
    view.setUint16(cursor + 4, VERSION, true);
    view.setUint16(cursor + 6, VERSION, true);
    view.setUint16(cursor + 8, FLAG_UTF8, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.data.length, true);
    view.setUint32(cursor + 24, item.data.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, offsets[index], true);
    cursor += 46;
    output.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  });

  view.setUint32(cursor, EOCD_SIG, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralSize, true);
  view.setUint32(cursor + 16, centralOffset, true);
  view.setUint16(cursor + 20, 0, true);

  return output;
};

export const readZip = (bytes: Uint8Array): ZipEntry[] => {
  if (!isZipArchive(bytes)) throw new Error('不是有效的 zip 文件');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let eocd = -1;
  const minEocd = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= minEocd; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip 文件缺少目录');

  const count = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];

  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== CENTRAL_SIG) {
      throw new Error('zip 目录损坏');
    }
    const method = view.getUint16(cursor + 10, true);
    const compSize = view.getUint32(cursor + 20, true);
    const uncompSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (method !== 0) throw new Error('不支持的压缩方式');
    if (compSize !== uncompSize) throw new Error('zip 条目大小不一致');
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== LOCAL_SIG) {
      throw new Error('zip 文件头损坏');
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compSize > bytes.length) throw new Error('zip 数据不完整');
    entries.push({ name, data: bytes.subarray(dataStart, dataStart + compSize) });
  }

  return entries;
};
