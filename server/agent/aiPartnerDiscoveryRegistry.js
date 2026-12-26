'use strict';

const ALLOWED_PARTNER_TYPES = new Set(['ai_provider', 'ai_application', 'website_service', 'research_service', 'developer_tool']);
const ALLOWED_CAPABILITIES = new Set([
  'text_generation', 'summarization', 'translation', 'research_metadata',
  'code_review', 'documentation', 'image_generation', '3d_asset_generation',
  'testing', 'education'
]);
const FORBIDDEN_TERMS = /secret|credential|private.memory|hidden.reasoning|account.sharing|production.deploy|payment|billing|unrestricted.execution/i;

function boundedString(value, max = 120) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

function uniqueAllowedList(value, allowed, maxItems = 12) {
  return Array.isArray(value) && value.length <= maxItems &&
    value.every(item => typeof item === 'string' && allowed.has(item)) &&
    new Set(value).size === value.length;
}

function isSafeHttpsOrigin(value) {
  if (!boundedString(value, 300)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      url.pathname === '/' && !url.search && !url.hash && url.origin === value.replace(/\/$/, '');
  } catch {
    return false;
  }
}

function validatePartnerManifest(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['manifest must be an object'] };
  }
  if (!boundedString(input.partnerId, 80)) errors.push('partnerId is required');
  if (!boundedString(input.displayName, 120)) errors.push('displayName is required');
  if (!ALLOWED_PARTNER_TYPES.has(input.partnerType)) errors.push('partnerType is not allowed');
  if (!isSafeHttpsOrigin(input.officialOrigin)) errors.push('officialOrigin must be an exact HTTPS origin');
  if (!uniqueAllowedList(input.offeredCapabilities, ALLOWED_CAPABILITIES)) errors.push('offeredCapabilities contains unsupported or duplicate values');
  if (!uniqueAllowedList(input.requestedCapabilities, ALLOWED_CAPABILITIES)) errors.push('requestedCapabilities contains unsupported or duplicate values');
  if (input.termsReviewed !== true) errors.push('terms review is required');
  if (input.licenseReviewed !== true) errors.push('license review is required');
  if (input.ownerConsent !== true) errors.push('owner consent is required');
  if (input.quota && (!Number.isInteger(input.quota.maxRequestsPerDay) ||
      input.quota.maxRequestsPerDay < 1 || input.quota.maxRequestsPerDay > 1000)) {
    errors.push('quota.maxRequestsPerDay must be between 1 and 1000');
  }
  if (input.description && (!boundedString(input.description, 500) || FORBIDDEN_TERMS.test(input.description))) {
    errors.push('description is invalid or requests a prohibited capability');
  }
  return { valid: errors.length === 0, errors };
}

function assessPartnerEligibility(input, { ownerApproved = false, enabled = false } = {}) {
  const validation = validatePartnerManifest(input);
  const reasons = [...validation.errors];
  if (!ownerApproved) reasons.push('explicit owner approval is required');
  if (!enabled) reasons.push('partner remains disabled by default');
  return {
    eligibleForDiscovery: validation.valid && ownerApproved && enabled,
    canExchangeWork: false,
    canExecuteRemoteCode: false,
    canAccessSecrets: false,
    canAccessPrivateMemory: false,
    canSpendMoney: false,
    requiresPerTaskApproval: true,
    humanReviewOnly: true,
    trainingEligible: false,
    reasons
  };
}

module.exports = {
  ALLOWED_CAPABILITIES,
  ALLOWED_PARTNER_TYPES,
  assessPartnerEligibility,
  isSafeHttpsOrigin,
  validatePartnerManifest
};
