'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assessPartnerEligibility,
  isSafeHttpsOrigin,
  validatePartnerManifest
} = require('../../server/agent/aiPartnerDiscoveryRegistry');

const validPartner = () => ({
  partnerId: 'partner-demo',
  displayName: 'Demo AI Service',
  partnerType: 'ai_provider',
  officialOrigin: 'https://api.example.org',
  offeredCapabilities: ['summarization', 'translation'],
  requestedCapabilities: ['documentation'],
  termsReviewed: true,
  licenseReviewed: true,
  ownerConsent: true,
  quota: { maxRequestsPerDay: 25 },
  description: 'Public metadata collaboration'
});

test('accepts a reviewed partner manifest with bounded metadata', () => {
  assert.deepEqual(validatePartnerManifest(validPartner()), { valid: true, errors: [] });
});

test('rejects insecure, credentialed, path-bearing and query-bearing origins', () => {
  for (const origin of [
    'http://api.example.org',
    'https://user:pass@api.example.org',
    'https://api.example.org/private',
    'https://api.example.org/?token=x',
    'https://api.example.org/#fragment'
  ]) assert.equal(isSafeHttpsOrigin(origin), false);
});

test('requires terms, license and explicit owner consent', () => {
  const partner = validPartner();
  partner.termsReviewed = false;
  partner.licenseReviewed = false;
  partner.ownerConsent = false;
  assert.equal(validatePartnerManifest(partner).valid, false);
});

test('rejects unsupported capabilities and unbounded quotas', () => {
  const partner = validPartner();
  partner.offeredCapabilities = ['unrestricted_execution'];
  partner.quota.maxRequestsPerDay = 1001;
  assert.equal(validatePartnerManifest(partner).valid, false);
});

test('keeps partner disabled and blocks exchange until owner approval', () => {
  const partner = validPartner();
  const result = assessPartnerEligibility(partner);
  assert.equal(result.eligibleForDiscovery, false);
  assert.equal(result.canExchangeWork, false);
  assert.equal(result.canExecuteRemoteCode, false);
  assert.equal(result.canAccessSecrets, false);
  assert.equal(result.canAccessPrivateMemory, false);
  assert.equal(result.canSpendMoney, false);
  assert.equal(result.requiresPerTaskApproval, true);
});

test('permits discovery eligibility only after all gates, without enabling work exchange', () => {
  const result = assessPartnerEligibility(validPartner(), { ownerApproved: true, enabled: true });
  assert.equal(result.eligibleForDiscovery, true);
  assert.equal(result.canExchangeWork, false);
  assert.equal(result.humanReviewOnly, true);
  assert.equal(result.trainingEligible, false);
});
