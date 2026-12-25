const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

const bytesToBinaryString = (bytes: Uint8Array) => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return binary;
};

const binaryStringToBytes = (binary: string) => {
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index) & 0xff;
  }
  return bytes;
};

export const encodeUtf8ToBase64 = (value: string) => {
  return btoa(bytesToBinaryString(textEncoder.encode(value)));
};

export const decodeBase64ToUtf8 = (value: string) => {
  return textDecoder.decode(binaryStringToBytes(atob(value)));
};

export const encodeBytesToBase64 = (bytes: Uint8Array) => {
  return btoa(bytesToBinaryString(bytes));
};

export const decodeBase64ToBytes = (value: string) => {
  return binaryStringToBytes(atob(value));
};

const looksLikeMojibake = (value: string) =>
  /Ã.|Â.|æ.|å.|ä.|é.|è.|ç.|ð.|þ.|Ã|Â|æ|å|ä|é|è|ç/.test(value);

const repairMojibakeText = (value: string) => {
  if (!value || !looksLikeMojibake(value)) return value;

  try {
    const repaired = textDecoder.decode(binaryStringToBytes(value));
    if (repaired && repaired !== value && !looksLikeMojibake(repaired)) {
      return repaired;
    }
  } catch {
    // Keep original text when repair fails.
  }

  return value;
};

export const repairBackupValue = <T,>(value: T): T => {
  if (typeof value === 'string') {
    return repairMojibakeText(value) as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => repairBackupValue(item)) as T;
  }

  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      next[key] = repairBackupValue(nested);
    }
    return next as T;
  }

  return value;
};
