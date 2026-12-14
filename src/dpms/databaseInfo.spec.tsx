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
import { Database } from './databaseInfo';

const createMockThemeManager = (isLight = true) => {
  const manager = {
    theme: isLight ? 'JupyterLab Light' : 'JupyterLab Dark',
    isLight: jest.fn(() => isLight)
  } as any;
  const themeChanged = new Signal<IThemeManager, any>(manager);
  manager.themeChanged = themeChanged;
  return { manager: manager as IThemeManager, themeChanged };
};

describe('Database Widget', () => {
  let container: HTMLDivElement;
  let root: Root;
  let activeWidget: Database | null;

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

  it('sets widget title and renders database info table rows', () => {
    const { manager } = createMockThemeManager(true);
    const widget = new Database(
      'analytics_db',
      'my-dpms-instance',
      { analytics_db: 'Analytics database description' },
      manager
    );
    activeWidget = widget;

    expect(widget.title.label).toBe('analytics_db');

    act(() => {
      root.render((widget as any).render());
    });

    expect(container.querySelector('.title-overlay')?.textContent).toBe(
      'analytics_db'
    );
    expect(container.querySelector('.db-title')?.textContent).toBe(
      'Database info'
    );

    const rows = Array.from(container.querySelectorAll('tbody tr.tr-row')).map(
      row =>
        Array.from(row.querySelectorAll('td')).map(cell => cell.textContent)
    );
    expect(rows).toEqual([
      ['Database name', 'analytics_db'],
      ['Description', 'Analytics database description'],
      ['DPMS Instance', 'my-dpms-instance']
    ]);
    expect(container.querySelectorAll('td.bold-column')).toHaveLength(3);
  });

  it('renders empty description cell when database title is absent from details map', () => {
    const { manager } = createMockThemeManager(false);
    const widget = new Database(
      'missing_db',
      'dpms-2',
      { other_db: 'Other' },
      manager
    );
    activeWidget = widget;

    act(() => {
      root.render((widget as any).render());
    });

    const rows = Array.from(container.querySelectorAll('tbody tr.tr-row')).map(
      row =>
        Array.from(row.querySelectorAll('td')).map(cell => cell.textContent)
    );
    expect(rows).toEqual([
      ['Database name', 'missing_db'],
      ['Description', ''],
      ['DPMS Instance', 'dpms-2']
    ]);
  });

  it('updates on theme change and disconnects theme listener on dispose', () => {
    let light = true;
    const manager = {
      theme: 'JupyterLab Light',
      isLight: jest.fn(() => light)
    } as any;
    const themeChanged = new Signal<IThemeManager, any>(manager);
    manager.themeChanged = themeChanged;

    const widget = new Database('db1', 'dpms-1', { db1: 'desc' }, manager);
    activeWidget = widget;
    const updateSpy = jest.spyOn(widget, 'update');

    expect(widget.isLight).toBe(true);
    light = false;
    themeChanged.emit({ name: 'JupyterLab Dark' });

    expect(widget.isLight).toBe(false);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    widget.dispose();
    light = true;
    themeChanged.emit({ name: 'JupyterLab Light' });
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });
});
