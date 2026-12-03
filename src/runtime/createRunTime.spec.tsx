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

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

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

jest.mock('../utils/utils', () => ({
  ...jest.requireActual('../utils/utils'),
  authApi: jest.fn().mockResolvedValue({
    access_token: 'test-token',
    project_id: 'sc-20056-data-engine-dev',
    region_id: 'europe-west1'
  }),
  checkConfig: jest.fn(
    async (
      setLoggedIn: (v: boolean) => void,
      setConfigError: (v: boolean) => void,
      setLoginError: (v: boolean) => void
    ) => {
      setLoggedIn(true);
      setConfigError(false);
      setLoginError(false);
    }
  ),
  loggedFetch: jest.fn()
}));

jest.mock('mui-chips-input', () => ({
  MuiChipsInput: () => null
}));

import CreateRunTime from './createRunTime';
import { RuntimeService } from './runtimeService';
import { SHARED_SUBNETWORK_URI_MESSAGE } from '../utils/const';

describe('CreateRunTime (Legacy Runtime Template UI)', () => {
  let container: HTMLDivElement;
  let root: Root;

  const mockProps = {
    setOpenCreateTemplate: jest.fn(),
    selectedRuntimeClone: undefined,
    launcher: {} as any,
    app: { shell: { activeWidget: { close: jest.fn() } } } as any,
    fromPage: 'launcher',
    settingRegistry: {} as any,
    themeManager: {
      theme: 'JupyterLab Light',
      isLight: () => true
    } as any
  };

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    // Ensure crypto.getRandomValues exists in jsdom
    if (!window.crypto || !window.crypto.getRandomValues) {
      Object.defineProperty(window, 'crypto', {
        value: {
          getRandomValues: (arr: Uint32Array) => {
            arr[0] = 123456;
            return arr;
          }
        },
        configurable: true
      });
    }

    jest
      .spyOn(RuntimeService, 'displayUserInfoService')
      .mockResolvedValue(undefined);
    jest
      .spyOn(RuntimeService, 'listClustersAPIService')
      .mockResolvedValue(undefined);
    jest
      .spyOn(RuntimeService, 'listNetworksAPIService')
      .mockImplementation(
        async (
          setNetworklist,
          _setNetworkSelected,
          _selectedRuntimeClone,
          setIsloadingNetwork,
          setIsloadingSubNetwork
        ) => {
          setNetworklist([]);
          setIsloadingNetwork(false);
          setIsloadingSubNetwork(false);
        }
      );
    jest
      .spyOn(RuntimeService, 'runtimeSharedProjectService')
      .mockImplementation(async (_setProjectInfo, setSharedSubNetworkList) => {
        setSharedSubNetworkList([]);
      });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  it('does not call listKeyRingsAPIService on mount with default Google-managed encryption and calls it lazily when switching to customer-managed', async () => {
    const listKeyRingsSpy = jest
      .spyOn(RuntimeService, 'listKeyRingsAPIService')
      .mockImplementation(async setKeyRinglist => {
        setKeyRinglist([]);
      });

    await act(async () => {
      root.render(<CreateRunTime {...mockProps} />);
    });

    expect(listKeyRingsSpy).not.toHaveBeenCalled();

    // Click the Customer-managed encryption radio button
    const cmekRow = Array.from(
      container.querySelectorAll('.create-batch-radio')
    ).find(el =>
      el.textContent?.includes('Customer-managed encryption key (CMEK)')
    );
    const customerManagedRadio = cmekRow?.querySelector(
      'input[type="radio"]'
    ) as HTMLInputElement | null;
    expect(customerManagedRadio).not.toBeNull();

    await act(async () => {
      customerManagedRadio!.click();
    });

    expect(listKeyRingsSpy).toHaveBeenCalledTimes(1);
  });

  it('does not crash when local and shared networks are empty and allows manual Shared VPC subnetwork URI entry', async () => {
    jest
      .spyOn(RuntimeService, 'listKeyRingsAPIService')
      .mockResolvedValue(undefined);

    await act(async () => {
      root.render(<CreateRunTime {...mockProps} />);
    });

    // Clicking Primary network dropdown with empty networkList should not crash the form
    const primaryNetworkInput = Array.from(
      container.querySelectorAll('input')
    ).find(input =>
      input.parentElement?.parentElement?.textContent?.includes(
        'Primary network*'
      )
    ) as HTMLInputElement | undefined;
    expect(primaryNetworkInput).toBeDefined();
    await act(async () => {
      primaryNetworkInput!.focus();
      primaryNetworkInput!.click();
    });
    expect(container.textContent).toContain('Network Configuration');

    // Clicking "Networks shared from host project:" radio should not crash/unmount the form
    const sharedVpcRadio = container.querySelector(
      'input[type="radio"][value="sharedVpc"]'
    ) as HTMLInputElement;
    expect(sharedVpcRadio).not.toBeNull();
    await act(async () => {
      sharedVpcRadio.click();
    });

    expect(container.textContent).toContain(
      'No shared subnetworks are available in this region.'
    );

    // Fill required fields (Display name, Description) so Save button state depends only on Shared VPC network
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    const displayNameInput = Array.from(
      container.querySelectorAll('input[type="text"]')
    ).find(el =>
      el.closest('.MuiTextField-root')?.textContent?.includes('Display name*')
    ) as HTMLInputElement;
    const descriptionInput = Array.from(
      container.querySelectorAll('input[type="text"]')
    ).find(el =>
      el.closest('.MuiTextField-root')?.textContent?.includes('Description*')
    ) as HTMLInputElement;

    await act(async () => {
      nativeSetter?.call(displayNameInput, 'My Shared VPC Template');
      displayNameInput.dispatchEvent(new Event('input', { bubbles: true }));
      nativeSetter?.call(descriptionInput, 'Template description');
      descriptionInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const getSaveButton = () =>
      container.querySelector(
        '[aria-label="submit Batch"]'
      ) as HTMLElement | null;

    // Save is disabled while in select mode with empty sharedSubNetworkList
    expect(getSaveButton()?.className).toContain('submit-button-disable-style');

    // Switch to manual Shared VPC subnetwork URI radio
    const manualSharedVpcRadio = container.querySelector(
      'input[type="radio"][value="manualSharedVpc"]'
    ) as HTMLInputElement;
    expect(manualSharedVpcRadio).not.toBeNull();
    await act(async () => {
      manualSharedVpcRadio.click();
    });

    const manualUriInput = Array.from(
      container.querySelectorAll('input[type="text"]')
    ).find(el =>
      el
        .closest('.MuiTextField-root')
        ?.textContent?.includes('Enter subnetwork URI manually')
    ) as HTMLInputElement;
    expect(manualUriInput).not.toBeNull();

    // Invalid URI keeps Save disabled and displays format message
    await act(async () => {
      nativeSetter?.call(manualUriInput, 'invalid-subnet-uri');
      manualUriInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.textContent).toContain(SHARED_SUBNETWORK_URI_MESSAGE);
    expect(getSaveButton()?.className).toContain('submit-button-disable-style');

    // Valid full Shared VPC URI enables Save
    await act(async () => {
      nativeSetter?.call(
        manualUriInput,
        'projects/sc-8216-host-dev/regions/europe-west1/subnetworks/shared-sub-1'
      );
      manualUriInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(getSaveButton()?.className).toContain('submit-button-style');
  });

  it('edits a runtime template without runtimeConfig.properties or labels without crashing and keeps placeholder defaults empty', async () => {
    jest
      .spyOn(RuntimeService, 'listKeyRingsAPIService')
      .mockResolvedValue(undefined);
    jest
      .spyOn(RuntimeService, 'listNetworksFromSubNetworkAPIService')
      .mockResolvedValue(undefined);

    const templateWithoutProperties = {
      name: 'projects/sc-20056-data-engine-dev/locations/europe-west1/sessionTemplates/runtime-no-props',
      description: 'Template saved with default placeholders',
      creator: 'user@example.com',
      createTime: '2026-12-01T00:00:00Z',
      jupyterSession: { displayName: 'Default Template' },
      runtimeConfig: { version: '2.3' },
      environmentConfig: {
        executionConfig: {
          subnetworkUri: 'default',
          ttl: '3600s'
        }
      }
    };

    await act(async () => {
      root.render(
        <CreateRunTime
          {...mockProps}
          selectedRuntimeClone={templateWithoutProperties}
        />
      );
    });

    // Form stays mounted and displays template details
    expect(container.textContent).toContain('Serverless Runtime Template');

    // Expand Resource Allocation section and verify values stay empty with placeholders (not hardcoded defaults)
    const resourceAllocHeader = Array.from(
      container.querySelectorAll('.spark-properties-sub-header-parent')
    ).find(el => el.textContent?.includes('Resource Allocation'));
    const expandToggle = resourceAllocHeader?.querySelector(
      ':scope > .expand-icon'
    ) as HTMLElement | null;
    expect(expandToggle).not.toBeNull();

    await act(async () => {
      expandToggle!.click();
    });

    const driverCoresValueInput = Array.from(
      container.querySelectorAll('input')
    ).find(input => input.getAttribute('placeholder') === '4') as
      | HTMLInputElement
      | undefined;
    expect(driverCoresValueInput).toBeDefined();
    expect(driverCoresValueInput?.value).toBe('');
  });

  it('loads saved runtimeConfig.properties in edit mode even when template has no labels', async () => {
    jest
      .spyOn(RuntimeService, 'listKeyRingsAPIService')
      .mockResolvedValue(undefined);
    jest
      .spyOn(RuntimeService, 'listNetworksFromSubNetworkAPIService')
      .mockResolvedValue(undefined);

    const templateWithoutLabels = {
      name: 'projects/sc-20056-data-engine-dev/locations/europe-west1/sessionTemplates/runtime-no-labels',
      description: 'Template created without labels',
      creator: 'user@example.com',
      createTime: '2026-12-01T00:00:00Z',
      jupyterSession: { displayName: 'No Labels Template' },
      runtimeConfig: {
        version: '2.3',
        properties: {
          'spark.driver.cores': '8',
          'spark.custom.prop': 'custom-value'
        }
      },
      environmentConfig: {
        executionConfig: {
          subnetworkUri: 'default'
        }
      }
    };

    await act(async () => {
      root.render(
        <CreateRunTime
          {...mockProps}
          selectedRuntimeClone={templateWithoutLabels}
        />
      );
    });

    // Expand Resource Allocation and verify saved spark.driver.cores = '8' loaded
    const resourceAllocHeader = Array.from(
      container.querySelectorAll('.spark-properties-sub-header-parent')
    ).find(el => el.textContent?.includes('Resource Allocation'));
    const expandToggle = resourceAllocHeader?.querySelector(
      ':scope > .expand-icon'
    ) as HTMLElement | null;
    expect(expandToggle).not.toBeNull();

    await act(async () => {
      expandToggle!.click();
    });

    const driverCoresValueInput = Array.from(
      container.querySelectorAll('input')
    ).find(input => input.getAttribute('placeholder') === '4') as
      | HTMLInputElement
      | undefined;
    expect(driverCoresValueInput?.value).toBe('8');

    // Verify custom "Others" property was loaded too
    const inputValues = Array.from(container.querySelectorAll('input')).map(
      el => el.value
    );
    expect(inputValues).toContain('spark.custom.prop');
    expect(inputValues).toContain('custom-value');
  });
});
