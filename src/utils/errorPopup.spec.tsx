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

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { PageConfig } from '@jupyterlab/coreutils';
import ErrorPopup from './errorPopup';

const PERMISSION_PREFIX =
  'Dataproc does not have the necessary permissions to run your workload using end user credentials. Please visit the following link to grant the permissions and retry:';

describe('ErrorPopup', () => {
  let container: HTMLDivElement;
  let root: Root;
  let getOptionSpy: jest.SpyInstance;
  let openSpy: jest.SpyInstance;

  const mockPageConfig = (options: Record<string, string> = {}) => {
    getOptionSpy.mockImplementation((key: string) => options[key] ?? '');
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    getOptionSpy = jest.spyOn(PageConfig, 'getOption');
    openSpy = jest.spyOn(window, 'open').mockImplementation();
    mockPageConfig();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    getOptionSpy.mockRestore();
    openSpy.mockRestore();
  });

  const renderPopup = async (errorMsg: string) => {
    await act(async () => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg={errorMsg}
          onCancel={jest.fn()}
        />
      );
    });
  };

  const getDialog = () => document.body.querySelector('[role="dialog"]');

  const getAuthorizeButton = () =>
    Array.from(getDialog()?.querySelectorAll('button') ?? []).find(
      b => b.textContent?.trim() === 'Authorize'
    ) as HTMLButtonElement | undefined;

  it('shows Authorize for a Dataproc permission error with global Console URL when unmanaged', async () => {
    const url = 'https://console.cloud.google.com/dataproc/consent?id=1';
    await renderPopup(`${PERMISSION_PREFIX} ${url}`);

    const button = getAuthorizeButton();
    expect(button).toBeDefined();
    expect(getDialog()?.textContent).toContain(
      'Please Authorize to grant permissions and retry.'
    );
    expect(getDialog()?.textContent).not.toContain(url);

    await act(async () => {
      button?.click();
    });
    expect(openSpy).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer');
  });

  it('shows Authorize when permission error URL matches configured jurisdictional Console origin', async () => {
    mockPageConfig({
      consoleOrigin: 'https://console.eu.cloud.google.com',
      consoleOriginManaged: 'true'
    });
    const url = 'https://console.eu.cloud.google.com/dataproc/consent?id=1';
    await renderPopup(`${PERMISSION_PREFIX} ${url}`);

    expect(getAuthorizeButton()).toBeDefined();
  });

  it('hides Authorize when permission error URL targets global Console on a jurisdictional host', async () => {
    mockPageConfig({
      consoleOrigin: 'https://console.eu.cloud.google.com',
      consoleOriginManaged: 'true'
    });
    const message = `${PERMISSION_PREFIX} https://console.cloud.google.com/dataproc/consent?id=1`;
    await renderPopup(message);

    expect(getAuthorizeButton()).toBeUndefined();
    expect(getDialog()?.textContent).toContain(message);
  });

  it('hides Authorize when permission error URL targets Console on a managed host without origin', async () => {
    mockPageConfig({ consoleOriginManaged: 'true' });
    const message = `${PERMISSION_PREFIX} https://console.cloud.google.com/dataproc/consent?id=1`;
    await renderPopup(message);

    expect(getAuthorizeButton()).toBeUndefined();
    expect(getDialog()?.textContent).toContain(message);
  });

  it('hides Authorize when permission error URL targets console.developers.google.com', async () => {
    const message = `${PERMISSION_PREFIX} https://console.developers.google.com/apis/api/dataproc.googleapis.com`;
    await renderPopup(message);

    expect(getAuthorizeButton()).toBeUndefined();
    expect(getDialog()?.textContent).toContain(message);
  });

  it('shows Authorize for a non-Console consent URL on a managed host', async () => {
    mockPageConfig({ consoleOriginManaged: 'true' });
    const url = 'https://accounts.google.com/o/oauth2/auth?client_id=123';
    await renderPopup(`${PERMISSION_PREFIX} ${url}`);

    expect(getAuthorizeButton()).toBeDefined();
  });

  it('hides Authorize for non-permission errors containing a Console URL', async () => {
    const message =
      'API disabled. Visit https://console.cloud.google.com/apis/library/dataproc.googleapis.com to enable.';
    await renderPopup(message);

    expect(getAuthorizeButton()).toBeUndefined();
    expect(getDialog()?.textContent).toContain(message);
  });

  it('renders plain error messages without URLs and no Authorize button', async () => {
    const message = 'Something went wrong.';
    await renderPopup(message);

    expect(getAuthorizeButton()).toBeUndefined();
    expect(getDialog()?.textContent).toContain(message);
  });
});
