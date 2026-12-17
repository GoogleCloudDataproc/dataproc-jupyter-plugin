/**
 * @license
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

jest.mock('../handler/handler', () => ({
  requestAPI: jest.fn().mockResolvedValue({
    dataproc_url: 'https://dataproc.googleapis.com/',
    compute_url: 'https://compute.googleapis.com/compute',
    metastore_url: 'https://metastore.googleapis.com/',
    cloudkms_url: 'https://cloudkms.googleapis.com/',
    cloudresourcemanager_url: 'https://cloudresourcemanager.googleapis.com/',
    datacatalog_url: 'https://datacatalog.googleapis.com/',
    storage_url: 'https://storage.googleapis.com/'
  })
}));

import { RuntimeProfileService } from './runtimeProfileService';
import {
  mapRuntimeProfileToSessionTemplate,
  mapRuntimeProfileToSessionTemplateUpdate
} from './runtimeProfileMapper';
import { Notification } from '@jupyterlab/apputils';
import { authenticatedFetch, loggedFetch, authApi } from '../utils/utils';
import { HTTP_METHOD } from '../utils/const';

jest.mock('../utils/utils', () => ({
  ...jest.requireActual('../utils/utils'),
  authenticatedFetch: jest.fn(),
  loggedFetch: jest.fn(),
  authApi: jest.fn()
}));

describe('RuntimeProfileService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchRuntimeProfiles', () => {
    it('fetches profiles successfully via authenticatedFetch to sessionTemplates', async () => {
      const mockData = {
        sessionTemplates: [{ name: 'template1', jupyterSession: {} }],
        nextPageToken: 'next-token'
      };
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(mockData)
      });

      const result = await RuntimeProfileService.fetchRuntimeProfiles('page-1');

      expect(authenticatedFetch).toHaveBeenCalledTimes(1);
      expect(authenticatedFetch).toHaveBeenCalledWith({
        uri: 'sessionTemplates',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'locations',
        queryParams: new URLSearchParams({
          pageSize: '50',
          pageToken: 'page-1'
        })
      });
      expect(result).toEqual({
        templates: mockData.sessionTemplates,
        nextPageToken: 'next-token'
      });
    });

    it('filters out sparkConnectSession templates and returns only jupyterSession templates', async () => {
      const mockData = {
        sessionTemplates: [
          { name: 'spark-connect-template', sparkConnectSession: {} },
          { name: 'jupyter-template', jupyterSession: {} }
        ],
        nextPageToken: 'token-2'
      };

      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(mockData)
      });

      const result = await RuntimeProfileService.fetchRuntimeProfiles(
        'token-1'
      );

      expect(authenticatedFetch).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        templates: [{ name: 'jupyter-template', jupyterSession: {} }],
        nextPageToken: 'token-2'
      });
    });

    it('skips blank pages containing no jupyterSession items and stops immediately once a non-empty page is found', async () => {
      const blankPage = {
        sessionTemplates: [{ name: 'non-jupyter-1', sparkConnectSession: {} }],
        nextPageToken: 'token-2'
      };
      const validPage = {
        sessionTemplates: [{ name: 'valid-template', jupyterSession: {} }],
        nextPageToken: 'token-3'
      };

      (authenticatedFetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue(blankPage)
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue(validPage)
        });

      const result = await RuntimeProfileService.fetchRuntimeProfiles(
        'token-1'
      );

      expect(authenticatedFetch).toHaveBeenCalledTimes(2);
      expect(result).toEqual({
        templates: validPage.sessionTemplates,
        nextPageToken: 'token-3'
      });
    });

    it('caps empty-page skipping at 10 hops when pages contain only non-Jupyter templates', async () => {
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          sessionTemplates: [{ name: 'non-jupyter', sparkConnectSession: {} }],
          nextPageToken: 'still-more-tokens'
        })
      });

      const result = await RuntimeProfileService.fetchRuntimeProfiles(
        'token-1'
      );

      expect(authenticatedFetch).toHaveBeenCalledTimes(10);
      expect(result).toEqual({
        templates: [],
        nextPageToken: 'still-more-tokens'
      });
    });

    it('returns empty array if sessionTemplates is missing', async () => {
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({})
      });

      const result = await RuntimeProfileService.fetchRuntimeProfiles();

      expect(authenticatedFetch).toHaveBeenCalledWith({
        uri: 'sessionTemplates',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'locations',
        queryParams: new URLSearchParams({ pageSize: '50', pageToken: '' })
      });
      expect(result).toEqual({
        templates: [],
        nextPageToken: undefined
      });
    });

    it('returns empty array if response is ok but JSON parsing fails', async () => {
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError('Unexpected end of JSON input'))
      });

      const result = await RuntimeProfileService.fetchRuntimeProfiles();

      expect(result).toEqual({
        templates: [],
        nextPageToken: undefined
      });
    });

    it('throws error if response is not ok or contains error payload', async () => {
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        statusText: 'Forbidden',
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Permission denied' } })
      });

      await expect(
        RuntimeProfileService.fetchRuntimeProfiles()
      ).rejects.toThrow('Permission denied');
    });

    it('throws statusText error if response is not ok and body is non-JSON', async () => {
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        statusText: 'Bad Gateway',
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))
      });

      await expect(
        RuntimeProfileService.fetchRuntimeProfiles()
      ).rejects.toThrow('Failed to fetch runtime profiles: Bad Gateway');
    });

    it('throws error if authenticatedFetch fails', async () => {
      (authenticatedFetch as jest.Mock).mockRejectedValue(
        new Error('API error')
      );

      await expect(
        RuntimeProfileService.fetchRuntimeProfiles()
      ).rejects.toThrow('API error');
    });

    it('keeps the API error response on the thrown error', async () => {
      const errorResponse = { error: { code: 403, message: 'API disabled' } };
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: jest.fn().mockResolvedValue(errorResponse)
      });

      await expect(
        RuntimeProfileService.fetchRuntimeProfiles()
      ).rejects.toMatchObject({ message: 'API disabled', errorResponse });
    });

    it('getDataprocApiError returns the error response, and nothing in mock mode', async () => {
      const errorResponse = { error: { code: 403, message: 'API disabled' } };
      (authenticatedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: jest.fn().mockResolvedValue(errorResponse)
      });

      await expect(
        new RuntimeProfileService(false).getDataprocApiError()
      ).resolves.toEqual(errorResponse);
      await expect(
        new RuntimeProfileService(true).getDataprocApiError()
      ).resolves.toBeUndefined();
      expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('deleteRuntimeProfile', () => {
    it('deletes profile successfully via loggedFetch', async () => {
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'test-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({})
      });

      await RuntimeProfileService.deleteRuntimeProfile('profile1', 'Profile 1');

      expect(loggedFetch).toHaveBeenCalledWith(
        expect.stringContaining('profile1'),
        expect.objectContaining({
          method: 'DELETE',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token'
          })
        })
      );
    });

    it('succeeds when delete response is ok with empty non-JSON body', async () => {
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'test-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError('Unexpected end of input'))
      });

      await expect(
        RuntimeProfileService.deleteRuntimeProfile('profile1', 'Profile 1')
      ).resolves.toBeUndefined();
    });

    it('throws error if delete fails', async () => {
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'test-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Delete error' } })
      });

      await expect(
        RuntimeProfileService.deleteRuntimeProfile('profile1')
      ).rejects.toThrow('Delete error');
    });
  });

  describe('updateRuntimeProfile', () => {
    const sampleTemplate = {
      name: 'projects/test-project/locations/us-central1/sessionTemplates/profile1',
      jupyterSession: { displayName: 'Profile 1', kernel: 'PYTHON' }
    };

    it('updates profile successfully via loggedFetch PATCH and returns server response', async () => {
      const updatedResponse = {
        ...sampleTemplate,
        description: 'Updated description'
      };
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'test-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(updatedResponse)
      });

      const result = await RuntimeProfileService.updateRuntimeProfile(
        sampleTemplate.name,
        sampleTemplate,
        'Profile 1'
      );

      expect(loggedFetch).toHaveBeenCalledWith(
        expect.stringContaining(sampleTemplate.name),
        expect.objectContaining({
          method: 'PATCH',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token'
          }),
          body: JSON.stringify(sampleTemplate)
        })
      );
      expect(result).toEqual(updatedResponse);
    });

    it('falls back to payload when PATCH response is ok with non-JSON body', async () => {
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'test-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError('Unexpected end of input'))
      });

      const result = await RuntimeProfileService.updateRuntimeProfile(
        sampleTemplate.name,
        sampleTemplate,
        'Profile 1'
      );
      expect(result).toEqual(sampleTemplate);
    });

    it('throws error when credentials are missing or PATCH fails', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce(undefined);
      await expect(
        RuntimeProfileService.updateRuntimeProfile(
          sampleTemplate.name,
          sampleTemplate
        )
      ).rejects.toThrow('Authentication failed');

      (authApi as jest.Mock).mockResolvedValueOnce({
        access_token: 'test-token'
      });
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Update failed' } })
      });

      await expect(
        RuntimeProfileService.updateRuntimeProfile(
          sampleTemplate.name,
          sampleTemplate,
          'Profile 1'
        )
      ).rejects.toThrow('Update failed');
    });
  });

  describe('getRegions', () => {
    it('returns regions from the API in live mode', async () => {
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'my-project'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          items: [{ name: 'asia-east1' }, { name: 'us-central1' }]
        })
      });

      const regions = await new RuntimeProfileService(false).getRegions();

      expect((loggedFetch as jest.Mock).mock.calls[0][0]).toContain(
        '/my-project/regions'
      );
      expect(regions).toEqual([
        { name: 'asia-east1', displayName: 'asia-east1' },
        { name: 'us-central1', displayName: 'us-central1' }
      ]);
    });

    it('throws the API error instead of falling back to mock regions', async () => {
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'my-project'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Permission denied' } })
      });

      await expect(
        new RuntimeProfileService(false).getRegions()
      ).rejects.toThrow('Permission denied');
    });

    it('returns an empty list when no project ID is available', async () => {
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });

      const regions = await new RuntimeProfileService(false).getRegions();

      expect(regions).toEqual([]);
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });

  describe('createRuntimeProfile', () => {
    it('persists executorAndDriverConfig, derives tier from executorAndDriverConfig, and stores additional config in mock mode', async () => {
      const service = new RuntimeProfileService(true);
      const profile = await service.createRuntimeProfile(
        {
          displayName: 'runtime-00001234abcd',
          region: 'us-central1',
          description: 'Test profile',
          executorAndDriverConfig: {
            tier: 'Premium',
            driverMachineType: 'Standard-8',
            driverDisk: 'standard persistent disk',
            executorType: 'highmem-4',
            executorDisk: 'Standard persistent disk (HDD), 200 GB'
          },
          runtimeEnvironmentConfig: {
            runtimeProfileName: 'runtime-00001234abcd',
            runtimeVersion: '2.3'
          },
          autoscalingConfig: {
            autoscalingEnabled: true,
            initialExecutors: 2,
            minExecutors: 2,
            maxExecutors: 10
          }
        },
        'my-project',
        'us-central1'
      );

      expect(profile.tier).toBe('Premium');
      expect(profile.executorAndDriverConfig).toEqual({
        tier: 'Premium',
        driverMachineType: 'Standard-8',
        driverDisk: 'standard persistent disk',
        executorType: 'highmem-4',
        executorDisk: 'Standard persistent disk (HDD), 200 GB'
      });
      expect(profile.runtimeEnvironmentConfig?.runtimeProfileName).toBe(
        'runtime-00001234abcd'
      );
      expect(profile.autoscalingConfig?.maxExecutors).toBe(10);
    });

    it('maps payload to SessionTemplate schema and sends it via loggedFetch in live mode', async () => {
      const service = new RuntimeProfileService(false);
      const payload = {
        displayName: 'runtime-live',
        region: 'us-east1',
        executorAndDriverConfig: {
          tier: 'Standard',
          driverMachineType: 'Standard-4',
          driverDisk: 'standard persistent disk',
          executorType: 'standard',
          executorDisk: 'Standard persistent disk (HDD), 100 GB'
        }
      };

      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'live-project'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          name: 'projects/live-project/locations/us-east1/sessionTemplates/runtime-live',
          ...payload
        })
      });

      const result = await service.createRuntimeProfile(payload);

      expect(loggedFetch).toHaveBeenCalledWith(
        expect.stringContaining(
          'projects/live-project/locations/us-east1/sessionTemplates'
        ),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(
            mapRuntimeProfileToSessionTemplate(
              payload,
              'live-project',
              'us-east1'
            )
          )
        })
      );
      expect(result.executorAndDriverConfig).toEqual(
        payload.executorAndDriverConfig
      );
    });

    it('throws API error message when live create response is not ok', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'live-project'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Invalid session template' } })
      });

      await expect(
        service.createRuntimeProfile({
          displayName: 'runtime-live',
          region: 'us-east1'
        })
      ).rejects.toThrow('Invalid session template');
    });

    it('throws a readable error when the live create response is not JSON', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'live-project'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError("Unexpected token '<'"))
      });

      await expect(
        service.createRuntimeProfile({
          displayName: 'runtime-live',
          region: 'us-east1'
        })
      ).rejects.toThrow('Failed to create runtime profile (502: Bad Gateway)');
    });

    it('throws when no project ID is available in live mode', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });

      await expect(
        service.createRuntimeProfile({
          displayName: 'runtime-live',
          region: 'us-east1'
        })
      ).rejects.toThrow('GCP Project ID is required');
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });

  describe('getRuntimeProfile', () => {
    const name =
      'projects/test-project/locations/us-central1/sessionTemplates/sample-profile';

    it('GETs the profile by resource name', async () => {
      const service = new RuntimeProfileService(false);
      const profile = { name, updateTime: '2026-10-01T00:00:00Z' };
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(profile)
      });

      await expect(service.getRuntimeProfile(name)).resolves.toEqual(profile);
      expect(loggedFetch).toHaveBeenCalledWith(
        `https://dataproc.googleapis.com/v1/${name}`,
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer live-token'
          })
        })
      );
    });

    it('throws the API error message or a readable fallback', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: jest.fn().mockResolvedValue({ error: { message: 'Not found' } })
      });
      await expect(service.getRuntimeProfile(name)).rejects.toThrow(
        'Not found'
      );

      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: jest.fn().mockRejectedValue(new SyntaxError('bad json'))
      });
      await expect(service.getRuntimeProfile(name)).rejects.toThrow(
        'Failed to load runtime profile (200: OK)'
      );
    });
  });

  describe('updateRuntimeProfile', () => {
    const existingProfile = {
      name: 'projects/test-project/locations/us-central1/sessionTemplates/sample-profile',
      description: 'old description',
      updateTime: '2026-10-01T00:00:00Z',
      jupyterSession: { displayName: 'sample-profile', kernel: 'PYTHON' },
      environmentConfig: { executionConfig: { idleTtl: '3600s' } }
    };
    // The form when it opened, and after the user renamed the profile.
    const initialPayload = {
      displayName: 'sample-profile',
      region: 'us-central1',
      description: 'old description',
      runtimeEnvironmentConfig: { runtimeProfileName: 'sample-profile' }
    };
    const payload = {
      ...initialPayload,
      displayName: 'Renamed profile',
      description: 'new description'
    };
    const profileUrl =
      'https://dataproc.googleapis.com/v1/projects/test-project/locations/us-central1/sessionTemplates/sample-profile';

    /** Queues the GET response that precedes the PATCH in live mode. */
    const mockLatestProfile = (latest: unknown) => {
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue(latest)
      });
    };
    const jsonResponse = (body: unknown, ok = true) => ({
      ok,
      status: ok ? 200 : 500,
      statusText: ok ? 'OK' : 'Internal Server Error',
      json: jest.fn().mockResolvedValue(body)
    });

    it('reloads the profile and PATCHes only the edits onto the latest copy in live mode', async () => {
      const service = new RuntimeProfileService(false);
      // Saved since the form opened: a label the user didn't touch, plus
      // Dataproc's authoritative top-level displayName
      const latestProfile = {
        ...existingProfile,
        displayName: 'sample-profile',
        labels: { owner: 'data' }
      };
      const savedProfile = { ...latestProfile, description: 'saved' };
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock)
        .mockResolvedValueOnce(jsonResponse(latestProfile))
        .mockResolvedValueOnce(jsonResponse(savedProfile));

      const result = await service.updateRuntimeProfile(
        existingProfile,
        payload,
        initialPayload
      );

      expect(loggedFetch).toHaveBeenNthCalledWith(
        1,
        profileUrl,
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer live-token'
          })
        })
      );
      const body = mapRuntimeProfileToSessionTemplateUpdate(
        payload,
        initialPayload,
        latestProfile
      );
      expect(body.labels).toEqual({ owner: 'data' });
      expect(body.displayName).toBe('Renamed profile');
      expect(body.description).toBe('new description');
      expect(body.jupyterSession?.displayName).toBe('Renamed profile');
      // Settings the user didn't edit come from the fresh copy, unchanged
      expect(body.environmentConfig).toEqual(existingProfile.environmentConfig);
      expect(loggedFetch).toHaveBeenCalledTimes(2);
      expect(loggedFetch).toHaveBeenNthCalledWith(
        1,
        profileUrl,
        expect.objectContaining({ method: 'GET' })
      );
      expect(loggedFetch).toHaveBeenNthCalledWith(
        2,
        profileUrl,
        expect.objectContaining({
          method: 'PATCH',
          headers: expect.objectContaining({
            Authorization: 'Bearer live-token'
          }),
          body: JSON.stringify(body)
        })
      );
      expect(result).toEqual(savedProfile);
    });

    it('fails without PATCHing when the profile changed after the form opened', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      mockLatestProfile({
        ...existingProfile,
        updateTime: '2026-10-02T12:00:00Z'
      });

      await expect(
        service.updateRuntimeProfile(existingProfile, payload, initialPayload)
      ).rejects.toThrow(
        'Runtime profile "sample-profile" was modified by someone else after you opened it (last saved 2026-10-02T12:00:00Z). Close this tab, reopen the profile, and reapply your changes.'
      );
      expect(loggedFetch).toHaveBeenCalledTimes(1);
      expect(loggedFetch).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ method: 'PATCH' })
      );
    });

    it('fails without PATCHing when the profile cannot be re-read', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Template not found' } })
      });

      await expect(
        service.updateRuntimeProfile(existingProfile, payload, initialPayload)
      ).rejects.toThrow('Template not found');
      expect(loggedFetch).toHaveBeenCalledTimes(1);
    });

    it('throws the API error message when the live update fails', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      mockLatestProfile(existingProfile);
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Permission denied' } })
      });

      await expect(
        service.updateRuntimeProfile(existingProfile, payload, initialPayload)
      ).rejects.toThrow('Permission denied');
    });

    it('throws a readable error when the live update response is not JSON', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      mockLatestProfile(existingProfile);
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError("Unexpected token '<'"))
      });

      await expect(
        service.updateRuntimeProfile(existingProfile, payload, initialPayload)
      ).rejects.toThrow('Failed to update runtime profile (502: Bad Gateway)');
    });

    it('throws when the live update succeeds without a readable body', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      mockLatestProfile(existingProfile);
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: jest
          .fn()
          .mockRejectedValue(new SyntaxError('Unexpected end of JSON input'))
      });

      await expect(
        service.updateRuntimeProfile(existingProfile, payload, initialPayload)
      ).rejects.toThrow('Failed to update runtime profile (200: OK)');
    });

    it('returns the updated profile without calling the API in mock mode', async () => {
      const service = new RuntimeProfileService(true);

      const result = await service.updateRuntimeProfile(
        existingProfile,
        payload,
        initialPayload
      );

      expect(loggedFetch).not.toHaveBeenCalled();
      expect(result.name).toBe(existingProfile.name);
      expect(result.description).toBe('new description');
      expect(result.jupyterSession?.displayName).toBe('Renamed profile');
      expect(result.environmentConfig).toEqual(
        existingProfile.environmentConfig
      );
      expect(result.updateTime).toBeDefined();
    });
  });

  describe('getRuntimeProfile', () => {
    it('fetches the session template by resource name', async () => {
      const service = new RuntimeProfileService(false);
      const template = {
        name: 'projects/p/locations/us-central1/sessionTemplates/t'
      };
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(template)
      });

      await expect(service.getRuntimeProfile(template.name)).resolves.toEqual(
        template
      );
      expect(loggedFetch).toHaveBeenCalledWith(
        'https://dataproc.googleapis.com/v1/projects/p/locations/us-central1/sessionTemplates/t',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('throws the API error message when the profile cannot be loaded', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ access_token: 'live-token' });
      (loggedFetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: jest
          .fn()
          .mockResolvedValue({ error: { message: 'Template not found' } })
      });

      await expect(
        service.getRuntimeProfile('projects/p/locations/l/sessionTemplates/x')
      ).rejects.toThrow('Template not found');
    });
  });

  describe('getSubnetworks', () => {
    it('returns subnetworks with ipCidrRange for Private Google Access subnets matching the target network', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'google.com:test-project',
        region_id: 'us-central1'
      });
      (loggedFetch as jest.Mock).mockResolvedValue({
        json: jest.fn().mockResolvedValue({
          items: [
            {
              name: 'default-auto',
              selfLink:
                'https://www.googleapis.com/compute/v1/projects/google.com:test-project/regions/us-central1/subnetworks/default-auto',
              network:
                'https://www.googleapis.com/compute/v1/projects/google.com:test-project/global/networks/default-auto',
              ipCidrRange: '10.150.0.0/20',
              privateIpGoogleAccess: true
            },
            {
              name: 'ipv6-subnet',
              network:
                'https://www.googleapis.com/compute/v1/projects/google.com:test-project/global/networks/default-auto',
              ipv6CidrRange: '2600:1900::/64',
              privateIpGoogleAccess: true
            },
            {
              name: 'no-pga-subnet',
              network:
                'https://www.googleapis.com/compute/v1/projects/google.com:test-project/global/networks/default-auto',
              ipCidrRange: '10.151.0.0/20',
              privateIpGoogleAccess: false
            },
            {
              name: 'other-network-subnet',
              network:
                'https://www.googleapis.com/compute/v1/projects/google.com:test-project/global/networks/other-vpc',
              ipCidrRange: '10.152.0.0/20',
              privateIpGoogleAccess: true
            }
          ]
        })
      });

      const result = await service.getSubnetworks(
        'default-auto',
        'google.com:test-project',
        'us-central1'
      );

      expect(result).toEqual([
        { name: 'default-auto', ipCidrRange: '10.150.0.0/20' },
        { name: 'ipv6-subnet', ipCidrRange: '2600:1900::/64' }
      ]);
    });

    it('returns empty list without emitting an error notification when no Private Google Access subnetworks exist', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      try {
        const service = new RuntimeProfileService(false);
        (authApi as jest.Mock).mockResolvedValue({
          access_token: 'live-token',
          project_id: 'google.com:test-project',
          region_id: 'us-east4'
        });
        (loggedFetch as jest.Mock).mockResolvedValue({
          json: jest.fn().mockResolvedValue({
            items: [
              {
                name: 'no-pga-subnet',
                network:
                  'https://www.googleapis.com/compute/v1/projects/google.com:test-project/global/networks/network2',
                ipCidrRange: '10.151.0.0/20',
                privateIpGoogleAccess: false
              }
            ]
          })
        });

        const result = await service.getSubnetworks(
          'network2',
          'google.com:test-project',
          'us-east4'
        );

        expect(result).toEqual([]);
        expect(notifySpy).not.toHaveBeenCalled();
      } finally {
        notifySpy.mockRestore();
      }
    });

    it('does not emit an error notification when getNetworkFromSubnetwork returns 404', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      try {
        const service = new RuntimeProfileService(false);
        (authApi as jest.Mock).mockResolvedValue({
          access_token: 'live-token',
          project_id: 'google.com:test-project',
          region_id: 'us-east4'
        });
        (loggedFetch as jest.Mock).mockResolvedValue({
          json: jest.fn().mockResolvedValue({
            error: {
              code: 404,
              message:
                "The resource 'projects/google.com:test-project/regions/us-east4/subnetworks/default' was not found"
            }
          })
        });

        const result = await service.getNetworkFromSubnetwork(
          'default',
          'google.com:test-project',
          'us-east4'
        );

        expect(result).toBe('');
        expect(notifySpy).not.toHaveBeenCalled();
      } finally {
        notifySpy.mockRestore();
      }
    });
  });

  describe('getSharedVpcHostProject', () => {
    const mockCredentials = () => {
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'service-project',
        region_id: 'us-central1'
      });
    };

    it('returns empty string in mock mode', async () => {
      const service = new RuntimeProfileService(true);
      await expect(service.getSharedVpcHostProject()).resolves.toBe('');
      expect(loggedFetch).not.toHaveBeenCalled();
    });

    it('returns the host project name from getXpnHost', async () => {
      const service = new RuntimeProfileService(false);
      mockCredentials();
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        text: jest
          .fn()
          .mockResolvedValue(JSON.stringify({ name: 'google.com:host-vpc' }))
      });

      const result = await service.getSharedVpcHostProject(
        'service-project',
        'us-central1'
      );

      expect(result).toBe('google.com:host-vpc');
      expect(loggedFetch).toHaveBeenCalledTimes(1);
      expect((loggedFetch as jest.Mock).mock.calls[0][0]).toContain(
        '/service-project/getXpnHost'
      );
    });

    it.each([
      ['empty body (no host project)', ''],
      [
        'API error payload',
        JSON.stringify({ error: { code: 403, message: 'Permission denied' } })
      ],
      ['payload without name', JSON.stringify({})]
    ])(
      'returns empty string without notifying when getXpnHost returns %s',
      async (_label, body) => {
        const notifySpy = jest
          .spyOn(Notification, 'emit')
          .mockImplementation(() => 'id');
        try {
          const service = new RuntimeProfileService(false);
          mockCredentials();
          (loggedFetch as jest.Mock).mockResolvedValueOnce({
            text: jest.fn().mockResolvedValue(body)
          });

          const result = await service.getSharedVpcHostProject(
            'service-project',
            'us-central1'
          );

          expect(result).toBe('');
          expect(notifySpy).not.toHaveBeenCalled();
        } finally {
          notifySpy.mockRestore();
        }
      }
    );

    it('returns empty string without notifying when the request throws', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      try {
        const service = new RuntimeProfileService(false);
        mockCredentials();
        (loggedFetch as jest.Mock).mockRejectedValueOnce(
          new Error('network down')
        );

        const result = await service.getSharedVpcHostProject(
          'service-project',
          'us-central1'
        );

        expect(result).toBe('');
        expect(notifySpy).not.toHaveBeenCalled();
      } finally {
        notifySpy.mockRestore();
        consoleErrorSpy.mockRestore();
      }
    });

    it('returns empty string when credentials are missing', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({ project_id: 'p' });

      await expect(service.getSharedVpcHostProject('p')).resolves.toBe('');
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });

  describe('getSharedVpcSubnetworks', () => {
    it('returns usable shared VPC subnetworks with ipCidrRange or ipv6CidrRange filtered by target region', async () => {
      const service = new RuntimeProfileService(false);
      (authApi as jest.Mock).mockResolvedValue({
        access_token: 'live-token',
        project_id: 'service-project',
        region_id: 'us-central1'
      });
      (loggedFetch as jest.Mock)
        .mockResolvedValueOnce({
          text: jest
            .fn()
            .mockResolvedValue(JSON.stringify({ name: 'google.com:host-vpc' }))
        })
        .mockResolvedValueOnce({
          json: jest.fn().mockResolvedValue({
            items: [
              {
                subnetwork:
                  'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-central1/subnetworks/shared-subnet-1',
                ipCidrRange: '10.200.0.0/20'
              },
              {
                subnetwork:
                  'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-central1/subnetworks/shared-ipv6',
                ipv6CidrRange: '2600:1900::/64'
              },
              {
                subnetwork:
                  'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-east1/subnetworks/other-region-subnet',
                ipCidrRange: '10.201.0.0/20'
              },
              {
                subnetwork:
                  'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-central1/subnetworks/shared-no-cidr'
              }
            ]
          })
        });

      const result = await service.getSharedVpcSubnetworks(
        'service-project',
        'us-central1'
      );

      expect(result).toEqual({
        hostProjectId: 'google.com:host-vpc',
        subnetworks: [
          { name: 'shared-subnet-1', ipCidrRange: '10.200.0.0/20' },
          { name: 'shared-ipv6', ipCidrRange: '2600:1900::/64' },
          { name: 'shared-no-cidr' }
        ]
      });
    });

    it('returns empty subnetworks early and emits error notification when listUsable returns an API error', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      try {
        const service = new RuntimeProfileService(false);
        (authApi as jest.Mock).mockResolvedValue({
          access_token: 'live-token',
          project_id: 'service-project',
          region_id: 'us-central1'
        });
        (loggedFetch as jest.Mock)
          .mockResolvedValueOnce({
            text: jest
              .fn()
              .mockResolvedValue(
                JSON.stringify({ name: 'google.com:host-vpc' })
              )
          })
          .mockResolvedValueOnce({
            json: jest.fn().mockResolvedValue({
              error: { code: 403, message: 'Permission denied' },
              items: [
                {
                  subnetwork:
                    'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-central1/subnetworks/should-ignore'
                }
              ]
            })
          });

        const result = await service.getSharedVpcSubnetworks(
          'service-project',
          'us-central1'
        );

        expect(result).toEqual({
          hostProjectId: 'google.com:host-vpc',
          subnetworks: []
        });
        expect(notifySpy).toHaveBeenCalledWith(
          'Permission denied',
          'error',
          expect.any(Object)
        );
      } finally {
        notifySpy.mockRestore();
      }
    });
  });
});
