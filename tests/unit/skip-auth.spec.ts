import { describe, expect, it } from 'vitest';
import { normalizeSwaggerEndpoints } from '../../src/swagger-sync/contract-diff.js';
import type { SwaggerSyncConfig } from '../../src/swagger-sync/interfaces/swagger-sync-config.interface.js';
import type { ApiTestService } from '../../src/swagger-sync/api-test.service.js';
import { SwaggerSyncService } from '../../src/swagger-sync/swagger-sync.service.js';
import type { PostmanEndpoint, PostmanFolder } from '../../src/swagger-sync/postman-collection.js';

const swagger = {
  info: { title: 'API' },
  paths: {
    '/health': { get: { summary: 'Health', security: [] } },
    '/users': { get: { summary: 'List users', security: [{ bearer: [] }] } },
    '/legacy': { get: { summary: 'Legacy' } },
  },
};

const config = (extra: Partial<SwaggerSyncConfig> = {}): SwaggerSyncConfig => ({
  apiKey: '',
  swaggerPath: 'swagger',
  baseUrl: 'http://localhost:3000',
  dryRun: true,
  ...extra,
});

function headerKeysByName(options: Partial<SwaggerSyncConfig>): Record<string, string[]> {
  const service = new SwaggerSyncService(config(options), {} as ApiTestService);
  const result: Record<string, string[]> = {};
  for (const node of service.buildCollection(swagger).item as PostmanFolder[]) {
    for (const endpoint of node.item as PostmanEndpoint[]) {
      result[node.name] = endpoint.request.header.map((header) => header.key);
    }
  }
  return result;
}

describe('skipAuthForPublicEndpoints', () => {
  it('keeps the Authorization header on every endpoint by default', () => {
    expect(headerKeysByName({})).toEqual({
      health: ['Accept', 'Authorization'],
      users: ['Accept', 'Authorization'],
      legacy: ['Accept', 'Authorization'],
    });
  });

  it('drops it only for an explicit empty security array when enabled', () => {
    expect(headerKeysByName({ skipAuthForPublicEndpoints: true })).toEqual({
      health: ['Accept'],
      users: ['Accept', 'Authorization'],
      legacy: ['Accept', 'Authorization'],
    });
  });

  it('marks the same endpoints as public in the contract diff', () => {
    const auth = (enabled: boolean): Record<string, boolean> =>
      Object.fromEntries(
        normalizeSwaggerEndpoints(swagger, { skipAuthForPublicEndpoints: enabled }).map((e) => [
          e.path,
          e.auth,
        ]),
      );

    expect(auth(false)).toEqual({ '/health': true, '/legacy': true, '/users': true });
    expect(auth(true)).toEqual({ '/health': false, '/legacy': true, '/users': true });
  });
});
