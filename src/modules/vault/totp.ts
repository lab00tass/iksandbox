const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(secret: string): Uint8Array | null {
  const cleaned = secret.toUpperCase().replace(/[\s=-]/g, '');
  if (!cleaned) return null;

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return bytes.length > 0 ? new Uint8Array(bytes) : null;
}

export function getTotpSecondsRemaining(periodSeconds = 30): number {
  const nowSec = Math.floor(Date.now() / 1000);
  return periodSeconds - (nowSec % periodSeconds);
}

export async function generateTotpCode(
  rawSecret: string,
  periodSeconds = 30,
  digits = 6
): Promise<string | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  const keyBytes = decodeBase32(rawSecret);
  if (!keyBytes) return null;

  const counter = Math.floor(Date.now() / 1000 / periodSeconds);
  const counterBytes = new Uint8Array(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }

  try {
    const keyBuffer = keyBytes.buffer.slice(
      keyBytes.byteOffset,
      keyBytes.byteOffset + keyBytes.byteLength
    ) as ArrayBuffer;
    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      keyBuffer,
      {name: 'HMAC', hash: 'SHA-1'},
      false,
      ['sign']
    );
    const sigBuffer = await window.crypto.subtle.sign('HMAC', cryptoKey, counterBytes);
    const sig = new Uint8Array(sigBuffer);
    const offset = sig[sig.length - 1] & 0x0f;
    const binary =
      ((sig[offset] & 0x7f) << 24) |
      ((sig[offset + 1] & 0xff) << 16) |
      ((sig[offset + 2] & 0xff) << 8) |
      (sig[offset + 3] & 0xff);
    const otp = binary % Math.pow(10, digits);
    return otp.toString().padStart(digits, '0');
  } catch {
    return null;
  }
}
