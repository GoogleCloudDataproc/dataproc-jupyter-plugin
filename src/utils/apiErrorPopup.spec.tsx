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
import ApiEnableDialog from './apiErrorPopup';

describe('ApiEnableDialog', () => {
  let container: HTMLDivElement;
  let root: Root;
  let windowOpenSpy: jest.SpyInstance;

  const enableLink =
    'https://console.developers.google.com/apis/api/dataproc.googleapis.com/overview?project=test-project';

  const getButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(document.body.querySelectorAll('button')).find(
      btn => btn.textContent === label
    );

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

  it('does not render dialog content when open is false', () => {
    act(() => {
      root.render(
        <ApiEnableDialog
          open={false}
          onCancel={jest.fn()}
          onEnable={jest.fn()}
          enableLink={enableLink}
        />
      );
    });

    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders default title, message, and action buttons when open is true', () => {
    act(() => {
      root.render(
        <ApiEnableDialog
          open={true}
          onCancel={jest.fn()}
          onEnable={jest.fn()}
          enableLink={enableLink}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('API Not Enabled');
    expect(dialog?.textContent).toContain(
      'The Cloud Dataproc API is not enabled for this project.'
    );
    expect(getButton('Cancel')).toBeDefined();
    expect(getButton('Enable')).toBeDefined();
  });

  it('renders custom title and message when provided', () => {
    act(() => {
      root.render(
        <ApiEnableDialog
          open={true}
          onCancel={jest.fn()}
          onEnable={jest.fn()}
          title="Metastore API Disabled"
          message="Please enable the Dataproc Metastore API to continue."
          enableLink={enableLink}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Metastore API Disabled');
    expect(dialog?.textContent).toContain(
      'Please enable the Dataproc Metastore API to continue.'
    );
  });

  it('calls onCancel when Cancel button is clicked', () => {
    const onCancel = jest.fn();
    const onEnable = jest.fn();

    act(() => {
      root.render(
        <ApiEnableDialog
          open={true}
          onCancel={onCancel}
          onEnable={onEnable}
          enableLink={enableLink}
        />
      );
    });

    act(() => {
      getButton('Cancel')?.click();
    });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onEnable).not.toHaveBeenCalled();
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it('opens enableLink in a new tab and calls onEnable when Enable button is clicked', () => {
    const onCancel = jest.fn();
    const onEnable = jest.fn();

    act(() => {
      root.render(
        <ApiEnableDialog
          open={true}
          onCancel={onCancel}
          onEnable={onEnable}
          enableLink={enableLink}
        />
      );
    });

    act(() => {
      getButton('Enable')?.click();
    });

    expect(windowOpenSpy).toHaveBeenCalledWith(enableLink, '_blank');
    expect(onEnable).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel when the dialog is dismissed with Escape', () => {
    const onCancel = jest.fn();

    act(() => {
      root.render(
        <ApiEnableDialog
          open={true}
          onCancel={onCancel}
          onEnable={jest.fn()}
          enableLink={enableLink}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    act(() => {
      dialog?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
    });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
