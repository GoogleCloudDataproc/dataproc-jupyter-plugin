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

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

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

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import RuntimeProfileList from './runtimeProfileList';
import {
  RUNTIME_PROFILE_UPDATED_EVENT,
  RuntimeProfileService
} from './runtimeProfileService';
import { Notification } from '@jupyterlab/apputils';
import { eventEmitter } from '../utils/signalEmitter';
import { authApi } from '../utils/utils';

jest.mock('../utils/utils', () => ({
  ...jest.requireActual('../utils/utils'),
  authApi: jest.fn().mockResolvedValue({
    project_id: 'test-project',
    region_id: 'us-central1',
    access_token: 'test-token',
    config_error: 0,
    login_error: 0
  })
}));

jest.mock('@jupyterlab/apputils', () => ({
  ...jest.requireActual('@jupyterlab/apputils'),
  Notification: {
    emit: jest.fn()
  }
}));

describe('RuntimeProfileList Component', () => {
  let container: HTMLDivElement;
  let root: Root;

  const mockTemplates = [
    {
      name: 'projects/test-project/locations/us-central1/sessionTemplates/profile-1',
      description: 'Short description',
      jupyterSession: { kernel: 'PYTHON', displayName: 'Profile 1 Display' },
      environmentConfig: {
        executionConfig: {
          subnetworkUri: 'default'
        }
      },
      runtimeConfig: {
        version: '2.2',
        properties: {
          'dataproc.tier': 'premium',
          'spark.dataproc.engine': 'lightningEngine'
        }
      },
      creator: 'alice@example.com',
      updateTime: '2025-01-15T10:00:00Z'
    },
    {
      name: 'projects/test-project/locations/us-east1/sessionTemplates/profile-2',
      description:
        'A very long description that exceeds forty characters and should be truncated in the table view',
      jupyterSession: { kernel: 'PYTHON', displayName: 'Profile 2 Display' },
      runtimeConfig: {
        version: '2.1'
      },
      creator: 'bob@example.com',
      updateTime: 'invalid-date'
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    jest
      .spyOn(RuntimeProfileService, 'fetchRuntimeProfiles')
      .mockResolvedValue({
        templates: mockTemplates,
        nextPageToken: 'next-token-123'
      });

    jest
      .spyOn(RuntimeProfileService, 'deleteRuntimeProfile')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('should fetch and display runtime profiles in table with pagination footer', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledWith('');
    expect(
      container.querySelector('.settings-header-title')?.textContent
    ).toContain('Runtime Profiles');
    const headers = Array.from(
      container.querySelectorAll('.runtime-profile-table thead th')
    ).map(th => th.textContent);
    expect(headers).toEqual([
      'Name',
      'Display name',
      'Region',
      'Runtime version',
      'Tier',
      'Engine',
      'Last used',
      'Creator',
      'Description',
      'Actions'
    ]);
    const firstRowCells = Array.from(
      container.querySelectorAll('.runtime-profile-table tbody tr:first-child td')
    );
    expect(firstRowCells[0]?.textContent).toBe('profile-1');
    expect(
      firstRowCells[0]?.querySelector('.profile-name-button-link')?.getAttribute('title')
    ).toBe('profile-1');
    expect(firstRowCells[1]?.textContent).toBe('Profile 1 Display');
    expect(firstRowCells[1]?.getAttribute('title')).toBe('Profile 1 Display');
    expect(container.textContent).toContain('us-central1');
    expect(container.textContent).toContain('Premium');
    expect(container.textContent).toContain('Lightning Engine');
    expect(container.textContent).toContain('profile-2');
    expect(container.textContent).toContain('Profile 2 Display');
    expect(container.textContent).toContain('Standard');
    expect(container.textContent).toContain('Default');
    expect(container.textContent).toContain('Showing 1 – 2 profiles');
  });

  it('should execute create-runtime-profile-component command when Create button is clicked', async () => {
    const mockApp: any = {
      commands: {
        execute: jest.fn()
      }
    };

    await act(async () => {
      root.render(<RuntimeProfileList app={mockApp} />);
    });

    const createBtn = Array.from(container.querySelectorAll('button')).find(
      btn => btn.textContent?.includes('Create runtime profile')
    ) as HTMLButtonElement;

    expect(createBtn).toBeDefined();

    act(() => {
      createBtn.click();
    });

    expect(mockApp.commands.execute).toHaveBeenCalledWith(
      'create-runtime-profile-component'
    );
  });

  it('should re-fetch profiles when Refresh button is clicked', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledTimes(1);

    const refreshBtn = Array.from(container.querySelectorAll('button')).find(
      btn => btn.textContent?.includes('Refresh')
    ) as HTMLButtonElement;

    expect(refreshBtn).toBeDefined();

    await act(async () => {
      refreshBtn.click();
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledTimes(2);
    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenLastCalledWith(
      ''
    );
  });

  it('should ignore stale out-of-order fetch response when Refresh triggers a newer request', async () => {
    let resolveFirstFetch!: (value: any) => void;
    const firstFetchPromise = new Promise(resolve => {
      resolveFirstFetch = resolve;
    });

    (RuntimeProfileService.fetchRuntimeProfiles as jest.Mock)
      .mockReset()
      .mockReturnValueOnce(firstFetchPromise)
      .mockResolvedValueOnce({
        templates: [mockTemplates[0]],
        nextPageToken: ''
      });

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const refreshBtn = Array.from(container.querySelectorAll('button')).find(
      btn => btn.textContent?.includes('Refresh')
    ) as HTMLButtonElement;

    await act(async () => {
      refreshBtn.click();
    });

    expect(container.textContent).toContain('profile-1');
    expect(container.textContent).not.toContain('profile-2');

    // Now resolve the older first request with stale data (both profile-1 and profile-2)
    await act(async () => {
      resolveFirstFetch({
        templates: mockTemplates,
        nextPageToken: 'stale-token'
      });
    });

    // Stale response must be ignored; only profile-1 remains
    expect(container.textContent).toContain('profile-1');
    expect(container.textContent).not.toContain('profile-2');
  });

  it('should open custom centered delete modal via portal and delete profile on confirmation', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    // Open action menu dropdown on first row
    const actionTriggers = container.querySelectorAll('.actions-cell span');
    expect(actionTriggers.length).toBeGreaterThan(0);

    act(() => {
      (actionTriggers[0] as HTMLElement).click();
    });

    const deleteOption = container.querySelector(
      '.dropdown-content.show div'
    ) as HTMLElement;
    expect(deleteOption).toBeDefined();
    expect(deleteOption.textContent).toBe('Delete');

    // Click Delete option to open modal
    act(() => {
      deleteOption.click();
    });

    // Modal is rendered in document.body via createPortal
    const modalTitle = document.body.querySelector(
      '.delete-profile-modal-title'
    );
    const modalBanner = document.body.querySelector(
      '.delete-profile-modal-banner'
    );
    const modalBody = document.body.querySelector('.delete-profile-modal-body');

    expect(modalTitle?.textContent).toBe('Delete Runtime Profile');
    expect(modalBanner?.textContent).toContain(
      'This operation cannot be undone.'
    );
    expect(modalBody?.textContent).toContain(
      'Do you want to delete runtime profile profile-1?'
    );

    const modalButtons = Array.from(
      document.body.querySelectorAll('.delete-profile-modal-btn')
    );
    const confirmDeleteBtn = modalButtons.find(
      btn => btn.textContent === 'Delete'
    ) as HTMLButtonElement;

    expect(confirmDeleteBtn).toBeDefined();

    await act(async () => {
      confirmDeleteBtn.click();
    });

    expect(RuntimeProfileService.deleteRuntimeProfile).toHaveBeenCalledWith(
      'projects/test-project/locations/us-central1/sessionTemplates/profile-1',
      'profile-1'
    );
    expect(Notification.emit).toHaveBeenCalledWith(
      'profile-1 is deleted successfully',
      'success',
      { autoClose: 5000 }
    );
  });

  it('should close delete modal when Cancel or backdrop is clicked without deleting', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const actionTriggers = container.querySelectorAll('.actions-cell span');
    act(() => {
      (actionTriggers[0] as HTMLElement).click();
    });

    const deleteOption = container.querySelector(
      '.dropdown-content.show div'
    ) as HTMLElement;
    act(() => {
      deleteOption.click();
    });

    expect(document.body.querySelector('.delete-profile-modal')).not.toBeNull();

    const backdrop = document.body.querySelector(
      '.delete-profile-modal-backdrop'
    ) as HTMLElement;
    act(() => {
      backdrop.click();
    });

    expect(document.body.querySelector('.delete-profile-modal')).toBeNull();
    expect(RuntimeProfileService.deleteRuntimeProfile).not.toHaveBeenCalled();
  });

  it('should fall back to previous page when deleting the last remaining profile on page > 0', async () => {
    (RuntimeProfileService.fetchRuntimeProfiles as jest.Mock)
      .mockReset()
      .mockResolvedValueOnce({
        templates: mockTemplates,
        nextPageToken: 'token-page-2'
      })
      .mockResolvedValueOnce({
        templates: [mockTemplates[0]],
        nextPageToken: ''
      })
      .mockResolvedValueOnce({
        templates: mockTemplates,
        nextPageToken: 'token-page-2'
      });

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const nextBtn = container.querySelectorAll(
      '.pagination-btn'
    )[1] as HTMLElement;
    await act(async () => {
      nextBtn.click();
    });

    expect(container.querySelector('.table-footer')?.textContent).toContain(
      'Showing 3 – 3 profiles'
    );

    const actionTriggers = container.querySelectorAll('.actions-cell span');
    act(() => {
      (actionTriggers[0] as HTMLElement).click();
    });

    const deleteOption = container.querySelector(
      '.dropdown-content.show div'
    ) as HTMLElement;
    act(() => {
      deleteOption.click();
    });

    const confirmDeleteBtn = Array.from(
      document.body.querySelectorAll('.delete-profile-modal-btn')
    ).find(btn => btn.textContent === 'Delete') as HTMLButtonElement;

    await act(async () => {
      confirmDeleteBtn.click();
    });

    expect(container.querySelector('.table-footer')?.textContent).toContain(
      'Showing 1 – 2 profiles'
    );
  });

  it('should update pagination range accurately when navigating next and previous pages', async () => {
    (RuntimeProfileService.fetchRuntimeProfiles as jest.Mock)
      .mockReset()
      .mockResolvedValueOnce({
        templates: mockTemplates,
        nextPageToken: 'token-page-2'
      })
      .mockResolvedValueOnce({
        templates: mockTemplates,
        nextPageToken: ''
      })
      .mockResolvedValueOnce({
        templates: mockTemplates,
        nextPageToken: 'token-page-2'
      });

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const footer = container.querySelector('.table-footer');
    expect(footer?.textContent).toContain('Showing 1 – 2 profiles');

    const paginationButtons = container.querySelectorAll('.pagination-btn');
    const nextBtn = paginationButtons[1] as HTMLElement;

    await act(async () => {
      nextBtn.click();
    });

    const footerPage2 = container.querySelector('.table-footer');
    expect(footerPage2?.textContent).toContain('Showing 3 – 4 profiles');

    const prevBtn = container.querySelectorAll(
      '.pagination-btn'
    )[0] as HTMLElement;
    await act(async () => {
      prevBtn.click();
    });

    const footerPage1Again = container.querySelector('.table-footer');
    expect(footerPage1Again?.textContent).toContain('Showing 1 – 2 profiles');
  });

  it('should display empty state and emit error notification when fetchRuntimeProfiles fails', async () => {
    (
      RuntimeProfileService.fetchRuntimeProfiles as jest.Mock
    ).mockRejectedValueOnce(new Error('API unavailable'));

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const emptyMsg = container.querySelector('.no-profiles-message');
    expect(emptyMsg?.textContent).toBe('No rows to display');
    expect(container.querySelector('.runtime-profile-table')).toBeNull();
    expect(Notification.emit).toHaveBeenCalledWith(
      expect.stringContaining('Failed to fetch runtime profiles:'),
      'error',
      { autoClose: 5000 }
    );
  });

  it('should show config message without fetching when region or project is not configured', async () => {
    (authApi as jest.Mock).mockResolvedValueOnce({
      project_id: 'test-project',
      region_id: {} as unknown as string,
      access_token: 'test-token',
      config_error: 1,
      login_error: 0
    });

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).not.toHaveBeenCalled();
    expect(Notification.emit).not.toHaveBeenCalled();
    expect(container.querySelector('.no-profiles-message')?.textContent).toBe(
      'Configure a project and region in Common settings'
    );
    expect(container.querySelector('.runtime-profile-table')).toBeNull();
  });

  it('should show config message without fetching when project is missing', async () => {
    (authApi as jest.Mock).mockResolvedValueOnce({
      project_id: '' as string,
      region_id: 'us-central1',
      access_token: 'test-token',
      config_error: 1,
      login_error: 0
    });

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).not.toHaveBeenCalled();
    expect(container.querySelector('.no-profiles-message')?.textContent).toBe(
      'Configure a project and region in Common settings'
    );
  });

  it('should emit error notification when deleteRuntimeProfile fails', async () => {
    (
      RuntimeProfileService.deleteRuntimeProfile as jest.Mock
    ).mockRejectedValueOnce(new Error('Delete denied'));

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const actionTriggers = container.querySelectorAll('.actions-cell span');
    act(() => {
      (actionTriggers[0] as HTMLElement).click();
    });

    const deleteOption = container.querySelector(
      '.dropdown-content.show div'
    ) as HTMLElement;
    act(() => {
      deleteOption.click();
    });

    const confirmDeleteBtn = Array.from(
      document.body.querySelectorAll('.delete-profile-modal-btn')
    ).find(btn => btn.textContent === 'Delete') as HTMLButtonElement;

    await act(async () => {
      confirmDeleteBtn.click();
    });

    expect(Notification.emit).toHaveBeenCalledWith(
      expect.stringContaining('Failed to delete profile-1:'),
      'error',
      { autoClose: 5000 }
    );
  });

  it('should close action dropdown when clicking outside on document', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    const actionTriggers = container.querySelectorAll('.actions-cell span');
    act(() => {
      (actionTriggers[0] as HTMLElement).click();
    });

    expect(container.querySelector('.dropdown-content.show')).not.toBeNull();

    act(() => {
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.querySelector('.dropdown-content.show')).toBeNull();
  });

  it('should open RuntimeProfileDetails on profile click or keyboard Enter/Space and return on Back click', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    act(() => {
      (
        container.querySelector('.profile-name-button-link') as HTMLElement
      ).click();
    });

    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Resource details');
    expect(container.textContent).toContain('Basic Information');
    expect(container.textContent).toContain('alice@example.com');

    const clickBack = () =>
      act(() => {
        (
          container.querySelector(
            '.runtime-profile-details-back-btn'
          ) as HTMLButtonElement
        ).click();
      });

    clickBack();
    expect(container.querySelector('.runtime-profile-table')).not.toBeNull();

    for (const key of ['Enter', ' ']) {
      act(() => {
        container
          .querySelector('.profile-name-button-link')
          ?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
      expect(container.textContent).toContain('Resource details');
      clickBack();
      expect(container.querySelector('.runtime-profile-table')).not.toBeNull();
    }
  });

  const openFirstProfileDetails = () =>
    act(() => {
      (
        container.querySelector('.profile-name-button-link') as HTMLElement
      ).click();
    });

  it('should open the selected profile in the runtime profile form in edit mode when Edit is clicked', async () => {
    const mockApp: any = {
      commands: {
        execute: jest.fn()
      }
    };
    await act(async () => {
      root.render(<RuntimeProfileList app={mockApp} />);
    });
    openFirstProfileDetails();

    const editBtn = Array.from(
      container.querySelectorAll('.secondary-action-btn')
    ).find(btn => btn.textContent?.includes('Edit')) as HTMLButtonElement;
    expect(editBtn.disabled).toBe(false);

    act(() => {
      editBtn.click();
    });

    expect(mockApp.commands.execute).toHaveBeenCalledWith(
      'create-runtime-profile-component',
      { mode: 'edit', profile: mockTemplates[0] }
    );
  });

  it('should keep the Edit button disabled when there is no app to open the form', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });
    openFirstProfileDetails();

    const editBtn = Array.from(
      container.querySelectorAll('.secondary-action-btn')
    ).find(btn => btn.textContent?.includes('Edit')) as HTMLButtonElement;
    expect(editBtn.disabled).toBe(true);
  });

  it('should show the saved values in the open details view and refresh the list after an edit', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });
    openFirstProfileDetails();
    expect(container.textContent).toContain('Short description');

    await act(async () => {
      // An unrelated profile doesn't replace the open one
      eventEmitter.emit(RUNTIME_PROFILE_UPDATED_EVENT, {
        ...mockTemplates[1],
        description: 'Other profile change'
      });
    });
    expect(container.textContent).not.toContain('Other profile change');

    await act(async () => {
      eventEmitter.emit(RUNTIME_PROFILE_UPDATED_EVENT, {
        ...mockTemplates[0],
        description: 'Updated description'
      });
    });

    expect(container.textContent).toContain('Resource details');
    expect(container.textContent).toContain('Updated description');
    expect(container.textContent).not.toContain('Short description');
    // Initial load plus one refresh per saved profile
    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledTimes(3);
  });

  it('should stop listening for profile updates after unmounting', async () => {
    await act(async () => {
      root.render(<RuntimeProfileList />);
    });
    act(() => {
      root.unmount();
    });
    // afterEach unmounts again, so give it a fresh root
    root = createRoot(container);

    eventEmitter.emit(RUNTIME_PROFILE_UPDATED_EVENT, mockTemplates[0]);
    expect(RuntimeProfileService.fetchRuntimeProfiles).toHaveBeenCalledTimes(1);
  });

  it('should show the API Not Enabled popup and disable Create on a 403', async () => {
    const errorResponse = { error: { code: 403, message: 'API disabled' } };
    (
      RuntimeProfileService.fetchRuntimeProfiles as jest.Mock
    ).mockRejectedValueOnce(
      Object.assign(new Error('API disabled'), { errorResponse })
    );

    await act(async () => {
      root.render(<RuntimeProfileList />);
    });

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'API Not Enabled'
    );
    expect(Notification.emit).not.toHaveBeenCalled();
    const createButton = container.querySelector(
      '.settings-header-actions button'
    ) as HTMLButtonElement;
    expect(createButton.textContent).toContain('Create runtime profile');
    expect(createButton.disabled).toBe(true);
  });
});
