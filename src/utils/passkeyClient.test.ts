import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidWebAuthnHostname } from './passkeyClient.ts';

describe('passkeyClient capability helpers', () => {
  it('allows localhost and real domains but rejects IP addresses and empty hosts', () => {
    assert.equal(isValidWebAuthnHostname('localhost'), true);
    assert.equal(isValidWebAuthnHostname('socialise.ashoka.edu.in'), true);
    assert.equal(isValidWebAuthnHostname('ais-dev-demo.asia-east1.run.app'), true);
    assert.equal(isValidWebAuthnHostname('127.0.0.1'), false);
    assert.equal(isValidWebAuthnHostname('192.168.1.25'), false);
    assert.equal(isValidWebAuthnHostname('::1'), false);
    assert.equal(isValidWebAuthnHostname(''), false);
  });
});
