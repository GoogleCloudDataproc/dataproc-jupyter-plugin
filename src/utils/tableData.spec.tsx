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
import TableData from './tableData';

describe('TableData', () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalInnerHeight = window.innerHeight;

  const setWindowHeight = (height: number) => {
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: height
    });
  };

  const makeRow = (id: string, values: string[]) => ({
    id,
    getRowProps: () => ({ key: id, 'data-row-id': id }),
    cells: values.map((value, idx) => ({
      id: `${id}-col-${idx}`,
      value
    }))
  });

  const makeProps = (overrides: Record<string, any> = {}) => ({
    getTableProps: jest.fn(() => ({ 'data-testid': 'custom-table' })),
    getTableBodyProps: jest.fn(() => ({ 'data-testid': 'custom-tbody' })),
    headerGroups: [
      {
        getHeaderGroupProps: () => ({ key: 'hg-0' }),
        headers: [
          {
            getHeaderProps: () => ({ key: 'col-name' }),
            render: (type: string) => (type === 'Header' ? 'Name' : null)
          },
          {
            getHeaderProps: () => ({ key: 'col-status' }),
            render: (type: string) => (type === 'Header' ? 'Status' : null)
          }
        ]
      }
    ],
    isLoading: false,
    rows: [
      makeRow('row-1', ['cluster-a', 'RUNNING']),
      makeRow('row-2', ['cluster-b', 'STOPPED'])
    ],
    page: undefined,
    prepareRow: jest.fn(),
    tableDataCondition: jest.fn((cell: any) => (
      <td key={cell.id} className="custom-cell">
        {cell.value}
      </td>
    )),
    fromPage: 'Clusters',
    ...overrides
  });

  beforeEach(() => {
    jest.useFakeTimers();
    setWindowHeight(905);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    setWindowHeight(originalInnerHeight);
    jest.useRealTimers();
  });

  it('renders table headers and rows when page prop is not provided', () => {
    const props = makeProps();

    act(() => {
      root.render(<TableData {...props} />);
    });

    const table = container.querySelector('table.clusters-list-table');
    expect(table).not.toBeNull();
    expect(table?.getAttribute('data-testid')).toBe('custom-table');

    const headers = Array.from(
      container.querySelectorAll('th.clusters-table-header')
    ).map(el => el.textContent);
    expect(headers).toEqual(['Name', 'Status']);

    const bodyRows = container.querySelectorAll('tr.cluster-list-data-parent');
    expect(bodyRows).toHaveLength(2);
    expect(props.prepareRow).toHaveBeenCalledTimes(2);
    expect(props.prepareRow).toHaveBeenNthCalledWith(1, props.rows[0]);
    expect(props.prepareRow).toHaveBeenNthCalledWith(2, props.rows[1]);
    expect(props.tableDataCondition).toHaveBeenCalledTimes(4);

    const cells = Array.from(container.querySelectorAll('td.custom-cell')).map(
      el => el.textContent
    );
    expect(cells).toEqual(['cluster-a', 'RUNNING', 'cluster-b', 'STOPPED']);
  });

  it('prefers page over rows when page prop is provided', () => {
    const pageRows = [makeRow('page-1', ['paged-cluster', 'ACTIVE'])];
    const props = makeProps({ page: pageRows });

    act(() => {
      root.render(<TableData {...props} />);
    });

    const bodyRows = container.querySelectorAll('tr.cluster-list-data-parent');
    expect(bodyRows).toHaveLength(1);
    expect(bodyRows[0].getAttribute('data-row-id')).toBe('page-1');
    expect(props.prepareRow).toHaveBeenCalledTimes(1);
    expect(props.prepareRow).toHaveBeenCalledWith(pageRows[0]);
  });

  const spySuppressingDomNestingWarning = () => {
    const originalConsoleError = console.error;
    return jest.spyOn(console, 'error').mockImplementation((...args) => {
      if (
        typeof args[0] === 'string' &&
        args[0].includes('validateDOMNesting')
      ) {
        return;
      }
      originalConsoleError(...args);
    });
  };

  it('renders default loading spinner when isLoading is true', () => {
    const consoleErrorSpy = spySuppressingDomNestingWarning();
    const props = makeProps({ isLoading: true, fromPage: 'Batches' });

    try {
      act(() => {
        root.render(<TableData {...props} />);
      });

      const loaderWrapper = container.querySelector('.spin-loader');
      expect(loaderWrapper).not.toBeNull();
      expect(loaderWrapper?.textContent).toContain('Loading Batches');
      expect(container.querySelector('[data-testid="loader"]')).not.toBeNull();
      expect(props.prepareRow).not.toHaveBeenCalled();
      expect(
        container.querySelectorAll('tr.cluster-list-data-parent')
      ).toHaveLength(0);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('uses spin-loader-preview-data class when isLoading is true on Preview page', () => {
    const consoleErrorSpy = spySuppressingDomNestingWarning();
    const props = makeProps({ isLoading: true, fromPage: 'Preview' });

    try {
      act(() => {
        root.render(<TableData {...props} />);
      });

      const loaderWrapper = container.querySelector(
        '.spin-loader-preview-data'
      );
      expect(loaderWrapper).not.toBeNull();
      expect(loaderWrapper?.textContent).toContain('Loading Preview');
      expect(container.querySelector('.spin-loader')).toBeNull();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('does not set maxHeight on tbody when fromPage is not Dag Runs', () => {
    const props = makeProps({ fromPage: 'Clusters' });

    act(() => {
      root.render(<TableData {...props} />);
    });

    const tbody = container.querySelector('tbody') as HTMLTableSectionElement;
    expect(tbody.style.maxHeight).toBe('');
  });

  it('sets initial maxHeight on tbody for Dag Runs and debounces window resize updates', () => {
    const props = makeProps({ fromPage: 'Dag Runs' });

    act(() => {
      root.render(<TableData {...props} />);
    });

    const tbody = container.querySelector('tbody') as HTMLTableSectionElement;
    expect(tbody.style.maxHeight).toBe('400px'); // 905 - 505

    // First resize should wait for the 500ms debounce.
    setWindowHeight(1005);
    act(() => {
      window.dispatchEvent(new Event('resize'));
      jest.advanceTimersByTime(300);
    });
    expect(tbody.style.maxHeight).toBe('400px');

    // Second resize resets debounce timer and settles on latest height.
    setWindowHeight(1105);
    act(() => {
      window.dispatchEvent(new Event('resize'));
      jest.advanceTimersByTime(499);
    });
    expect(tbody.style.maxHeight).toBe('400px');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(tbody.style.maxHeight).toBe('600px'); // 1105 - 505
  });

  it('removes window resize listener on unmount', () => {
    const addSpy = jest.spyOn(window, 'addEventListener');
    const removeSpy = jest.spyOn(window, 'removeEventListener');
    const props = makeProps({ fromPage: 'Dag Runs' });

    try {
      act(() => {
        root.render(<TableData {...props} />);
      });

      const resizeCall = addSpy.mock.calls.find(call => call[0] === 'resize');
      expect(resizeCall).toBeDefined();
      const listener = resizeCall?.[1];

      act(() => {
        root.unmount();
      });

      expect(removeSpy).toHaveBeenCalledWith('resize', listener);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });
});
