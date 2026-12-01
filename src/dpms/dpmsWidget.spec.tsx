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

jest.mock('../utils/utils', () => ({
  checkConfig: jest.fn(),
  login: jest.fn()
}));

jest.mock('./dpmsService', () => ({
  DpmsService: {
    getClusterDetailsAPIService: jest.fn(),
    getSessionDetailsAPIService: jest.fn(),
    getDatabaseDetailsAPIService: jest.fn(),
    getTableDetailsAPIService: jest.fn(),
    getColumnDetailsAPIService: jest.fn()
  }
}));

jest.mock('react-arborist', () => {
  const React = require('react');
  return {
    Tree: ({
      initialData,
      searchTerm,
      searchMatch,
      idAccessor,
      children
    }: any) => {
      const [openIds, setOpenIds] = React.useState({});
      const rootNode = { id: '__root__', parent: null, data: { name: '' } };

      const matchesRecursive = (item: any): boolean => {
        if (!searchTerm) {
          return true;
        }
        if (searchMatch && searchMatch({ data: item }, searchTerm)) {
          return true;
        }
        return (
          Array.isArray(item.children) && item.children.some(matchesRecursive)
        );
      };

      const renderBranch = (items: any[], parentNode: any): any[] =>
        items.filter(matchesRecursive).flatMap(item => {
          const id = idAccessor ? idAccessor(item) : item.id;
          const nodeApi: any = {
            id,
            data: item,
            parent: parentNode,
            children: item.children || [],
            isOpen: Boolean(openIds[id]),
            toggle: () =>
              setOpenIds((prev: Record<string, boolean>) => ({
                ...prev,
                [id]: !prev[id]
              }))
          };
          const rendered = children({ node: nodeApi, style: {} });
          const childNodes =
            item.children && item.children.length > 0
              ? renderBranch(item.children, nodeApi)
              : [];
          return [
            React.createElement(
              'div',
              { key: id, 'data-node-id': id },
              rendered
            ),
            ...childNodes
          ];
        });

      return React.createElement(
        'div',
        { 'data-testid': 'mock-tree' },
        renderBranch(initialData || [], rootNode)
      );
    }
  };
});

import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { JupyterLab } from '@jupyterlab/application';
import { IThemeManager, MainAreaWidget } from '@jupyterlab/apputils';
import { Signal } from '@lumino/signaling';
import { dpmsWidget } from './dpmsWidget';
import { DpmsService } from './dpmsService';
import { checkConfig } from '../utils/utils';
import { Database } from './databaseInfo';
import { Table } from './tableInfo';

const createMockApp = () =>
  ({
    shell: { add: jest.fn() },
    commands: { execute: jest.fn() }
  } as unknown as JupyterLab);

const createMockThemeManager = () =>
  ({
    theme: 'JupyterLab Light',
    isLight: jest.fn(() => true),
    themeChanged: new Signal<IThemeManager, any>({} as IThemeManager)
  } as unknown as IThemeManager);

const mockColumnPayloads: Record<string, any> = {
  'entry/orders': {
    name: 'entry/orders',
    displayName: 'orders',
    fullyQualifiedName: 'dataproc_metastore:p.r.dpms-1.db_b.orders',
    description: 'Orders table',
    schema: {
      columns: [
        { column: 'z_total', type: 'FLOAT', mode: 'NULLABLE', description: '' },
        { column: 'a_id', type: 'INT64', mode: 'REQUIRED', description: '' }
      ]
    }
  },
  'entry/users': {
    name: 'entry/users',
    displayName: 'users',
    fullyQualifiedName: 'dataproc_metastore:p.r.dpms-1.db_a.users',
    description: 'Users table',
    schema: {
      columns: [
        { column: 'user_id', type: 'STRING', mode: 'REQUIRED', description: '' }
      ]
    }
  }
};

const setupHappyClusterFlow = () => {
  (DpmsService.getClusterDetailsAPIService as jest.Mock).mockImplementation(
    async (nb, _setLoading, setCluster, setNoDpms, setDpms) => {
      if (nb) {
        setDpms('dpms-1');
        setNoDpms(false);
        setCluster(false);
      }
    }
  );
  (DpmsService.getDatabaseDetailsAPIService as jest.Mock).mockImplementation(
    async (
      nb,
      dpms,
      setDbDetails,
      setDbNames,
      setTotalDbs,
      setApiErr,
      setSchemaErr
    ) => {
      if (nb && dpms) {
        setDbDetails({ db_b: 'DB B desc', db_a: 'DB A desc' });
        setDbNames(['db_b', 'db_a']);
        setTotalDbs(2);
        setApiErr(false);
        setSchemaErr(false);
      }
    }
  );
  (DpmsService.getTableDetailsAPIService as jest.Mock).mockImplementation(
    async (
      db,
      nb,
      _dpms,
      _totalDbs,
      setTotalTables,
      _setTotalDbs,
      setEntries,
      setTableDesc
    ) => {
      if (nb && db === 'db_a') {
        setEntries(['entry/users', 'entry/orders']);
        setTableDesc({ users: 'Users table', orders: 'Orders table' });
        setTotalTables(1);
      }
    }
  );
  (DpmsService.getColumnDetailsAPIService as jest.Mock).mockImplementation(
    async (name, nb, setColResp, setLoading) => {
      if (nb && mockColumnPayloads[name]) {
        setColResp((prev: any[]) => [...prev, mockColumnPayloads[name]]);
        setLoading(false);
      }
    }
  );
};

describe('dpmsWidget', () => {
  let container: HTMLDivElement;
  let root: Root;
  let app: JupyterLab;
  let themeManager: IThemeManager;
  let activeWidgets: dpmsWidget[];

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    app = createMockApp();
    themeManager = createMockThemeManager();
    activeWidgets = [];
    (checkConfig as jest.Mock).mockImplementation(setLoggedIn => {
      setLoggedIn(true);
    });
  });

  afterEach(() => {
    activeWidgets.forEach(w => w.dispose());
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  const renderWidget = async () => {
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    const widget = new dpmsWidget(app, themeManager);
    activeWidgets.push(widget);
    await act(async () => {
      root.render((widget as any).render());
    });
    return widget;
  };

  it('shows loading spinner initially and renders sorted tree for cluster with DPMS', async () => {
    localStorage.setItem('notebookValue', 'my-cluster/clusters');
    (DpmsService.getClusterDetailsAPIService as jest.Mock).mockResolvedValue(
      undefined
    );

    await renderWidget();
    expect(container.textContent).toContain('Dataset Explorer');
    expect(container.textContent).toContain('PREVIEW');
    expect(container.querySelector('[data-testid="loader"]')).not.toBeNull();
    expect(container.textContent).toContain('Loading databases');

    setupHappyClusterFlow();
    await renderWidget();

    const treeItems = Array.from(
      container.querySelectorAll('[data-testid="mock-tree"] [role="treeitem"]')
    ).filter(el => !el.classList.contains('caret-icon'));
    expect(treeItems.map(el => el.textContent)).toEqual([
      'db_a',
      'users',
      'user_id',
      'db_b',
      'orders',
      'a_id',
      'z_total'
    ]);
    expect(container.textContent).toContain('FLOAT');
    expect(container.textContent).toContain('INT64');
  });

  it('toggles caret icons and opens Database/Table MainAreaWidgets without duplicates until disposed', async () => {
    localStorage.setItem('notebookValue', 'my-cluster/clusters');
    setupHappyClusterFlow();
    await renderWidget();

    const caret = container.querySelector('.caret-icon.down') as HTMLElement;
    expect(caret).not.toBeNull();
    act(() => {
      caret.click();
    });
    expect(container.querySelector('.caret-icon.right')).not.toBeNull();

    const findTreeLabel = (label: string) => {
      const el = Array.from(
        container.querySelectorAll('[role="treeitem"]')
      ).find(
        item =>
          !item.classList.contains('caret-icon') && item.textContent === label
      ) as HTMLElement;
      expect(el).toBeDefined();
      return el;
    };

    act(() => {
      findTreeLabel('db_a').click();
    });
    expect(app.shell.add).toHaveBeenCalledTimes(1);
    const dbMainWidget = (app.shell.add as jest.Mock).mock
      .calls[0][0] as MainAreaWidget<Database>;
    expect(dbMainWidget.id).toBe('node-widget-db');
    expect(dbMainWidget.title.label).toBe('db_a');
    expect(dbMainWidget.title.closable).toBe(true);
    expect(dbMainWidget.content).toBeInstanceOf(Database);

    act(() => {
      findTreeLabel('db_a').click();
    });
    expect(app.shell.add).toHaveBeenCalledTimes(1);

    act(() => {
      dbMainWidget.dispose();
      findTreeLabel('db_a').click();
    });
    expect(app.shell.add).toHaveBeenCalledTimes(2);

    act(() => {
      findTreeLabel('orders').click();
    });
    expect(app.shell.add).toHaveBeenCalledTimes(3);
    const tableMainWidget = (app.shell.add as jest.Mock).mock
      .calls[2][0] as MainAreaWidget<Table>;
    expect(tableMainWidget.id).toContain('node-widget-');
    expect(tableMainWidget.title.label).toBe('orders');
    expect(tableMainWidget.content).toBeInstanceOf(Table);

    act(() => {
      tableMainWidget.dispose();
      findTreeLabel('z_total').click();
    });
    expect(app.shell.add).toHaveBeenCalledTimes(3);
  });

  it('filters tree nodes by search term and clears search on clear button click', async () => {
    localStorage.setItem('notebookValue', 'my-cluster/clusters');
    setupHappyClusterFlow();
    await renderWidget();

    const input = container.querySelector(
      'input[placeholder="Search your DBs and tables"]'
    ) as HTMLInputElement;
    expect(input).not.toBeNull();
    const setNativeValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    expect(setNativeValue).toBeDefined();

    act(() => {
      setNativeValue!.call(input, 'ORDERS');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(input.value).toBe('ORDERS');
    expect(container.textContent).toContain('orders');
    expect(container.textContent).not.toContain('users');

    const clearBtn = container.querySelector(
      'button[aria-label="toggle password visibility"]'
    ) as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    act(() => {
      clearBtn.click();
    });

    expect(input.value).toBe('');
    expect(container.textContent).toContain('users');
  });

  it('displays error messages for missing DPMS on session/cluster, API error, schema error, and unset notebook', async () => {
    localStorage.setItem('notebookValue', 'my-session/sessions');
    (DpmsService.getSessionDetailsAPIService as jest.Mock).mockImplementation(
      async (nb, _setLoading, setSession, setNoDpms) => {
        if (nb) {
          setSession(true);
          setNoDpms(true);
        }
      }
    );
    await renderWidget();
    expect(DpmsService.getSessionDetailsAPIService).toHaveBeenCalled();
    expect(container.textContent).toContain(
      'DPMS is not configured for this runtime template'
    );

    localStorage.setItem('notebookValue', 'my-cluster/clusters');
    (DpmsService.getClusterDetailsAPIService as jest.Mock).mockImplementation(
      async (nb, _setLoading, setCluster, setNoDpms) => {
        if (nb) {
          setCluster(true);
          setNoDpms(true);
        }
      }
    );
    await renderWidget();
    expect(container.textContent).toContain(
      'DPMS is not configured for this cluster'
    );

    (DpmsService.getClusterDetailsAPIService as jest.Mock).mockImplementation(
      async (nb, _setLoading, setCluster, setNoDpms, setDpms) => {
        if (nb) {
          setDpms('dpms-1');
          setNoDpms(false);
          setCluster(false);
        }
      }
    );
    (DpmsService.getDatabaseDetailsAPIService as jest.Mock).mockImplementation(
      async (
        _nb,
        dpms,
        _setDbD,
        _setDbN,
        _setTotal,
        setApiErr,
        setSchemaErr,
        setNoDpms,
        _setLoad,
        setApiMsg
      ) => {
        if (dpms) {
          setApiErr(true);
          setApiMsg('Catalog API permission denied');
          setSchemaErr(false);
          setNoDpms(true);
        }
      }
    );
    await renderWidget();
    expect(container.textContent).toContain('Catalog API permission denied');

    (DpmsService.getDatabaseDetailsAPIService as jest.Mock).mockImplementation(
      async (
        _nb,
        dpms,
        _setDbD,
        _setDbN,
        _setTotal,
        setApiErr,
        setSchemaErr,
        setNoDpms
      ) => {
        if (dpms) {
          setApiErr(false);
          setSchemaErr(true);
          setNoDpms(true);
        }
      }
    );
    await renderWidget();
    expect(container.textContent).toContain('No schema available');

    localStorage.removeItem('notebookValue');
    await renderWidget();
    expect(container.textContent).toContain('DPMS schema explorer not set up');
  });

  it('renders LoginErrorComponent when loginError or configError is set', async () => {
    (checkConfig as jest.Mock).mockImplementation(
      (_setLoggedIn, _setConfigError, setLoginError) => {
        setLoginError(true);
      }
    );
    await renderWidget();
    expect(container.textContent).toContain('Please login to continue');

    (checkConfig as jest.Mock).mockImplementation(
      (_setLoggedIn, setConfigError) => {
        setConfigError(true);
      }
    );
    await renderWidget();
    expect(container.textContent).toContain(
      'Please configure gcloud with account, project-id and region'
    );
  });
});
