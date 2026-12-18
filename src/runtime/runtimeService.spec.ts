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

import { Notification } from '@jupyterlab/apputils';
import { RuntimeService } from './runtimeService';
import { authApi, authenticatedFetch, loggedFetch } from '../utils/utils';
import { isValidSharedSubnetworkUri } from '../utils/const';

jest.mock('../utils/utils', () => ({
  ...jest.requireActual('../utils/utils'),
  authApi: jest.fn(),
  authenticatedFetch: jest.fn(),
  loggedFetch: jest.fn()
}));

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('RuntimeService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authApi as jest.Mock).mockResolvedValue({
      access_token: 'test-token',
      project_id: 'sc-20056-data-engine-dev',
      region_id: 'europe-west1'
    });
  });

  describe('listKeyRingsAPIService', () => {
    it('handles empty {} response without throwing and sets empty list', async () => {
      const setKeyRinglist = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValue({
        json: jest.fn().mockResolvedValue({})
      });

      await RuntimeService.listKeyRingsAPIService(setKeyRinglist);
      await flushPromises();

      expect(setKeyRinglist).toHaveBeenCalledWith([]);
    });

    it('handles 403 error response without throwing, emits notification, and sets empty list', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      const setKeyRinglist = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValue({
        json: jest.fn().mockResolvedValue({
          error: { code: 403, message: 'Permission denied on keyRings' }
        })
      });

      try {
        await RuntimeService.listKeyRingsAPIService(setKeyRinglist);
        await flushPromises();

        expect(setKeyRinglist).toHaveBeenCalledWith([]);
        expect(notifySpy).toHaveBeenCalledWith(
          'Permission denied on keyRings',
          'error',
          expect.any(Object)
        );
      } finally {
        notifySpy.mockRestore();
      }
    });

    it('maps keyRings when present', async () => {
      const setKeyRinglist = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValue({
        json: jest.fn().mockResolvedValue({
          keyRings: [
            {
              name: 'projects/p/locations/europe-west1/keyRings/my-ring-1'
            }
          ]
        })
      });

      await RuntimeService.listKeyRingsAPIService(setKeyRinglist);
      await flushPromises();

      expect(setKeyRinglist).toHaveBeenCalledWith(['my-ring-1']);
    });
  });

  describe('listKeysAPIService', () => {
    it('handles empty {} response without throwing and clears key selection', async () => {
      const setKeylist = jest.fn();
      const setKeySelected = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValue({
        json: jest.fn().mockResolvedValue({})
      });

      await RuntimeService.listKeysAPIService(
        'my-ring',
        setKeylist,
        setKeySelected
      );
      await flushPromises();

      expect(setKeylist).toHaveBeenCalledWith([]);
      expect(setKeySelected).toHaveBeenCalledWith('');
    });
  });

  describe('runtimeSharedProjectService & listSharedVPCService', () => {
    it('does not call listSharedVPCService with undefined when getXpnHost returns 403', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      const setProjectInfo = jest.fn();
      const setSharedSubNetworkList = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        text: jest.fn().mockResolvedValue(
          JSON.stringify({
            error: {
              code: 403,
              message: "Required 'compute.projects.get' permission"
            }
          })
        )
      });

      try {
        await RuntimeService.runtimeSharedProjectService(
          setProjectInfo,
          setSharedSubNetworkList
        );

        expect(loggedFetch).toHaveBeenCalledTimes(1);
        expect(setProjectInfo).not.toHaveBeenCalled();
        expect(setSharedSubNetworkList).toHaveBeenCalledWith([]);
        expect(notifySpy).toHaveBeenCalledWith(
          "Required 'compute.projects.get' permission",
          'error',
          expect.any(Object)
        );
      } finally {
        notifySpy.mockRestore();
      }
    });

    it('sets empty sharedSubNetworkList when getXpnHost returns empty body', async () => {
      const setProjectInfo = jest.fn();
      const setSharedSubNetworkList = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        text: jest.fn().mockResolvedValue('')
      });

      await RuntimeService.runtimeSharedProjectService(
        setProjectInfo,
        setSharedSubNetworkList
      );

      expect(loggedFetch).toHaveBeenCalledTimes(1);
      expect(setSharedSubNetworkList).toHaveBeenCalledWith([]);
    });

    it('never passes undefined to setSharedSubNetworkList when listUsable returns error or empty items', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      const setSharedSubNetworkList = jest.fn();

      try {
        // Guard against undefined projectName
        await RuntimeService.listSharedVPCService(
          undefined,
          setSharedSubNetworkList
        );
        expect(loggedFetch).not.toHaveBeenCalled();
        expect(setSharedSubNetworkList).toHaveBeenLastCalledWith([]);

        // 403 error from listUsable
        (loggedFetch as jest.Mock).mockResolvedValueOnce({
          json: jest.fn().mockResolvedValue({
            error: { code: 403, message: 'listUsable denied' }
          })
        });
        await RuntimeService.listSharedVPCService(
          'sc-8216-host-dev',
          setSharedSubNetworkList
        );
        expect(setSharedSubNetworkList).toHaveBeenLastCalledWith([]);

        // Empty {} response from listUsable
        (loggedFetch as jest.Mock).mockResolvedValueOnce({
          json: jest.fn().mockResolvedValue({})
        });
        await RuntimeService.listSharedVPCService(
          'sc-8216-host-dev',
          setSharedSubNetworkList
        );
        expect(setSharedSubNetworkList).toHaveBeenLastCalledWith([]);
      } finally {
        notifySpy.mockRestore();
      }
    });

    it('extracts shared subnetworks including domain-scoped host project IDs', async () => {
      const setSharedSubNetworkList = jest.fn();
      (loggedFetch as jest.Mock).mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({
          items: [
            {
              subnetwork:
                'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/europe-west1/subnetworks/shared-sub-eu'
            },
            {
              subnetwork:
                'https://www.googleapis.com/compute/v1/projects/google.com:host-vpc/regions/us-central1/subnetworks/other-region'
            }
          ]
        })
      });

      await RuntimeService.listSharedVPCService(
        'google.com:host-vpc',
        setSharedSubNetworkList
      );

      expect(setSharedSubNetworkList).toHaveBeenCalledWith(['shared-sub-eu']);
    });
  });

  describe('listNetworksAPIService', () => {
    it('resets networkList to [] and stops subnetwork loading when no networks exist', async () => {
      const notifySpy = jest
        .spyOn(Notification, 'emit')
        .mockImplementation(() => 'id');
      const setNetworklist = jest.fn();
      const setNetworkSelected = jest.fn();
      const setIsloadingNetwork = jest.fn();
      const setIsloadingSubNetwork = jest.fn();
      (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({})
      });

      try {
        await RuntimeService.listNetworksAPIService(
          setNetworklist,
          setNetworkSelected,
          undefined,
          setIsloadingNetwork,
          setIsloadingSubNetwork
        );

        expect(setNetworklist).toHaveBeenCalledWith([]);
        expect(setNetworkSelected).not.toHaveBeenCalled();
        expect(setIsloadingNetwork).toHaveBeenLastCalledWith(false);
        expect(setIsloadingSubNetwork).toHaveBeenLastCalledWith(false);
      } finally {
        notifySpy.mockRestore();
      }
    });
  });

  describe('isValidSharedSubnetworkUri', () => {
    it('accepts valid Shared VPC subnetwork URIs and rejects invalid or traversal inputs', () => {
      expect(
        isValidSharedSubnetworkUri(
          'projects/sc-8216-host-dev/regions/europe-west1/subnetworks/shared-sub-1'
        )
      ).toBe(true);
      expect(
        isValidSharedSubnetworkUri(
          'projects/google.com:host-vpc/regions/us-central1/subnetworks/sub-a'
        )
      ).toBe(true);
      expect(
        isValidSharedSubnetworkUri(
          'projects/../regions/europe-west1/subnetworks/bad'
        )
      ).toBe(false);
      expect(
        isValidSharedSubnetworkUri(
          'projects/host/regions/europe-west1/subnetworks/<script>alert(1)</script>'
        )
      ).toBe(false);
      expect(isValidSharedSubnetworkUri('shared-sub-only')).toBe(false);
      expect(isValidSharedSubnetworkUri('')).toBe(false);
    });
  });
});
