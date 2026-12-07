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
import DeletePopup from './deletePopup';

describe('DeletePopup', () => {
  let container: HTMLDivElement;
  let root: Root;

  const getButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(document.body.querySelectorAll('button')).find(
      btn => btn.textContent === label
    );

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

  it('does not render dialog when deletePopupOpen is false', () => {
    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={false}
          DeleteMsg="Delete cluster-1?"
          onCancel={jest.fn()}
          onDelete={jest.fn()}
        />
      );
    });

    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders confirmation title, message, Cancel, and Delete buttons when open', () => {
    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={true}
          DeleteMsg="Are you sure you want to delete cluster-1?"
          onCancel={jest.fn()}
          onDelete={jest.fn()}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Confirm deletion');
    expect(dialog?.textContent).toContain(
      'Are you sure you want to delete cluster-1?'
    );
    expect(getButton('Cancel')).toBeDefined();
    expect(getButton('Delete')).toBeDefined();
    expect(
      document.body.querySelector('.submit-button-disable-style')
    ).toBeNull();
  });

  it('calls onCancel when Cancel button is clicked', () => {
    const onCancel = jest.fn();
    const onDelete = jest.fn();

    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={true}
          DeleteMsg="Delete item?"
          onCancel={onCancel}
          onDelete={onDelete}
        />
      );
    });

    act(() => {
      getButton('Cancel')?.click();
    });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('calls onDelete when Delete button is clicked', () => {
    const onCancel = jest.fn();
    const onDelete = jest.fn();

    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={true}
          DeleteMsg="Delete item?"
          onCancel={onCancel}
          onDelete={onDelete}
        />
      );
    });

    act(() => {
      getButton('Delete')?.click();
    });

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('shows disabled DELETING indicator instead of Delete button when deletingNotebook is true', () => {
    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={true}
          DeleteMsg="Delete notebook?"
          onCancel={jest.fn()}
          onDelete={jest.fn()}
          deletingNotebook={true}
        />
      );
    });

    expect(getButton('Cancel')).toBeDefined();
    expect(getButton('Delete')).toBeUndefined();
    const deletingEl = document.body.querySelector(
      '.submit-button-disable-style'
    );
    expect(deletingEl).not.toBeNull();
    expect(deletingEl?.textContent).toBe('DELETING');
  });

  it('calls onCancel when dismissed with Escape', () => {
    const onCancel = jest.fn();

    act(() => {
      root.render(
        <DeletePopup
          deletePopupOpen={true}
          DeleteMsg="Delete item?"
          onCancel={onCancel}
          onDelete={jest.fn()}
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
