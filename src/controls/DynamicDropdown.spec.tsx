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
import { DynamicDropdown } from './DynamicDropdown';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../handler/handler', () => ({
  requestAPI: jest.fn(() =>
    Promise.resolve({
      dataproc_url: 'https://dataproc.googleapis.com/',
      compute_url: 'https://compute.googleapis.com/compute',
      metastore_url: 'https://metastore.googleapis.com/',
      cloudkms_url: 'https://cloudkms.googleapis.com/',
      cloudresourcemanager_url: 'https://cloudresourcemanager.googleapis.com/',
      datacatalog_url: 'https://datacatalog.googleapis.com/',
      storage_url: 'https://storage.googleapis.com/'
    })
  )
}));

const DEBOUNCE_DELAY_MS = 500;

describe('DynamicDropdown', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockFetchFunc: jest.Mock<Promise<string[]>, [string]>;

  const typeIntoInput = async (value: string) => {
    const input = getInput();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    await act(async () => {
      input.focus();
      nativeSetter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });
  };

  const getInput = (): HTMLInputElement => {
    const input = container.querySelector('input[role="combobox"]');
    expect(input).not.toBeNull();
    return input as HTMLInputElement;
  };

  const getOptionTexts = (): string[] =>
    Array.from(document.body.querySelectorAll('[role="option"]')).map(
      option => option.textContent ?? ''
    );

  const openDropdown = async () => {
    const openButton = container.querySelector(
      'button[aria-label="Open"]'
    ) as HTMLButtonElement | null;
    expect(openButton).not.toBeNull();
    await act(async () => {
      openButton?.click();
      await Promise.resolve();
    });
  };

  const advanceDebounce = async (ms = DEBOUNCE_DELAY_MS) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
      await Promise.resolve();
    });
  };

  const renderDropdown = async (
    props: Partial<React.ComponentProps<typeof DynamicDropdown>> = {}
  ) => {
    const mergedProps: React.ComponentProps<typeof DynamicDropdown> = {
      label: 'Project ID',
      value: null,
      fetchFunc: mockFetchFunc,
      ...props
    };

    await act(async () => {
      root?.render(<DynamicDropdown {...mergedProps} />);
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockFetchFunc = jest.fn().mockResolvedValue(['project-a', 'project-b']);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    container.remove();
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('rendering and props forwarding', () => {
    it('renders a combobox input with the provided label', async () => {
      await renderDropdown({ label: 'Select Project' });

      const label = container.querySelector('label');
      expect(label?.textContent).toBe('Select Project');
      expect(container.querySelector('input[role="combobox"]')).not.toBeNull();
    });

    it('renders the dropdown popup inside a Paper with elevation 8', async () => {
      await renderDropdown();
      await advanceDebounce();
      await openDropdown();

      const paper = document.body.querySelector('.MuiAutocomplete-paper');
      expect(paper).not.toBeNull();
      expect(paper?.classList.contains('MuiPaper-elevation8')).toBe(true);
    });

    it('forwards the disabled prop to the underlying input', async () => {
      await renderDropdown({ disabled: true });

      expect(getInput().disabled).toBe(true);
    });

    it('forwards the className prop to the Autocomplete root element', async () => {
      await renderDropdown({ className: 'custom-dynamic-dropdown' });

      const rootEl = container.querySelector('.MuiAutocomplete-root');
      expect(rootEl?.classList.contains('custom-dynamic-dropdown')).toBe(true);
    });

    it('forwards the noOptionsText prop when fetchFunc returns an empty list', async () => {
      mockFetchFunc.mockResolvedValueOnce([]);
      await renderDropdown({ noOptionsText: 'No matching projects' });
      await advanceDebounce();
      await openDropdown();

      const noOptionsEl = document.body.querySelector(
        '.MuiAutocomplete-noOptions'
      );
      expect(noOptionsEl?.textContent).toBe('No matching projects');
    });

    it('invokes onChange with the selected option when an option is clicked', async () => {
      const mockOnChange = jest.fn();
      await renderDropdown({ onChange: mockOnChange });
      await advanceDebounce();
      await openDropdown();

      const options = document.body.querySelectorAll('[role="option"]');
      await act(async () => {
        (options[1] as HTMLElement).click();
        await Promise.resolve();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(
        expect.anything(),
        'project-b',
        'selectOption',
        { option: 'project-b' }
      );
    });

    it('invokes onChange with null when the clear button is clicked', async () => {
      const mockOnChange = jest.fn();
      await renderDropdown({ value: 'project-a', onChange: mockOnChange });
      await advanceDebounce();

      const clearButton = container.querySelector(
        'button[aria-label="Clear"]'
      ) as HTMLButtonElement | null;
      expect(clearButton).not.toBeNull();

      await act(async () => {
        clearButton?.click();
        await Promise.resolve();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(
        expect.anything(),
        null,
        'clear',
        undefined
      );
    });
  });

  describe('debounced fetching', () => {
    it('does not invoke fetchFunc before the 500ms debounce delay elapses', async () => {
      await renderDropdown();
      await advanceDebounce(DEBOUNCE_DELAY_MS - 1);

      expect(mockFetchFunc).not.toHaveBeenCalled();
    });

    it('invokes fetchFunc with an empty string after the 500ms debounce delay on mount', async () => {
      await renderDropdown();
      await advanceDebounce();

      expect(mockFetchFunc).toHaveBeenCalledTimes(1);
      expect(mockFetchFunc).toHaveBeenCalledWith('');
    });

    it('renders items returned by fetchFunc as dropdown options', async () => {
      mockFetchFunc.mockResolvedValueOnce(['alpha-proj', 'beta-proj']);
      await renderDropdown();
      await advanceDebounce();
      await openDropdown();

      expect(getOptionTexts()).toEqual(['alpha-proj', 'beta-proj']);
    });

    it('debounces rapid input changes and invokes fetchFunc once with the latest query', async () => {
      await renderDropdown();
      await advanceDebounce();
      mockFetchFunc.mockClear();

      await typeIntoInput('p');
      await advanceDebounce(200);
      await typeIntoInput('pr');
      await advanceDebounce(200);
      await typeIntoInput('proj');
      await advanceDebounce();

      expect(mockFetchFunc).toHaveBeenCalledTimes(1);
      expect(mockFetchFunc).toHaveBeenCalledWith('proj');
    });

    it('ignores stale fetchFunc results that resolve after a newer search completes', async () => {
      let resolveStale!: (items: string[]) => void;
      mockFetchFunc
        .mockResolvedValueOnce(['initial-proj'])
        .mockReturnValueOnce(
          new Promise<string[]>(resolve => {
            resolveStale = resolve;
          })
        )
        .mockResolvedValueOnce(['newer-proj']);

      await renderDropdown();
      await advanceDebounce();

      await typeIntoInput('old');
      await advanceDebounce();

      await typeIntoInput('new');
      await advanceDebounce();

      await act(async () => {
        resolveStale(['stale-proj']);
        await Promise.resolve();
      });

      expect(getOptionTexts()).toEqual(['newer-proj']);
    });

    it('bypasses client-side filtering and displays all items returned by fetchFunc', async () => {
      mockFetchFunc
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(['alpha-one', 'beta-two']);
      await renderDropdown();
      await advanceDebounce();

      await typeIntoInput('unrelated-query');
      await advanceDebounce();

      expect(getOptionTexts()).toEqual(['alpha-one', 'beta-two']);
    });

    it('triggers a new debounced fetch when fetchFunc prop changes', async () => {
      const nextFetchFunc = jest.fn().mockResolvedValue(['reloaded-proj']);
      await renderDropdown();
      await advanceDebounce();

      await renderDropdown({ fetchFunc: nextFetchFunc });
      await advanceDebounce();
      await openDropdown();

      expect(nextFetchFunc).toHaveBeenCalledTimes(1);
      expect(nextFetchFunc).toHaveBeenCalledWith('');
      expect(getOptionTexts()).toEqual(['reloaded-proj']);
    });
  });

  describe('hoisted value handling', () => {
    it('prepends the initial value to options when it is absent from fetched results', async () => {
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: 'custom-project' });
      await advanceDebounce();
      await openDropdown();

      expect(getOptionTexts()).toEqual([
        'custom-project',
        'project-a',
        'project-b'
      ]);
    });

    it('does not duplicate the initial value when it is already in fetched results', async () => {
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: 'project-b' });
      await advanceDebounce();
      await openDropdown();

      expect(getOptionTexts()).toEqual(['project-a', 'project-b']);
    });

    it('does not prepend value when value is an empty string', async () => {
      const warnSpy = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: '' });
      await advanceDebounce();
      await openDropdown();

      expect(getOptionTexts()).toEqual(['project-a', 'project-b']);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('None of the options match with `""`.')
      );
    });

    it('does not prepend value when value is null', async () => {
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: null });
      await advanceDebounce();
      await openDropdown();

      expect(getOptionTexts()).toEqual(['project-a', 'project-b']);
    });

    it('updates the hoisted value on open when the value prop changes after mount', async () => {
      const warnSpy = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: null });
      await advanceDebounce();

      await renderDropdown({ value: 'updated-project' });
      await openDropdown();

      expect(getOptionTexts()).toEqual([
        'updated-project',
        'project-a',
        'project-b'
      ]);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'None of the options match with `"updated-project"`.'
        )
      );
    });

    it('un-hoists a previously hoisted value on open when value changes to null', async () => {
      mockFetchFunc.mockResolvedValueOnce(['project-a', 'project-b']);
      await renderDropdown({ value: 'custom-project' });
      await advanceDebounce();

      await renderDropdown({ value: null });
      await openDropdown();

      expect(getOptionTexts()).toEqual(['project-a', 'project-b']);
    });
  });
});
