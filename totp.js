const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(secret) {
    const clean = String(secret).toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
    let bits = 0;
    let value = 0;
    const bytes = [];
    for (const char of clean) {
        const index = ALPHABET.indexOf(char);
        if (index < 0) throw new Error("base32");
        value = (value << 5) | index;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((value >>> bits) & 0xff);
        }
    }
    return new Uint8Array(bytes);
}

export async function totp(secret, unixSeconds) {
    const key = await globalThis.crypto.subtle.importKey(
        "raw",
        base32Decode(secret),
        { name: "HMAC", hash: "SHA-1" },
        false,
        ["sign"],
    );
    const counter = Math.floor(Number(unixSeconds) / 30);
    const buffer = new ArrayBuffer(8);
    const view = new DataView(buffer);
    view.setUint32(0, Math.floor(counter / 2 ** 32));
    view.setUint32(4, counter >>> 0);
    const mac = new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", key, buffer));
    const offset = mac[mac.length - 1] & 0x0f;
    const binary = ((mac[offset] & 0x7f) << 24)
        | (mac[offset + 1] << 16)
        | (mac[offset + 2] << 8)
        | mac[offset + 3];
    return String(binary % 1_000_000).padStart(6, "0");
}
