import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAuthErrorCode,
  mapGoogleAuthError,
  verifyGoogleAccountUser,
} from './authService.ts';

describe('authService pure helpers', () => {
  it('extractAuthErrorCode extracts Firebase error code safely', () => {
    assert.equal(extractAuthErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
    assert.equal(extractAuthErrorCode(new Error('plain error')), '');
    assert.equal(extractAuthErrorCode(null), '');
    assert.equal(extractAuthErrorCode(undefined), '');
  });

  it('mapGoogleAuthError maps popup-blocked and offers redirect fallback', () => {
    const mapped = mapGoogleAuthError({ code: 'auth/popup-blocked' });
    assert.equal(mapped.code, 'auth/popup-blocked');
    assert.equal(mapped.canOfferRedirect, true);
    assert.match(mapped.message, /ventana emergente/i);
  });

  it('mapGoogleAuthError maps popup-closed-by-user and offers redirect fallback', () => {
    const mapped = mapGoogleAuthError({ code: 'auth/popup-closed-by-user' });
    assert.equal(mapped.code, 'auth/popup-closed-by-user');
    assert.equal(mapped.canOfferRedirect, true);
    assert.match(mapped.message, /cerró la ventana/i);
  });

  it('mapGoogleAuthError includes hostname on unauthorized-domain', () => {
    const mapped = mapGoogleAuthError({ code: 'auth/unauthorized-domain' }, 'example.github.io');
    assert.equal(mapped.code, 'auth/unauthorized-domain');
    assert.equal(mapped.canOfferRedirect, false);
    assert.match(mapped.message, /example\.github\.io/);
    assert.match(mapped.message, /Dominios autorizados/i);
  });

  it('mapGoogleAuthError maps email-not-verified and account-bootstrap-timeout', () => {
    const unverified = mapGoogleAuthError({ code: 'auth/email-not-verified' });
    assert.equal(unverified.code, 'auth/email-not-verified');
    assert.match(unverified.message, /verificado/i);

    const timeout = mapGoogleAuthError({ code: 'auth/account-bootstrap-timeout' });
    assert.equal(timeout.code, 'auth/account-bootstrap-timeout');
    assert.match(timeout.message, /tardó demasiado/i);
  });

  it('mapGoogleAuthError handles unknown errors gracefully', () => {
    const unknown = mapGoogleAuthError(new Error('boom'));
    assert.equal(unknown.code, 'auth/unknown');
    assert.equal(unknown.canOfferRedirect, false);
    assert.match(unknown.message, /modo navegador/i);
  });

  it('verifyGoogleAccountUser accepts verified users and rejects null or unverified accounts', () => {
    assert.deepEqual(verifyGoogleAccountUser({ uid: 'u_123', emailVerified: true }), { ok: true });

    const missing = verifyGoogleAccountUser(null);
    assert.equal(missing.ok, false);
    assert.equal(missing.error?.code, 'auth/unknown');

    const unverified = verifyGoogleAccountUser({ uid: 'u_123', emailVerified: false });
    assert.equal(unverified.ok, false);
    assert.equal(unverified.error?.code, 'auth/email-not-verified');
  });
});
