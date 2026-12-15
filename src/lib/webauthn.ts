import crypto from 'node:crypto';

export interface WebAuthnChallengeRecord {
  kind: 'register' | 'login';
  userId?: number;
  rpId: string;
  origin: string;
  expiresAt: number;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const pendingChallenges = new Map<string, WebAuthnChallengeRecord>();

function pruneExpiredChallenges() {
  const now = Date.now();
  for (const [key, rec] of pendingChallenges.entries()) {
    if (rec.expiresAt <= now) {
      pendingChallenges.delete(key);
    }
  }
}

export function issueWebAuthnChallenge(params: {
  kind: 'register' | 'login';
  userId?: number;
  rpId: string;
  origin: string;
}): string {
  pruneExpiredChallenges();
  const challenge = crypto.randomBytes(32).toString('base64url');
  pendingChallenges.set(challenge, {
    kind: params.kind,
    userId: params.userId,
    rpId: params.rpId,
    origin: params.origin,
    expiresAt: Date.now() + CHALLENGE_TTL_MS,
  });
  return challenge;
}

export function consumeWebAuthnChallenge(
  challenge: string,
  expectedKind: 'register' | 'login',
  expectedUserId?: number
): WebAuthnChallengeRecord {
  pruneExpiredChallenges();
  const record = pendingChallenges.get(challenge);
  if (!record) {
    throw new Error('Passkey challenge expired or invalid. Please try again.');
  }
  pendingChallenges.delete(challenge);
  if (record.expiresAt <= Date.now()) {
    throw new Error('Passkey challenge expired. Please try again.');
  }
  if (record.kind !== expectedKind) {
    throw new Error('Invalid passkey challenge type.');
  }
  if (expectedUserId !== undefined && record.userId !== expectedUserId) {
    throw new Error('Passkey challenge does not match the signed-in user.');
  }
  return record;
}

export function resolveRpContextFromHeaders(headers: {
  host?: string;
  forwardedHost?: string;
  forwardedProto?: string;
  origin?: string;
  protocol?: string;
}): { rpId: string; expectedOrigin: string } {
  const rawHost = (headers.forwardedHost || headers.host || 'localhost:3000').split(',')[0].trim();
  const rpId = rawHost.split(':')[0].toLowerCase();
  const proto = (headers.forwardedProto || headers.protocol || 'http').split(',')[0].trim();
  const headerOrigin = headers.origin;
  if (headerOrigin) {
    try {
      const parsed = new URL(headerOrigin);
      if (parsed.hostname.toLowerCase() === rpId) {
        return { rpId, expectedOrigin: parsed.origin };
      }
    } catch {
      // fallback below
    }
  }
  return { rpId, expectedOrigin: `${proto}://${rawHost}` };
}

// Strict minimal CBOR decoder supporting WebAuthn attestationObject and COSE keys
export type CborValue =
  | number
  | boolean
  | null
  | undefined
  | string
  | Buffer
  | CborValue[]
  | Map<number | string, CborValue>;

class CborReader {
  private offset = 0;
  private readonly buf: Buffer;

  constructor(buf: Buffer) {
    this.buf = buf;
  }

  get position(): number {
    return this.offset;
  }

  private readUint8(): number {
    if (this.offset >= this.buf.length) throw new Error('Unexpected end of CBOR buffer');
    return this.buf[this.offset++];
  }

  private readBytes(len: number): Buffer {
    if (this.offset + len > this.buf.length) throw new Error('Unexpected end of CBOR bytes');
    const slice = this.buf.subarray(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }

  private readArgument(addInfo: number): number {
    if (addInfo < 24) return addInfo;
    if (addInfo === 24) return this.readUint8();
    if (addInfo === 25) {
      const b = this.readBytes(2);
      return b.readUInt16BE(0);
    }
    if (addInfo === 26) {
      const b = this.readBytes(4);
      return b.readUInt32BE(0);
    }
    if (addInfo === 27) {
      const b = this.readBytes(8);
      return Number(b.readBigUInt64BE(0));
    }
    throw new Error(`Unsupported CBOR additional info: ${addInfo}`);
  }

  readItem(): CborValue {
    const initial = this.readUint8();
    const major = initial >> 5;
    const addInfo = initial & 0x1f;

    switch (major) {
      case 0: // unsigned int
        return this.readArgument(addInfo);
      case 1: // negative int (-1 - n)
        return -1 - this.readArgument(addInfo);
      case 2: { // byte string
        const len = this.readArgument(addInfo);
        return Buffer.from(this.readBytes(len));
      }
      case 3: { // utf-8 text string
        const len = this.readArgument(addInfo);
        return this.readBytes(len).toString('utf8');
      }
      case 4: { // array
        const len = this.readArgument(addInfo);
        const arr: CborValue[] = [];
        for (let i = 0; i < len; i++) arr.push(this.readItem());
        return arr;
      }
      case 5: { // map
        const len = this.readArgument(addInfo);
        const map = new Map<number | string, CborValue>();
        for (let i = 0; i < len; i++) {
          const k = this.readItem();
          const v = this.readItem();
          if (typeof k === 'number' || typeof k === 'string') {
            map.set(k, v);
          }
        }
        return map;
      }
      case 7: {
        if (addInfo === 20) return false;
        if (addInfo === 21) return true;
        if (addInfo === 22) return null;
        if (addInfo === 23) return undefined;
        throw new Error(`Unsupported CBOR simple value: ${addInfo}`);
      }
      default:
        throw new Error(`Unsupported CBOR major type: ${major}`);
    }
  }
}

export function decodeCbor(buf: Buffer): { value: CborValue; bytesRead: number } {
  const reader = new CborReader(buf);
  const value = reader.readItem();
  return { value, bytesRead: reader.position };
}

export function coseKeyToPublicKey(coseMap: Map<number | string, CborValue>): {
  publicKeySpki: string;
  alg: number;
} {
  const kty = coseMap.get(1);
  const alg = coseMap.get(3);
  if (typeof alg !== 'number') {
    throw new Error('COSE key is missing algorithm parameter');
  }

  // EC2 (kty = 2), ES256 (alg = -7), P-256 (crv = 1)
  if (kty === 2 && alg === -7) {
    const crv = coseMap.get(-1);
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (crv !== 1 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y)) {
      throw new Error('Unsupported EC curve or missing coordinates');
    }
    const keyObj = crypto.createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: x.toString('base64url'),
        y: y.toString('base64url'),
      },
      format: 'jwk',
    });
    return {
      publicKeySpki: keyObj.export({ format: 'pem', type: 'spki' }).toString(),
      alg,
    };
  }

  // RSA (kty = 3), RS256 (alg = -257)
  if (kty === 3 && alg === -257) {
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) {
      throw new Error('RSA COSE key missing modulus or exponent');
    }
    const keyObj = crypto.createPublicKey({
      key: {
        kty: 'RSA',
        n: n.toString('base64url'),
        e: e.toString('base64url'),
      },
      format: 'jwk',
    });
    return {
      publicKeySpki: keyObj.export({ format: 'pem', type: 'spki' }).toString(),
      alg,
    };
  }

  throw new Error(`Unsupported passkey algorithm (${String(alg)}). Use ES256 or RS256.`);
}

function parseClientDataJson(
  clientDataBase64Url: string,
  expectedType: 'webauthn.create' | 'webauthn.get',
  expectedOrigin: string
): { challenge: string; origin: string; rawBytes: Buffer } {
  const rawBytes = Buffer.from(clientDataBase64Url, 'base64url');
  let parsed: { type?: string; challenge?: string; origin?: string };
  try {
    parsed = JSON.parse(rawBytes.toString('utf8'));
  } catch {
    throw new Error('Invalid WebAuthn clientDataJSON');
  }
  if (parsed.type !== expectedType) {
    throw new Error(`Unexpected WebAuthn ceremony type: ${parsed.type}`);
  }
  if (!parsed.challenge || typeof parsed.challenge !== 'string') {
    throw new Error('Missing WebAuthn challenge');
  }
  if (parsed.origin !== expectedOrigin) {
    throw new Error(`WebAuthn origin mismatch (${parsed.origin} !== ${expectedOrigin})`);
  }
  return { challenge: parsed.challenge, origin: parsed.origin, rawBytes };
}

function verifyRpIdHashAndFlags(authData: Buffer, expectedRpId: string, requireAttested: boolean) {
  if (authData.length < 37) {
    throw new Error('Invalid WebAuthn authenticatorData length');
  }
  const rpIdHash = authData.subarray(0, 32);
  const expectedHash = crypto.createHash('sha256').update(expectedRpId).digest();
  if (!crypto.timingSafeEqual(rpIdHash, expectedHash)) {
    throw new Error('Passkey RP ID mismatch');
  }
  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const attestedDataIncluded = (flags & 0x40) !== 0;
  if (!userPresent) {
    throw new Error('User presence check failed on passkey');
  }
  if (requireAttested && !attestedDataIncluded) {
    throw new Error('Passkey registration missing attested credential data');
  }
  const counter = authData.readUInt32BE(33);
  return { counter };
}

export function verifyRegistrationResponse(params: {
  clientDataJSON: string;
  attestationObject: string;
  expectedUserId: number;
}): {
  credentialId: string;
  publicKeySpki: string;
  alg: number;
  counter: number;
} {
  const rawClientData = JSON.parse(
    Buffer.from(params.clientDataJSON, 'base64url').toString('utf8')
  ) as { challenge?: string };
  if (!rawClientData?.challenge) {
    throw new Error('Missing challenge in passkey registration');
  }
  const challengeRecord = consumeWebAuthnChallenge(
    rawClientData.challenge,
    'register',
    params.expectedUserId
  );

  parseClientDataJson(params.clientDataJSON, 'webauthn.create', challengeRecord.origin);

  const attBytes = Buffer.from(params.attestationObject, 'base64url');
  const { value: attObj } = decodeCbor(attBytes);
  if (!(attObj instanceof Map)) {
    throw new Error('Invalid attestationObject CBOR');
  }
  const authData = attObj.get('authData');
  if (!Buffer.isBuffer(authData)) {
    throw new Error('Missing authData in attestationObject');
  }

  const { counter } = verifyRpIdHashAndFlags(authData, challengeRecord.rpId, true);
  if (authData.length < 55) {
    throw new Error('Truncated attestedCredentialData');
  }
  const credIdLen = authData.readUInt16BE(53);
  const credIdEnd = 55 + credIdLen;
  if (authData.length <= credIdEnd) {
    throw new Error('Missing credential public key in authData');
  }
  const credentialId = authData.subarray(55, credIdEnd).toString('base64url');
  const coseBytes = authData.subarray(credIdEnd);
  const { value: coseVal } = decodeCbor(coseBytes);
  if (!(coseVal instanceof Map)) {
    throw new Error('Invalid COSE public key CBOR');
  }
  const { publicKeySpki, alg } = coseKeyToPublicKey(coseVal);

  return {
    credentialId,
    publicKeySpki,
    alg,
    counter,
  };
}

export function verifyAssertionResponse(params: {
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  storedPublicKeySpki: string;
  storedAlg: number;
  storedCounter: number;
}): { newCounter: number } {
  const rawClientData = JSON.parse(
    Buffer.from(params.clientDataJSON, 'base64url').toString('utf8')
  ) as { challenge?: string };
  if (!rawClientData?.challenge) {
    throw new Error('Missing challenge in passkey login');
  }
  const challengeRecord = consumeWebAuthnChallenge(rawClientData.challenge, 'login');

  const { rawBytes: clientDataBytes } = parseClientDataJson(
    params.clientDataJSON,
    'webauthn.get',
    challengeRecord.origin
  );

  const authDataBytes = Buffer.from(params.authenticatorData, 'base64url');
  const { counter: newCounter } = verifyRpIdHashAndFlags(
    authDataBytes,
    challengeRecord.rpId,
    false
  );

  if (params.storedCounter > 0 && newCounter > 0 && newCounter <= params.storedCounter) {
    throw new Error('Passkey signature counter anomaly detected.');
  }

  const clientDataHash = crypto.createHash('sha256').update(clientDataBytes).digest();
  const signedData = Buffer.concat([authDataBytes, clientDataHash]);
  const signatureBytes = Buffer.from(params.signature, 'base64url');

  const algoName = params.storedAlg === -7 || params.storedAlg === -257 ? 'sha256' : null;
  if (!algoName) {
    throw new Error(`Unsupported stored passkey algorithm: ${params.storedAlg}`);
  }

  const ok = crypto.verify(algoName, signedData, params.storedPublicKeySpki, signatureBytes);
  if (!ok) {
    throw new Error('Passkey signature verification failed.');
  }

  return { newCounter };
}
