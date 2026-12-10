/**
 * Htet Studio — Zero-Knowledge Client-Side Encrypted Private Research Vault
 * Uses WebCrypto PBKDF2-HMAC-SHA256 (600,000 iterations) + AES-256-GCM.
 * Plaintext notes, sources, and attachments NEVER leave the browser unencrypted.
 */
(() => {
  'use strict';

  const KDF_ITERATIONS = 600000;
  const FILE_MAGIC = new Uint8Array([0x48, 0x54, 0x45, 0x56]); // 'HTEV'
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function bufToB64u(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function b64uToBytes(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const bin = atob((String(str) + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(passphrase, saltBytes) {
    if (!passphrase || passphrase.length < 8) {
      throw new Error('Vault passphrase သည် အနည်းဆုံး ၈ လုံး ရှိရပါမည်။');
    }
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: KDF_ITERATIONS, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptJsonRecord(obj, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const plain = enc.encode(JSON.stringify(obj));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    return {
      salt: bufToB64u(salt),
      iv: bufToB64u(iv),
      ciphertext: bufToB64u(cipherBuf)
    };
  }

  async function decryptJsonRecord(record, passphrase) {
    if (!record?.salt || !record?.iv || !record?.ciphertext) {
      throw new Error('Invalid encrypted vault record');
    }
    const salt = b64uToBytes(record.salt);
    const iv = b64uToBytes(record.iv);
    const cipherBytes = b64uToBytes(record.ciphertext);
    const key = await deriveAesKey(passphrase, salt);
    try {
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
      return JSON.parse(dec.decode(plainBuf));
    } catch {
      throw new Error('Vault Passphrase မှားယွင်းနေပါသည် (Decryption failed)။');
    }
  }

  async function encryptFileBinary(file, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const raw = await file.arrayBuffer();
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw);
    const cipherBytes = new Uint8Array(cipherBuf);
    const packed = new Uint8Array(4 + 16 + 12 + cipherBytes.length);
    packed.set(FILE_MAGIC, 0);
    packed.set(salt, 4);
    packed.set(iv, 20);
    packed.set(cipherBytes, 32);
    return packed;
  }

  async function decryptFileBinary(arrayBuffer, passphrase) {
    const u8 = new Uint8Array(arrayBuffer);
    if (u8.length < 33 || u8[0] !== 0x48 || u8[1] !== 0x54 || u8[2] !== 0x45 || u8[3] !== 0x56) {
      throw new Error('Invalid encrypted .htetenc attachment format');
    }
    const salt = u8.slice(4, 20);
    const iv = u8.slice(20, 32);
    const cipherBytes = u8.slice(32);
    const key = await deriveAesKey(passphrase, salt);
    try {
      return await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    } catch {
      throw new Error('Vault Passphrase မှားယွင်းနေသဖြင့် Attachment ကို ဖွင့်မရပါ။');
    }
  }

  function buildOfflineVaultArchive(items) {
    return {
      format: 'htet-private-research-vault-v1',
      encryption: 'PBKDF2-HMAC-SHA256-600k + AES-256-GCM',
      exportedAt: new Date().toISOString(),
      count: Array.isArray(items) ? items.length : 0,
      items: (items || []).map(it => ({
        id: it.id,
        label: it.label,
        category: it.category,
        salt: it.salt,
        iv: it.iv,
        ciphertext: it.ciphertext,
        attachment_key: it.attachment_key || null,
        attachment_name: it.attachment_name || null,
        attachment_size: Number(it.attachment_size || 0),
        created_at: it.created_at,
        updated_at: it.updated_at
      }))
    };
  }

  window.HtetVault = {
    encryptJsonRecord,
    decryptJsonRecord,
    encryptFileBinary,
    decryptFileBinary,
    buildOfflineVaultArchive
  };
})();
