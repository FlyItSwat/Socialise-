import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  issueWebAuthnChallenge,
  resolveRpContextFromHeaders,
  verifyAssertionResponse,
  verifyRegistrationResponse,
} from './webauthn.ts';

function encodeCborUint(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n <= 0xff) return Buffer.from([(major << 5) | 24, n]);
  if (n <= 0xffff) {
    const b = Buffer.alloc(3);
    b[0] = (major << 5) | 25;
    b.writeUInt16BE(n, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = (major << 5) | 26;
  b.writeUInt32BE(n, 1);
  return b;
}

function encodeCborInt(n: number): Buffer {
  return n >= 0 ? encodeCborUint(0, n) : encodeCborUint(1, -1 - n);
}

function encodeCborBytes(buf: Buffer): Buffer {
  return Buffer.concat([encodeCborUint(2, buf.length), buf]);
}

function encodeCborText(str: string): Buffer {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([encodeCborUint(3, b.length), b]);
}

function encodeCborMap(entries: Array<[Buffer, Buffer]>): Buffer {
  const chunks = [encodeCborUint(5, entries.length)];
  for (const [k, v] of entries) {
    chunks.push(k, v);
  }
  return Buffer.concat(chunks);
}

function buildAuthenticatorData(params: {
  rpId: string;
  flags: number;
  counter: number;
  credentialId?: Buffer;
  cosePublicKey?: Buffer;
}): Buffer {
  const rpIdHash = crypto.createHash('sha256').update(params.rpId).digest();
  const flagBuf = Buffer.from([params.flags]);
  const counterBuf = Buffer.alloc(4);
  counterBuf.writeUInt32BE(params.counter, 0);

  if (!params.credentialId || !params.cosePublicKey) {
    return Buffer.concat([rpIdHash, flagBuf, counterBuf]);
  }

  const aaguid = Buffer.alloc(16, 0);
  const credLenBuf = Buffer.alloc(2);
  credLenBuf.writeUInt16BE(params.credentialId.length, 0);
  return Buffer.concat([
    rpIdHash,
    flagBuf,
    counterBuf,
    aaguid,
    credLenBuf,
    params.credentialId,
    params.cosePublicKey,
  ]);
}

describe('webauthn verification engine', () => {
  it('verifies ES256 (P-256) registration attestation and login signature end-to-end', () => {
    const rpId = '127.0.0.1';
    const origin = 'http://127.0.0.1:3000';
    const regChallenge = issueWebAuthnChallenge({
      kind: 'register',
      userId: 7,
      rpId,
      origin,
    });

    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'P-256',
    });
    const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
    const coseKey = encodeCborMap([
      [encodeCborInt(1), encodeCborInt(2)], // kty: EC2
      [encodeCborInt(3), encodeCborInt(-7)], // alg: ES256
      [encodeCborInt(-1), encodeCborInt(1)], // crv: P-256
      [encodeCborInt(-2), encodeCborBytes(Buffer.from(jwk.x, 'base64url'))],
      [encodeCborInt(-3), encodeCborBytes(Buffer.from(jwk.y, 'base64url'))],
    ]);

    const credId = crypto.randomBytes(32);
    const authData = buildAuthenticatorData({
      rpId,
      flags: 0x41, // UP + AT
      counter: 1,
      credentialId: credId,
      cosePublicKey: coseKey,
    });

    const attObject = encodeCborMap([
      [encodeCborText('fmt'), encodeCborText('none')],
      [encodeCborText('authData'), encodeCborBytes(authData)],
    ]);

    const regClientData = Buffer.from(
      JSON.stringify({
        type: 'webauthn.create',
        challenge: regChallenge,
        origin,
      })
    );

    const verifiedReg = verifyRegistrationResponse({
      clientDataJSON: regClientData.toString('base64url'),
      attestationObject: attObject.toString('base64url'),
      expectedUserId: 7,
    });

    assert.equal(verifiedReg.credentialId, credId.toString('base64url'));
    assert.equal(verifiedReg.alg, -7);
    assert.equal(verifiedReg.counter, 1);
    assert.ok(verifiedReg.publicKeySpki.includes('BEGIN PUBLIC KEY'));

    // Now test login assertion
    const loginChallenge = issueWebAuthnChallenge({
      kind: 'login',
      rpId,
      origin,
    });
    const loginClientData = Buffer.from(
      JSON.stringify({
        type: 'webauthn.get',
        challenge: loginChallenge,
        origin,
      })
    );
    const loginAuthData = buildAuthenticatorData({
      rpId,
      flags: 0x05, // UP + UV
      counter: 2,
    });
    const clientDataHash = crypto.createHash('sha256').update(loginClientData).digest();
    const signature = crypto.sign('sha256', Buffer.concat([loginAuthData, clientDataHash]), privateKey);

    const assertionResult = verifyAssertionResponse({
      clientDataJSON: loginClientData.toString('base64url'),
      authenticatorData: loginAuthData.toString('base64url'),
      signature: signature.toString('base64url'),
      storedPublicKeySpki: verifiedReg.publicKeySpki,
      storedAlg: verifiedReg.alg,
      storedCounter: verifiedReg.counter,
    });

    assert.equal(assertionResult.newCounter, 2);

    // Challenge replay must fail
    assert.throws(() =>
      verifyAssertionResponse({
        clientDataJSON: loginClientData.toString('base64url'),
        authenticatorData: loginAuthData.toString('base64url'),
        signature: signature.toString('base64url'),
        storedPublicKeySpki: verifiedReg.publicKeySpki,
        storedAlg: verifiedReg.alg,
        storedCounter: verifiedReg.counter,
      })
    );
  });

  it('rejects tampered signatures and counter anomalies', () => {
    const rpId = 'socialise.ashoka.edu.in';
    const origin = 'https://socialise.ashoka.edu.in';
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'P-256',
    });
    const spki = publicKey.export({ format: 'pem', type: 'spki' }).toString();

    const ch1 = issueWebAuthnChallenge({ kind: 'login', rpId, origin });
    const clientData1 = Buffer.from(
      JSON.stringify({ type: 'webauthn.get', challenge: ch1, origin })
    );
    const authData1 = buildAuthenticatorData({ rpId, flags: 0x01, counter: 5 });
    const hash1 = crypto.createHash('sha256').update(clientData1).digest();
    const badSig = crypto.sign('sha256', Buffer.concat([authData1, hash1]), privateKey);
    badSig[badSig.length - 1] ^= 0xff;

    assert.throws(
      () =>
        verifyAssertionResponse({
          clientDataJSON: clientData1.toString('base64url'),
          authenticatorData: authData1.toString('base64url'),
          signature: badSig.toString('base64url'),
          storedPublicKeySpki: spki,
          storedAlg: -7,
          storedCounter: 1,
        }),
      /signature verification failed/i
    );

    const ch2 = issueWebAuthnChallenge({ kind: 'login', rpId, origin });
    const clientData2 = Buffer.from(
      JSON.stringify({ type: 'webauthn.get', challenge: ch2, origin })
    );
    const authData2 = buildAuthenticatorData({ rpId, flags: 0x01, counter: 3 });
    const hash2 = crypto.createHash('sha256').update(clientData2).digest();
    const goodSig = crypto.sign('sha256', Buffer.concat([authData2, hash2]), privateKey);

    assert.throws(
      () =>
        verifyAssertionResponse({
          clientDataJSON: clientData2.toString('base64url'),
          authenticatorData: authData2.toString('base64url'),
          signature: goodSig.toString('base64url'),
          storedPublicKeySpki: spki,
          storedAlg: -7,
          storedCounter: 5,
        }),
      /counter anomaly/i
    );
  });

  it('resolves RP ID and origin cleanly behind proxies or localhost', () => {
    const local = resolveRpContextFromHeaders({
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      protocol: 'http',
    });
    assert.deepEqual(local, {
      rpId: '127.0.0.1',
      expectedOrigin: 'http://127.0.0.1:3000',
    });

    const proxied = resolveRpContextFromHeaders({
      forwardedHost: 'ais-dev-demo.asia-east1.run.app',
      forwardedProto: 'https',
      origin: 'https://ais-dev-demo.asia-east1.run.app',
    });
    assert.deepEqual(proxied, {
      rpId: 'ais-dev-demo.asia-east1.run.app',
      expectedOrigin: 'https://ais-dev-demo.asia-east1.run.app',
    });
  });
});
