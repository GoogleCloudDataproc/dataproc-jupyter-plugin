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
    jest.restoreAllMocks();
  });

  it('shows Enable button and opens enableLink when provided', async () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation();
    const onEnable = jest.fn();
    const link =
      'https://console.cloud.google.com/apis/library/dataproc.googleapis.com?project=p1';

    await act(async () => {
      root.render(
        <ApiEnableDialog
          open={true}
          enableLink={link}
          onCancel={jest.fn()}
          onEnable={onEnable}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const enableBtn = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      b => b.textContent?.trim() === 'Enable'
    ) as HTMLButtonElement | undefined;
    expect(enableBtn).toBeDefined();

    await act(async () => {
      enableBtn?.click();
    });
    expect(openSpy).toHaveBeenCalledWith(link, '_blank');
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it('hides Enable button when enableLink is empty', async () => {
    await act(async () => {
      root.render(
        <ApiEnableDialog
          open={true}
          enableLink=""
          onCancel={jest.fn()}
          onEnable={jest.fn()}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('API Not Enabled');
    const buttons = Array.from(dialog?.querySelectorAll('button') ?? []).map(
      b => b.textContent?.trim()
    );
    expect(buttons).toEqual(['Cancel']);
  });
});
