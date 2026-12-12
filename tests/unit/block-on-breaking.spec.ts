import axios from 'axios';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SwaggerSyncService } from '../../src/swagger-sync/swagger-sync.service.js';
import { ApiTestService } from '../../src/swagger-sync/api-test.service.js';
import { SWAGGER_SYNC_OPTIONS } from '../../src/swagger-sync/constants/constants.js';
import { baseConfig, sampleSwaggerDocument } from '../helpers/fixtures.js';

vi.mock('axios');
const mockedAxios = vi.mocked(axios, true);

const legacyEndpoint = {
  name: 'Legacy',
  request: {
    method: 'GET',
    header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
    url: { raw: '{{baseUrl}}/legacy', host: ['{{baseUrl}}'], path: ['legacy'] },
  },
  response: [],
};

async function setup(blockOnBreaking: boolean) {
  const runTests = vi.fn().mockResolvedValue(undefined);
  const module = await Test.createTestingModule({
    providers: [
      SwaggerSyncService,
      { provide: ApiTestService, useValue: { runTestsInBackground: runTests } },
      { provide: SWAGGER_SYNC_OPTIONS, useValue: baseConfig({ blockOnBreaking, runTest: true }) },
    ],
  }).compile();
  return { service: module.get(SwaggerSyncService), runTests };
}

function mockRemoteWithLegacyEndpoint(): void {
  mockedAxios.get.mockResolvedValueOnce({ status: 200, data: sampleSwaggerDocument() });
  mockedAxios.get.mockResolvedValueOnce({
    status: 200,
    data: { collections: [{ name: 'Test API', uid: 'uid-1' }] },
  });
  mockedAxios.get.mockResolvedValueOnce({
    status: 200,
    data: {
      collection: {
        info: { name: 'Test API', description: '', schema: '' },
        variable: [],
        item: [legacyEndpoint],
      },
    },
  });
}

describe('blockOnBreaking', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedAxios.isAxiosError.mockReturnValue(false);
  });

  it('skips tests and upload and returns a blocked plan when enabled', async () => {
    mockRemoteWithLegacyEndpoint();
    const { service, runTests } = await setup(true);

    const plan = await service.syncSwagger();

    expect(plan?.blocked).toBe(true);
    expect(plan?.counts.breaking).toBe(1);
    expect(plan?.warnings[0]).toContain('1 breaking change');
    expect(runTests).not.toHaveBeenCalled();
    expect(mockedAxios.get).toHaveBeenCalledTimes(3);
    expect(mockedAxios).not.toHaveBeenCalled();
  });

  it('keeps the default advisory behavior when disabled', async () => {
    mockRemoteWithLegacyEndpoint();
    const { service, runTests } = await setup(false);

    const plan = await service.syncSwagger();

    expect(plan?.blocked).toBe(false);
    expect(plan?.counts.breaking).toBe(1);
    expect(runTests).toHaveBeenCalledOnce();
    expect(mockedAxios.get.mock.calls.length).toBeGreaterThan(3);
  });
});
