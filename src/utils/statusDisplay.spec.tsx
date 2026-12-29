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

jest.mock('@jupyterlab/ui-components', () => ({
  LabIcon: class MockLabIcon {
    name: string;
    react: React.FC<{ tag?: string; className?: string }>;
    constructor({ name }: { name: string; svgstr: string }) {
      this.name = name;
      this.react = ({ className }) => (
        <div data-icon={name} className={className} />
      );
    }
  }
}));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { statusDisplay } from './statusDisplay';
import {
  STATUS_CANCELLED,
  STATUS_CREATING,
  STATUS_DELETING,
  STATUS_FAIL,
  STATUS_PENDING,
  STATUS_PROVISIONING,
  STATUS_RUNNING,
  STATUS_STARTING,
  STATUS_STOPPING,
  STATUS_SUCCESS
} from './const';

describe('statusDisplay', () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderStatus = (status: string) => {
    act(() => {
      root.render(<>{statusDisplay(status)}</>);
    });
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it.each([
    [STATUS_CANCELLED, 'launcher:stop-icon', 'cancelled'],
    [STATUS_RUNNING, 'launcher:cluster-running-icon', 'running'],
    [STATUS_SUCCESS, 'launcher:succeeded-icon', 'succeeded'],
    [STATUS_FAIL, 'launcher:cluster-error-icon', 'failed']
  ])(
    'renders the %s icon (%s) and lowercase label "%s"',
    (status, expectedIcon, expectedLabel) => {
      renderStatus(status);

      expect(
        container.querySelector('.cluster-detail-status-parent')
      ).not.toBeNull();
      const iconEl = container.querySelector(`[data-icon="${expectedIcon}"]`);
      expect(iconEl).not.toBeNull();
      expect(iconEl?.className).toBe('logo-alignment-style');
      expect(container.querySelectorAll('[data-icon]')).toHaveLength(1);
      expect(container.querySelector('[data-testid="loader"]')).toBeNull();
      expect(container.querySelector('.cluster-status')?.textContent).toBe(
        expectedLabel
      );
    }
  );

  it.each([
    [STATUS_PROVISIONING, 'provisioning'],
    [STATUS_CREATING, 'creating'],
    [STATUS_STARTING, 'starting'],
    [STATUS_STOPPING, 'stopping'],
    [STATUS_PENDING, 'pending'],
    [STATUS_DELETING, 'deleting']
  ])(
    'renders a loading spinner for transitional status %s',
    (status, expectedLabel) => {
      renderStatus(status);

      const loader = container.querySelector('[data-testid="loader"]');
      expect(loader).not.toBeNull();
      expect(loader?.getAttribute('aria-label')).toBe('Loading Spinner');
      expect(container.querySelector('[data-icon]')).toBeNull();
      expect(container.querySelector('.cluster-status')?.textContent).toBe(
        expectedLabel
      );
    }
  );

  it('renders only lowercase text for an unrecognized status', () => {
    renderStatus('CUSTOM_STATE');

    expect(container.querySelector('[data-icon]')).toBeNull();
    expect(container.querySelector('[data-testid="loader"]')).toBeNull();
    expect(container.querySelector('.cluster-status')?.textContent).toBe(
      'custom_state'
    );
  });
});
