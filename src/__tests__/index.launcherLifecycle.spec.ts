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

import { ILabShell, JupyterFrontEnd } from '@jupyterlab/application';
import { IThemeManager } from '@jupyterlab/apputils';
import { IDocumentManager } from '@jupyterlab/docmanager';
import {
  IDefaultFileBrowser,
  IFileBrowserFactory
} from '@jupyterlab/filebrowser';
import { ILauncher } from '@jupyterlab/launcher';
import { IMainMenu } from '@jupyterlab/mainmenu';
import { INotebookTracker, NotebookPanel } from '@jupyterlab/notebook';
import { KernelAPI, KernelSpecAPI } from '@jupyterlab/services';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import extension from '../index';
import { dpmsWidget } from '../dpms/dpmsWidget';
import { requestAPI } from '../handler/handler';
import { eventEmitter } from '../utils/signalEmitter';
import { BigQueryService } from '../bigQuery/bigQueryService';
import { RuntimeService } from '../runtime/runtimeService';
import { authApi, iconDisplay } from '../utils/utils';

jest.mock('../cluster/cluster', () => ({
  Cluster: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../batches/batches', () => ({
  Batches: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../notebookTemplates/notebookTemplates', () => ({
  NotebookTemplates: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../login/authLogin', () => ({
  AuthLogin: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../dpms/dpmsWidget', () => {
  const { Widget } = require('@lumino/widgets');
  class MockDpmsWidget extends Widget {}
  const dpmsWidgetMock = jest.fn(() => new MockDpmsWidget());
  // Preserve prototype chain so `widget instanceof dpmsWidget` succeeds in loadDpmsWidget
  dpmsWidgetMock.prototype = MockDpmsWidget.prototype;
  return { dpmsWidget: dpmsWidgetMock };
});
jest.mock('../bigQuery/bigQueryWidget', () => ({
  BigQueryWidget: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../runtime/runtimeTemplate', () => ({
  RuntimeTemplate: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../runtimeProfile/createRuntimeProfile', () => ({
  CreateRuntimeProfile: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
jest.mock('../controls/NotebookButtonExtension', () => ({
  NotebookButtonExtension: class MockNotebookButtonExtension {}
}));
jest.mock('../notifications', () => ({
  setupNotificationSystem: jest.fn()
}));
jest.mock('../bigQuery/bigQueryService', () => ({
  BigQueryService: { checkBigQueryDatasetsAPIService: jest.fn() }
}));
jest.mock('../runtime/runtimeService', () => ({
  RuntimeService: { checkDataprocApiEnabledService: jest.fn() }
}));
jest.mock('../notebookTemplates/notebookTemplatesService', () => ({
  __esModule: true,
  default: { handleClickService: jest.fn() }
}));

// Default resolved GCP service URLs satisfy src/utils/const.ts module-load IIFE.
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

jest.mock('../utils/utils', () => ({
  ...jest.requireActual('../utils/utils'),
  authApi: jest.fn(),
  iconDisplay: jest.fn()
}));

jest.mock('../utils/loggingService', () => ({
  ...jest.requireActual('../utils/loggingService'),
  DataprocLoggingService: { attach: jest.fn(), log: jest.fn() }
}));

jest.mock('@jupyterlab/services', () => {
  const actual = jest.requireActual('@jupyterlab/services');
  return {
    ...actual,
    KernelAPI: { ...actual.KernelAPI, listRunning: jest.fn() },
    KernelSpecAPI: { ...actual.KernelSpecAPI, getSpecs: jest.fn() }
  };
});

jest.mock('@jupyterlab/apputils', () => {
  const actual = jest.requireActual('@jupyterlab/apputils');
  return {
    ...actual,
    Notification: {
      ...actual.Notification,
      error: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
      success: jest.fn()
    }
  };
});

const defaultRequestAPIImpl = (requestAPI as jest.Mock).getMockImplementation();

const DEFAULT_SETTINGS = {
  enable_bigquery_integration: true,
  enable_metastore_integration: true,
  enable_cloud_storage_integration: true,
  enable_runtime_profile_integration: true
};

const DEFAULT_CREDENTIALS = {
  project_id: 'test-project',
  login_error: false,
  config_error: false
};

const DEFAULT_KERNEL_SPECS = {
  kernelspecs: {
    'session-kernel': {
      name: 'session-kernel',
      display_name: 'Session Kernel',
      argv: ['python'],
      resources: {
        endpointParentResource: 'projects/p/locations/l/sessions/s1'
      },
      metadata: {}
    },
    'cluster-kernel': {
      name: 'cluster-kernel',
      display_name: 'Cluster Kernel',
      argv: ['python'],
      resources: {
        endpointParentResource: 'projects/p/regions/r/clusters/c1'
      },
      metadata: {}
    }
  }
};

describe('extension index.ts dynamic launcher kernels and LabShell lifecycle', () => {
  const initialDocumentTitle = document.title;

  let appMock: {
    commands: { addCommand: jest.Mock; execute: jest.Mock };
    restored: Promise<void>;
    shell: { add: jest.Mock; currentWidget: { update: jest.Mock } | null };
    docRegistry: { addWidgetExtension: jest.Mock };
    serviceManager: { contents: { save: jest.Mock } };
  };
  let launcherMock: { add: jest.Mock };
  let labShellMock: { currentChanged: { connect: jest.Mock } };
  let themeManagerMock: IThemeManager;
  let settingRegistryMock: ISettingRegistry;
  let commandsMap: Map<string, any>;
  let currentChangedCallback:
    | ((
        sender: unknown,
        args: { oldValue: any; newValue: any }
      ) => Promise<void>)
    | null = null;
  let registeredEmitterListeners: Array<{
    event: string;
    listener: Parameters<typeof eventEmitter.on>[1];
  }>;
  let registeredWindowListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
  }>;

  const configureRequestAPI = (
    settings: Record<string, unknown> = DEFAULT_SETTINGS
  ) => {
    (requestAPI as jest.Mock).mockImplementation(
      (endpoint: string, ...args: unknown[]) => {
        if (endpoint === 'settings') {
          return Promise.resolve(settings);
        }
        if (endpoint.startsWith('checkResourceManager')) {
          return Promise.resolve({ status: 'OK' });
        }
        return defaultRequestAPIImpl
          ? defaultRequestAPIImpl(endpoint, ...args)
          : Promise.resolve({});
      }
    );
  };

  const activateExtension = (overrides: { launcher?: ILauncher | null } = {}) =>
    extension.activate(
      appMock as unknown as JupyterFrontEnd,
      {
        tracker: { currentWidget: { model: { path: 'workspace/path' } } }
      } as unknown as IFileBrowserFactory,
      {} as IDefaultFileBrowser,
      ('launcher' in overrides
        ? overrides.launcher
        : (launcherMock as unknown as ILauncher)) as ILauncher,
      {} as IMainMenu,
      labShellMock as unknown as ILabShell,
      {} as INotebookTracker,
      themeManagerMock,
      settingRegistryMock,
      {} as IDocumentManager
    );

  const activateNotebookPanel = async (
    label: string,
    kernelName: string | null
  ) => {
    const titleChangedConnect = jest.fn();
    const titleChangedDisconnect = jest.fn();
    const panel = Object.create(NotebookPanel.prototype, {
      title: {
        value: {
          label,
          owner: null,
          changed: {
            connect: titleChangedConnect,
            disconnect: titleChangedDisconnect
          }
        }
      },
      toolbar: { value: { update: jest.fn() } },
      sessionContext: {
        writable: true,
        value: {
          session: kernelName ? { kernel: { name: kernelName } } : null
        }
      }
    });
    panel.title.owner = panel;

    await currentChangedCallback!(labShellMock, {
      oldValue: null,
      newValue: panel
    });

    const onTitleChanged = titleChangedConnect.mock.calls[0][0] as (
      title: any
    ) => Promise<void>;

    return {
      panel,
      onTitleChanged,
      titleChangedConnect,
      titleChangedDisconnect
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    document.title = initialDocumentTitle;
    commandsMap = new Map();
    currentChangedCallback = null;
    registeredEmitterListeners = [];
    registeredWindowListeners = [];

    const originalEmitterOn = eventEmitter.on.bind(eventEmitter);
    jest.spyOn(eventEmitter, 'on').mockImplementation((event, listener) => {
      registeredEmitterListeners.push({ event, listener });
      originalEmitterOn(event, listener);
    });

    const originalAddEventListener = window.addEventListener.bind(window);
    jest
      .spyOn(window, 'addEventListener')
      .mockImplementation((type, listener, options) => {
        if (type === 'beforeunload' || type === 'load') {
          registeredWindowListeners.push({ type, listener });
        }
        originalAddEventListener(type, listener, options);
      });

    (authApi as jest.Mock).mockResolvedValue(DEFAULT_CREDENTIALS);
    (iconDisplay as jest.Mock).mockReturnValue({});
    (
      RuntimeService.checkDataprocApiEnabledService as jest.Mock
    ).mockResolvedValue({ is_enabled: true });
    (
      BigQueryService.checkBigQueryDatasetsAPIService as jest.Mock
    ).mockResolvedValue({ is_enabled: true });
    (KernelAPI.listRunning as jest.Mock).mockResolvedValue([]);
    (KernelSpecAPI.getSpecs as jest.Mock).mockResolvedValue(
      DEFAULT_KERNEL_SPECS
    );

    configureRequestAPI();

    appMock = {
      commands: {
        addCommand: jest.fn((id: string, options: any) => {
          commandsMap.set(id, options);
          return { dispose: jest.fn() };
        }),
        execute: jest.fn().mockResolvedValue({ path: 'test-doc-path' })
      },
      restored: new Promise<void>(() => {}),
      shell: { add: jest.fn(), currentWidget: { update: jest.fn() } },
      docRegistry: { addWidgetExtension: jest.fn() },
      serviceManager: {
        contents: { save: jest.fn().mockResolvedValue({}) }
      }
    };

    launcherMock = { add: jest.fn() };
    labShellMock = {
      currentChanged: {
        connect: jest.fn(cb => {
          currentChangedCallback = cb;
        })
      }
    };
    themeManagerMock = {
      theme: 'JupyterLab Light',
      isLight: jest.fn().mockReturnValue(true),
      themeChanged: { connect: jest.fn() }
    } as unknown as IThemeManager;
    settingRegistryMock = {
      load: jest.fn().mockResolvedValue({
        get: jest.fn().mockReturnValue({ composite: 'us-central1' })
      })
    } as unknown as ISettingRegistry;
  });

  afterEach(() => {
    registeredEmitterListeners.splice(0).forEach(({ event, listener }) => {
      eventEmitter.off(event, listener);
    });
    registeredWindowListeners.splice(0).forEach(({ type, listener }) => {
      window.removeEventListener(type, listener);
    });
    document.title = initialDocumentTitle;
    jest.restoreAllMocks();
  });

  describe('Dynamic launcher kernels, optional launcher, and load notifications', () => {
    it('should resolve icon for dynamic serverless kernel command via iconDisplay', async () => {
      await activateExtension();

      const sessionKernelCmd = commandsMap.get(
        'notebook:create-session-kernel'
      );
      expect(sessionKernelCmd.icon()).toBeDefined();
      expect(iconDisplay).toHaveBeenCalledWith(
        DEFAULT_KERNEL_SPECS.kernelspecs['session-kernel'],
        themeManagerMock
      );
    });

    it('should execute dynamic serverless notebook kernel command to create and open a notebook', async () => {
      await activateExtension();

      const sessionKernelCmd = commandsMap.get(
        'notebook:create-session-kernel'
      );
      await sessionKernelCmd.execute();

      expect(appMock.commands.execute).toHaveBeenCalledWith(
        'docmanager:new-untitled',
        {
          type: 'notebook',
          path: '',
          kernel: { name: 'session-kernel' }
        }
      );
      expect(appMock.commands.execute).toHaveBeenCalledWith('docmanager:open', {
        kernel: { name: 'session-kernel' },
        path: 'test-doc-path',
        factory: 'notebook'
      });
    });

    it('should resolve icon for dynamic cluster kernel command via iconDisplay', async () => {
      await activateExtension();

      const clusterKernelCmd = commandsMap.get(
        'notebook:create-cluster-kernel'
      );
      expect(clusterKernelCmd.icon()).toBeDefined();
      expect(iconDisplay).toHaveBeenCalledWith(
        DEFAULT_KERNEL_SPECS.kernelspecs['cluster-kernel'],
        themeManagerMock
      );
    });

    it('should execute dynamic cluster notebook kernel command to create and open a notebook', async () => {
      await activateExtension();

      const clusterKernelCmd = commandsMap.get(
        'notebook:create-cluster-kernel'
      );
      await clusterKernelCmd.execute();

      expect(appMock.commands.execute).toHaveBeenCalledWith(
        'docmanager:new-untitled',
        {
          type: 'notebook',
          path: '',
          kernel: { name: 'cluster-kernel' }
        }
      );
      expect(appMock.commands.execute).toHaveBeenCalledWith('docmanager:open', {
        kernel: { name: 'cluster-kernel' },
        path: 'test-doc-path',
        factory: 'notebook'
      });
    });

    it('should ignore undefined kernel specs and kernels without endpointParentResource', async () => {
      (KernelSpecAPI.getSpecs as jest.Mock).mockResolvedValueOnce({
        kernelspecs: {
          'undefined-spec': undefined,
          'no-endpoint-kernel': {
            name: 'no-endpoint-kernel',
            display_name: 'No Endpoint',
            argv: ['python'],
            resources: {},
            metadata: {}
          }
        }
      });

      await activateExtension();

      expect(commandsMap.has('notebook:create-undefined-spec')).toBe(false);
      expect(commandsMap.has('notebook:create-no-endpoint-kernel')).toBe(false);
      expect(launcherMock.add).not.toHaveBeenCalledWith(
        expect.objectContaining({ category: 'Dataproc Cluster Notebooks' })
      );
    });

    it('should skip launcher registration when optional launcher is not provided', async () => {
      await activateExtension({ launcher: null });

      expect(launcherMock.add).not.toHaveBeenCalled();
    });

    it('should execute apputils:notify with Dataproc message on extension load when bigquery is disabled', async () => {
      configureRequestAPI({
        enable_bigquery_integration: false,
        enable_metastore_integration: false
      });

      await activateExtension();

      expect(appMock.commands.execute).toHaveBeenCalledWith(
        'apputils:notify',
        expect.objectContaining({
          message: 'Dataproc Jupyter Plugin Successfully Loaded',
          type: 'success'
        })
      );
    });
  });

  describe('LabShell currentChanged and titleChanged lifecycle', () => {
    it('should connect title listener and update toolbar when switching to a NotebookPanel', async () => {
      await activateExtension();
      const { panel, titleChangedConnect } = await activateNotebookPanel(
        'test.ipynb',
        'cluster-kernel'
      );

      expect(titleChangedConnect).toHaveBeenCalledTimes(1);
      expect(panel.toolbar.update).toHaveBeenCalledTimes(1);
    });

    it('should update notebookValue and document.title for a cluster kernel notebook', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'test.ipynb',
        'cluster-kernel'
      );

      await onTitleChanged(panel.title);

      expect(localStorage.getItem('notebookValue')).toBe('c1/clusters');
      expect(document.title).toBe('test.ipynb');
    });

    it('should disconnect title listener and stash oldNotebookValue when switching from a notebook to Launcher', async () => {
      await activateExtension();
      const { panel, onTitleChanged, titleChangedDisconnect } =
        await activateNotebookPanel('test.ipynb', 'cluster-kernel');
      await onTitleChanged(panel.title);

      await currentChangedCallback!(labShellMock, {
        oldValue: panel,
        newValue: { title: { label: 'Launcher' } }
      });

      expect(titleChangedDisconnect).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('oldNotebookValue')).toBe('c1/clusters');
      expect(localStorage.getItem('notebookValue')).toBeNull();
    });

    it('should update notebookValue and reload dpmsWidget for a session kernel notebook', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'session.ipynb',
        'session-kernel'
      );
      (dpmsWidget as unknown as jest.Mock).mockClear();

      await onTitleChanged(panel.title);

      expect(localStorage.getItem('notebookValue')).toBe('kernel/sessions');
      expect(document.title).toBe('session.ipynb');
      expect(dpmsWidget).toHaveBeenCalledTimes(1);
    });

    it('should not recreate dpmsWidget when session kernel notebookValue is unchanged', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'session.ipynb',
        'session-kernel'
      );
      await onTitleChanged(panel.title);

      (dpmsWidget as unknown as jest.Mock).mockClear();
      await onTitleChanged(panel.title);

      expect(localStorage.getItem('notebookValue')).toBe('kernel/sessions');
      expect(dpmsWidget).not.toHaveBeenCalled();
    });

    it('should restore oldNotebookValue when switching from a plugin tab back to a regular widget', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'session.ipynb',
        'session-kernel'
      );
      await onTitleChanged(panel.title);

      await currentChangedCallback!(labShellMock, {
        oldValue: panel,
        newValue: { title: { label: 'Clusters' } }
      });
      await currentChangedCallback!(labShellMock, {
        oldValue: { title: { label: 'Clusters' } },
        newValue: { title: { label: 'script.py' } }
      });

      expect(localStorage.getItem('notebookValue')).toBe('kernel/sessions');
    });

    it('should default notebookValue to empty string when switching to a regular widget without oldNotebookValue', async () => {
      await activateExtension();

      await currentChangedCallback!(labShellMock, {
        oldValue: null,
        newValue: { title: { label: 'README.md' } }
      });

      expect(localStorage.getItem('notebookValue')).toBe('');
    });

    it('should clear notebookValue when NotebookPanel has no active kernel', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'idle.ipynb',
        null
      );

      localStorage.setItem('notebookValue', 'c1/clusters');
      await onTitleChanged(panel.title);

      expect(localStorage.getItem('notebookValue')).toBeNull();
      expect(document.title).toBe('idle.ipynb');
    });

    it('should update document.title without setting notebookValue when kernel is not in kernel specs', async () => {
      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'unregistered.ipynb',
        'unregistered-kernel'
      );
      (dpmsWidget as unknown as jest.Mock).mockClear();

      await onTitleChanged(panel.title);

      expect(document.title).toBe('unregistered.ipynb');
      expect(localStorage.getItem('notebookValue')).toBeNull();
      expect(dpmsWidget).not.toHaveBeenCalled();
    });

    it('should update document.title without setting notebookValue when kernel spec lacks endpointParentResource', async () => {
      (KernelSpecAPI.getSpecs as jest.Mock).mockResolvedValueOnce({
        kernelspecs: {
          'no-endpoint-kernel': {
            name: 'no-endpoint-kernel',
            display_name: 'No Endpoint',
            argv: ['python'],
            resources: {},
            metadata: {}
          }
        }
      });

      await activateExtension();
      const { panel, onTitleChanged } = await activateNotebookPanel(
        'no-endpoint.ipynb',
        'no-endpoint-kernel'
      );
      (dpmsWidget as unknown as jest.Mock).mockClear();

      await onTitleChanged(panel.title);

      expect(document.title).toBe('no-endpoint.ipynb');
      expect(localStorage.getItem('notebookValue')).toBeNull();
      expect(dpmsWidget).not.toHaveBeenCalled();
    });

    it('should update document.title without modifying notebookValue for non-NotebookPanel title owners', async () => {
      await activateExtension();
      const { onTitleChanged } = await activateNotebookPanel(
        'test.ipynb',
        'cluster-kernel'
      );

      await onTitleChanged({ label: 'Plain Tab', owner: {} });

      expect(document.title).toBe('Plain Tab');
      expect(localStorage.getItem('notebookValue')).toBeNull();
    });
  });
});
