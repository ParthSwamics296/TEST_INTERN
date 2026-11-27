import { SetMetadata } from '@nestjs/common';

export const ALLOW_API_KEY_METADATA = 'ALLOW_API_KEY_METADATA';

export interface AllowApiKeyOptions {
  /**
   * Optional custom environment variable name to check for this endpoint (e.g. 'CRM_LEADS_API_KEY').
   * If not specified or not found in env, falls back to CRM_LEADS_API_KEY / API_KEY.
   */
  envVar?: string;

  /**
   * Optional scope or purpose descriptor for future fine-grained authorization.
   */
  scope?: string;
}

/**
 * Decorator to allow API-key based authentication on an endpoint protected by DualAuthGuard or ApiKeyGuard.
 */
export const AllowApiKey = (options: AllowApiKeyOptions = {}) =>
  SetMetadata(ALLOW_API_KEY_METADATA, options);
