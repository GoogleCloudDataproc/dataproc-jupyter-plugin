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

jest.mock('../controls/MuiWrappedSelect', () => ({
  Select: ({ className, value, onChange, options }: any) => (
    <select
      data-testid="page-size-select"
      className={className}
      value={value}
      onChange={e => onChange(e, { value: e.target.value })}
    >
      {options.map((opt: any) => (
        <option key={opt.key} value={opt.value}>
          {opt.text}
        </option>
      ))}
    </select>
  )
}));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { PreviewPaginationView } from './previewPaginationView';

describe('PreviewPaginationView', () => {
  let container: HTMLDivElement;
  let root: Root;

  const setSelectValue = (select: HTMLSelectElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      'value'
    )?.set;
    act(() => {
      setter?.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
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

  it('renders rows-per-page select with options 50, 100, and 200', () => {
    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={100}
          setPageSize={jest.fn()}
          pageIndex={0}
          totalRowSize="350"
          canPreviousPage={false}
          canNextPage={true}
          onPageChange={jest.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Rows per page:');
    const select = container.querySelector(
      '[data-testid="page-size-select"]'
    ) as HTMLSelectElement;
    expect(select.value).toBe('100');
    expect(
      Array.from(select.querySelectorAll('option')).map(o => o.value)
    ).toEqual(['50', '100', '200']);
  });

  it('displays full page range when (pageIndex + 1) * pageSize <= Number(totalRowSize)', () => {
    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={0}
          totalRowSize="120"
          canPreviousPage={false}
          canNextPage={true}
          onPageChange={jest.fn()}
        />
      );
    });

    expect(container.querySelector('.page-display-part')?.textContent).toBe(
      '1 - 50 of 120'
    );

    // Exact multiple boundary.
    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={1}
          totalRowSize="100"
          canPreviousPage={true}
          canNextPage={false}
          onPageChange={jest.fn()}
        />
      );
    });

    expect(container.querySelector('.page-display-part')?.textContent).toBe(
      '51 - 100 of 100'
    );
  });

  it('clamps end index to totalRowSize on a partial last page', () => {
    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={2}
          totalRowSize="120"
          canPreviousPage={true}
          canNextPage={false}
          onPageChange={jest.fn()}
        />
      );
    });

    expect(container.querySelector('.page-display-part')?.textContent).toBe(
      '101 - 120 of 120'
    );
  });

  it('updates pageSize and resets pageIndex to 0 when page size changes', () => {
    const setPageSize = jest.fn();
    const onPageChange = jest.fn();

    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={setPageSize}
          pageIndex={2}
          totalRowSize="300"
          canPreviousPage={true}
          canNextPage={true}
          onPageChange={onPageChange}
        />
      );
    });

    const select = container.querySelector(
      '[data-testid="page-size-select"]'
    ) as HTMLSelectElement;
    setSelectValue(select, '200');

    expect(setPageSize).toHaveBeenCalledWith(200);
    expect(onPageChange).toHaveBeenCalledWith(0);
  });

  it('applies disabled classes according to canPreviousPage and canNextPage', () => {
    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={0}
          totalRowSize="120"
          canPreviousPage={false}
          canNextPage={true}
          onPageChange={jest.fn()}
        />
      );
    });

    let buttons = container.querySelectorAll('[role="button"]');
    expect(buttons[0].className).toBe('page-move-button-preview disabled');
    expect(buttons[1].className).toBe('page-move-button disabled');
    expect(buttons[2].className).toBe('page-move-button');
    expect(buttons[3].className).toBe('page-move-button-preview');

    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={2}
          totalRowSize="120"
          canPreviousPage={true}
          canNextPage={false}
          onPageChange={jest.fn()}
        />
      );
    });

    buttons = container.querySelectorAll('[role="button"]');
    expect(buttons[0].className).toBe('page-move-button-preview');
    expect(buttons[1].className).toBe('page-move-button');
    expect(buttons[2].className).toBe('page-move-button disabled');
    expect(buttons[3].className).toBe('page-move-button-preview disabled');
  });

  it('navigates to first, previous, next, and last page on button clicks', () => {
    const onPageChange = jest.fn();

    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={1}
          totalRowSize="120"
          canPreviousPage={true}
          canNextPage={true}
          onPageChange={onPageChange}
        />
      );
    });

    const buttons = Array.from(
      container.querySelectorAll('[role="button"]')
    ) as HTMLDivElement[];

    act(() => {
      buttons[0].click(); // First page
    });
    expect(onPageChange).toHaveBeenLastCalledWith(0);

    act(() => {
      buttons[1].click(); // Previous page
    });
    expect(onPageChange).toHaveBeenLastCalledWith(0);

    act(() => {
      buttons[2].click(); // Next page
    });
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    act(() => {
      buttons[3].click(); // Last page: floor((120 - 1) / 50) = 2
    });
    expect(onPageChange).toHaveBeenLastCalledWith(2);
  });

  it('computes exact last page index when totalRowSize is a multiple of pageSize', () => {
    const onPageChange = jest.fn();

    act(() => {
      root.render(
        <PreviewPaginationView
          pageSize={50}
          setPageSize={jest.fn()}
          pageIndex={0}
          totalRowSize="100"
          canPreviousPage={false}
          canNextPage={true}
          onPageChange={onPageChange}
        />
      );
    });

    const buttons = Array.from(
      container.querySelectorAll('[role="button"]')
    ) as HTMLDivElement[];

    act(() => {
      buttons[3].click(); // floor((100 - 1) / 50) = 1
    });
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
});
