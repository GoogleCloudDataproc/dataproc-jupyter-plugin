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
import SchemaInfo from './schemaInfo';

describe('SchemaInfo Component', () => {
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
  });

  it('renders column headers and schema rows with bold first column', () => {
    const columns = [
      {
        name: 'user_id',
        type: 'INT64',
        mode: 'REQUIRED',
        description: 'Primary user identifier'
      },
      {
        name: 'email',
        type: 'STRING',
        mode: 'NULLABLE',
        description: 'User email address'
      }
    ];

    act(() => {
      root.render(<SchemaInfo column={columns} />);
    });

    const headers = Array.from(
      container.querySelectorAll('table.schema-table thead th')
    ).map(th => th.textContent);
    expect(headers).toEqual(['Field name', 'Type', 'Mode', 'Description']);

    const rows = Array.from(
      container.querySelectorAll('table.schema-table tbody tr')
    );
    expect(rows).toHaveLength(2);

    const firstRowCells = Array.from(rows[0].querySelectorAll('td'));
    expect(firstRowCells).toHaveLength(4);
    expect(firstRowCells.map(td => td.textContent)).toEqual([
      'user_id',
      'INT64',
      'REQUIRED',
      'Primary user identifier'
    ]);
    expect(firstRowCells[0].className).toBe('bold-column');
    expect(firstRowCells[1].className).toBe('');
    expect(firstRowCells[2].className).toBe('');
    expect(firstRowCells[3].className).toBe('');

    const secondRowCells = Array.from(rows[1].querySelectorAll('td')).map(
      td => td.textContent
    );
    expect(secondRowCells).toEqual([
      'email',
      'STRING',
      'NULLABLE',
      'User email address'
    ]);
  });

  it('falls back to empty strings when type or mode are missing', () => {
    const columns = [
      {
        name: 'metadata',
        type: '',
        mode: undefined,
        description: 'Optional metadata'
      }
    ];

    act(() => {
      root.render(<SchemaInfo column={columns} />);
    });

    const cells = Array.from(
      container.querySelectorAll('table.schema-table tbody tr td')
    ).map(td => td.textContent);
    expect(cells).toEqual(['metadata', '', '', 'Optional metadata']);
  });

  it('renders headers and an empty table body when column array is empty', () => {
    act(() => {
      root.render(<SchemaInfo column={[]} />);
    });

    expect(
      container.querySelectorAll('table.schema-table thead th')
    ).toHaveLength(4);
    expect(
      container.querySelectorAll('table.schema-table tbody tr')
    ).toHaveLength(0);
  });
});
