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
import GlobalFilter from './globalFilter';

describe('GlobalFilter', () => {
  let container: HTMLDivElement;
  let root: Root;

  const setInputValue = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    act(() => {
      setter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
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

  it('renders default table filter input and does not toggle polling when globalFilter is undefined', () => {
    const setGlobalFilter = jest.fn();
    const setPollingDisable = jest.fn();

    act(() => {
      root.render(
        <GlobalFilter
          globalFilter={undefined}
          setGlobalFilter={setGlobalFilter}
          setPollingDisable={setPollingDisable}
        />
      );
    });

    const input = container.querySelector('input') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('Filter Table');
    expect(input.className).toBe('filter-section-part');
    expect(input.getAttribute('aria-label')).toBe('filterd value');
    expect(setPollingDisable).not.toHaveBeenCalled();
  });

  it('uses GCS placeholder and className when gcsBucket is truthy', () => {
    act(() => {
      root.render(
        <GlobalFilter
          globalFilter={undefined}
          setGlobalFilter={jest.fn()}
          setPollingDisable={jest.fn()}
          gcsBucket="my-bucket"
        />
      );
    });

    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.placeholder).toBe('Filter files by name');
    expect(input.className).toBe('gcs-filter-section-part');
  });

  it('renders initial globalFilter value and disables polling when non-empty', () => {
    const setPollingDisable = jest.fn();

    act(() => {
      root.render(
        <GlobalFilter
          globalFilter="spark-cluster"
          setGlobalFilter={jest.fn()}
          setPollingDisable={setPollingDisable}
        />
      );
    });

    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('spark-cluster');
    expect(setPollingDisable).toHaveBeenCalledWith(true);
  });

  it('enables polling on initial render when globalFilter is an empty string', () => {
    const setPollingDisable = jest.fn();

    act(() => {
      root.render(
        <GlobalFilter
          globalFilter=""
          setGlobalFilter={jest.fn()}
          setPollingDisable={setPollingDisable}
        />
      );
    });

    expect(setPollingDisable).toHaveBeenCalledWith(false);
  });

  it('updates globalFilter and polling state when typing and clearing text', () => {
    const setGlobalFilter = jest.fn();
    const setPollingDisable = jest.fn();

    act(() => {
      root.render(
        <GlobalFilter
          globalFilter={undefined}
          setGlobalFilter={setGlobalFilter}
          setPollingDisable={setPollingDisable}
        />
      );
    });

    const input = container.querySelector('input') as HTMLInputElement;

    setInputValue(input, 'prod');
    expect(input.value).toBe('prod');
    expect(setGlobalFilter).toHaveBeenLastCalledWith('prod');
    expect(setPollingDisable).toHaveBeenLastCalledWith(true);

    setInputValue(input, '');
    expect(input.value).toBe('');
    expect(setGlobalFilter).toHaveBeenLastCalledWith(undefined);
    expect(setPollingDisable).toHaveBeenLastCalledWith(false);
  });

  it('does not call setPollingDisable when fromPage is notebook-templates', () => {
    const setGlobalFilter = jest.fn();
    const setPollingDisable = jest.fn();

    act(() => {
      root.render(
        <GlobalFilter
          globalFilter="ml"
          setGlobalFilter={setGlobalFilter}
          setPollingDisable={setPollingDisable}
          fromPage="notebook-templates"
        />
      );
    });

    const input = container.querySelector('input') as HTMLInputElement;
    setInputValue(input, 'llm');
    setInputValue(input, '');

    expect(setGlobalFilter).toHaveBeenNthCalledWith(1, 'llm');
    expect(setGlobalFilter).toHaveBeenNthCalledWith(2, undefined);
    expect(setPollingDisable).not.toHaveBeenCalled();
  });
});
