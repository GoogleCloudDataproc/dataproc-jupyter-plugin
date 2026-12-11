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
import ErrorPopup from './errorPopup';

describe('ErrorPopup', () => {
  let container: HTMLDivElement;
  let root: Root;
  let windowOpenSpy: jest.SpyInstance;

  const getButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(document.body.querySelectorAll('button')).find(
      btn => btn.textContent === label
    );

  const getContentText = (): string | null => {
    const dialog = document.body.querySelector('[role="dialog"]');
    return dialog?.querySelector('p')?.textContent ?? null;
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    windowOpenSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    windowOpenSpy.mockRestore();
  });

  it('does not render dialog when errorPopupOpen is false', () => {
    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={false}
          errorMsg="Something went wrong"
          onCancel={jest.fn()}
        />
      );
    });

    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders plain error message without Authorize button when there is no https URL', () => {
    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg="Cluster creation failed due to quota."
          onCancel={jest.fn()}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Error');
    expect(getContentText()).toBe('Cluster creation failed due to quota.');
    expect(getButton('Authorize')).toBeUndefined();
    expect(getButton('Close')).toBeDefined();
  });

  it('ignores non-https URLs and does not show Authorize button', () => {
    const errorMsg = 'See http://example.com/help for details.';

    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg={errorMsg}
          onCancel={jest.fn()}
        />
      );
    });

    expect(getContentText()).toBe(errorMsg);
    expect(getButton('Authorize')).toBeUndefined();
  });

  it('strips https URL from generic error messages and opens it when Authorize is clicked', () => {
    const authUrl = 'https://console.cloud.google.com/authorize?token=abc123';
    const errorMsg = `Additional authorization required: ${authUrl}`;

    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg={errorMsg}
          onCancel={jest.fn()}
        />
      );
    });

    expect(getContentText()).toBe('Additional authorization required:');
    const authorizeBtn = getButton('Authorize');
    expect(authorizeBtn).toBeDefined();

    act(() => {
      authorizeBtn?.click();
    });

    expect(windowOpenSpy).toHaveBeenCalledWith(
      authUrl,
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('rewrites Dataproc end-user credential permission message when an https URL is present', () => {
    const authUrl = 'https://accounts.google.com/o/oauth2/auth?scope=cloud';
    const errorMsg =
      'Dataproc does not have the necessary permissions to run your workload using end user credentials. Please visit the following link to grant the permissions and retry: ' +
      authUrl;

    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg={errorMsg}
          onCancel={jest.fn()}
        />
      );
    });

    expect(getContentText()).toBe(
      'Dataproc does not have the necessary permissions to run your workload using end user credentials. Please Authorize to grant permissions and retry.'
    );
    expect(getButton('Authorize')).toBeDefined();

    act(() => {
      getButton('Authorize')?.click();
    });

    expect(windowOpenSpy).toHaveBeenCalledWith(
      authUrl,
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('keeps Dataproc permission message unchanged when no https URL is present', () => {
    const errorMsg =
      'Dataproc does not have the necessary permissions to run your workload using end user credentials. Please visit the following link to grant the permissions and retry:';

    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg={errorMsg}
          onCancel={jest.fn()}
        />
      );
    });

    expect(getContentText()).toBe(errorMsg);
    expect(getButton('Authorize')).toBeUndefined();
  });

  it('calls onCancel when Close button is clicked or Escape is pressed', () => {
    const onCancel = jest.fn();

    act(() => {
      root.render(
        <ErrorPopup
          errorPopupOpen={true}
          errorMsg="Unexpected error"
          onCancel={onCancel}
        />
      );
    });

    act(() => {
      getButton('Close')?.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    const dialog = document.body.querySelector('[role="dialog"]');
    act(() => {
      dialog?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
    });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
