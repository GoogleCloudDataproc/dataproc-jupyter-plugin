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

import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { IThemeManager } from '@jupyterlab/apputils';
import { Signal } from '@lumino/signaling';
import { Table } from './tableInfo';

const createMockThemeManager = () => {
  const manager = {
    theme: 'JupyterLab Light',
    isLight: jest.fn(() => true)
  } as any;
  const themeChanged = new Signal<IThemeManager, any>(manager);
  manager.themeChanged = themeChanged;
  return manager as IThemeManager;
};

describe('Table Widget', () => {
  let container: HTMLDivElement;
  let root: Root;
  let activeWidget: Table | null;

  const sampleColumns = [
    {
      name: 'order_id',
      type: 'STRING',
      mode: 'REQUIRED',
      description: 'Order identifier'
    }
  ];

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    activeWidget = null;
  });

  afterEach(() => {
    activeWidget?.dispose();
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  it('renders Details tab by default with table metadata rows', () => {
    const widget = new Table(
      'orders',
      'dpms-instance-1',
      'sales_db',
      sampleColumns,
      { orders: 'Customer orders table' },
      createMockThemeManager()
    );
    activeWidget = widget;
    widget.title.label = 'orders';

    act(() => {
      root.render((widget as any).render());
    });

    expect(container.querySelector('.title-overlay')?.textContent).toBe(
      'orders'
    );
    expect(container.querySelector('.db-title')?.textContent).toBe(
      'Table info'
    );

    const tabs = container.querySelectorAll('[role="tabpanel"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toBe('Details');
    expect(tabs[0].className).toBe('selected-header');
    expect(tabs[1].textContent).toBe('Schema');
    expect(tabs[1].className).toBe('unselected-header');

    const rows = Array.from(
      container.querySelectorAll('table.db-table tr')
    ).map(row =>
      Array.from(row.querySelectorAll('td')).map(td => td.textContent)
    );
    expect(rows).toEqual([
      ['Table name', 'orders'],
      ['Description', 'Customer orders table'],
      ['Database', 'sales_db'],
      ['Dataproc Metastore Instance', 'dpms-instance-1']
    ]);
  });

  it('switches between Details and Schema tabs and renders SchemaInfo', () => {
    const widget = new Table(
      'orders',
      'dpms-instance-1',
      'sales_db',
      sampleColumns,
      { orders: 'Customer orders table' },
      createMockThemeManager()
    );
    activeWidget = widget;
    widget.title.label = 'orders';

    act(() => {
      root.render((widget as any).render());
    });

    const tabs = Array.from(
      container.querySelectorAll('[role="tabpanel"]')
    ) as HTMLElement[];
    expect(tabs).toHaveLength(2);

    act(() => {
      tabs[1].click();
    });

    expect(tabs[0].className).toBe('unselected-header');
    expect(tabs[1].className).toBe('selected-header');
    expect(container.querySelector('.db-title')?.textContent).toBe('Schema');
    expect(container.querySelector('table.db-table')).toBeNull();

    const schemaCells = Array.from(
      container.querySelectorAll('table.schema-table tbody td')
    ).map(td => td.textContent);
    expect(schemaCells).toEqual([
      'order_id',
      'STRING',
      'REQUIRED',
      'Order identifier'
    ]);

    act(() => {
      tabs[0].click();
    });

    expect(tabs[0].className).toBe('selected-header');
    expect(container.querySelector('.db-title')?.textContent).toBe(
      'Table info'
    );
    expect(container.querySelector('table.schema-table')).toBeNull();
  });

  it('renders empty description cell when table title is missing from tableDescription', () => {
    const widget = new Table(
      'events',
      'dpms-2',
      'logs_db',
      [],
      {},
      createMockThemeManager()
    );
    activeWidget = widget;
    widget.title.label = 'events';

    act(() => {
      root.render((widget as any).render());
    });

    const rows = Array.from(container.querySelectorAll('table.db-table tr'));
    expect(rows).toHaveLength(4);
    const cells = Array.from(rows[1].querySelectorAll('td')).map(
      td => td.textContent
    );
    expect(cells).toEqual(['Description', '']);
  });
});
