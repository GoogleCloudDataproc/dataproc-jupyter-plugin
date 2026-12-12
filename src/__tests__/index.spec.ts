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

import { Panel, Widget } from '@lumino/widgets';
import {
  ILabShell,
  JupyterFrontEnd,
  JupyterLab
} from '@jupyterlab/application';
import {
  IThemeManager,
  MainAreaWidget,
  Notification
} from '@jupyterlab/apputils';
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
import { PLUGIN_ID } from '../utils/const';
import { DataprocLoggingService } from '../utils/loggingService';
import { NotebookButtonExtension } from '../controls/NotebookButtonExtension';
import { CreateRuntimeProfile } from '../runtimeProfile/createRuntimeProfile';
import { RuntimeTemplate } from '../runtime/runtimeTemplate';
import { Cluster } from '../cluster/cluster';
import { Batches } from '../batches/batches';
import { NotebookTemplates } from '../notebookTemplates/notebookTemplates';
import { AuthLogin } from '../login/authLogin';
import { BigQueryWidget } from '../bigQuery/bigQueryWidget';
import { dpmsWidget } from '../dpms/dpmsWidget';
import { requestAPI } from '../handler/handler';
import { eventEmitter } from '../utils/signalEmitter';
import NotebookTemplateService from '../notebookTemplates/notebookTemplatesService';
import { BigQueryService } from '../bigQuery/bigQueryService';
import { RuntimeService } from '../runtime/runtimeService';
import { authApi, iconDisplay } from '../utils/utils';
import { setupNotificationSystem } from '../notifications';

jest.mock('../cluster/cluster', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    Cluster: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../batches/batches', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    Batches: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../notebookTemplates/notebookTemplates', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    NotebookTemplates: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../login/authLogin', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    AuthLogin: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../dpms/dpmsWidget', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  class MockDpmsWidget extends LuminoWidget {}
  const dpmsWidgetMock = jest.fn(() => new MockDpmsWidget());
  // Preserve prototype chain so `widget instanceof dpmsWidget` succeeds in loadDpmsWidget
  dpmsWidgetMock.prototype = MockDpmsWidget.prototype;
  return { dpmsWidget: dpmsWidgetMock };
});

jest.mock('../bigQuery/bigQueryWidget', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    BigQueryWidget: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../runtime/runtimeTemplate', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    RuntimeTemplate: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../runtimeProfile/createRuntimeProfile', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    CreateRuntimeProfile: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

jest.mock('../controls/NotebookButtonExtension', () => ({
  NotebookButtonExtension: class MockNotebookButtonExtension {}
}));

jest.mock('../notifications', () => ({
  setupNotificationSystem: jest.fn()
}));

jest.mock('../bigQuery/bigQueryService', () => ({
  BigQueryService: {
    checkBigQueryDatasetsAPIService: jest.fn()
  }
}));

jest.mock('../runtime/runtimeService', () => ({
  RuntimeService: {
    checkDataprocApiEnabledService: jest.fn()
  }
}));

jest.mock('../notebookTemplates/notebookTemplatesService', () => ({
  __esModule: true,
  default: {
    handleClickService: jest.fn()
  }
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
  DataprocLoggingService: {
    attach: jest.fn(),
    log: jest.fn()
  }
}));

jest.mock('@jupyterlab/services', () => {
  const actual = jest.requireActual('@jupyterlab/services');
  return {
    ...actual,
    KernelAPI: {
      ...actual.KernelAPI,
      listRunning: jest.fn()
    },
    KernelSpecAPI: {
      ...actual.KernelSpecAPI,
      getSpecs: jest.fn()
    }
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

const flushPromises = () =>
  new Promise<void>(resolve => setTimeout(resolve, 0));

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

const SAMPLE_RUNTIME_PROFILE = {
  name: 'projects/test-project/locations/us-central1/sessionTemplates/sample-profile',
  jupyterSession: { displayName: 'sample-profile', kernel: 'PYTHON' }
};

interface IMockRequestApiOverrides {
  settings?: Record<string, unknown>;
  checkResourceManager?:
    | { status: string; error?: string }
    | (() => Promise<unknown>);
  jupyterlabVersion?: string | (() => Promise<unknown>);
  updatePlugin?: Record<string, unknown> | (() => Promise<unknown>);
}

describe('extension index.ts comprehensive test suite', () => {
  const initialDocumentTitle = document.title;

  let appMock: {
    commands: {
      addCommand: jest.Mock;
      execute: jest.Mock;
    };
    restored: Promise<void>;
    shell: {
      add: jest.Mock;
      activateById: jest.Mock;
      currentWidget: { update: jest.Mock } | null;
    };
    docRegistry: {
      addWidgetExtension: jest.Mock;
    };
    serviceManager: {
      contents: {
        save: jest.Mock;
      };
    };
  };
  let factoryMock: {
    tracker: {
      currentWidget: { model: { path: string } } | null;
    };
  };
  let defaultFileBrowserMock: IDefaultFileBrowser;
  let launcherMock: { add: jest.Mock };
  let mainMenuMock: IMainMenu;
  let labShellMock: {
    currentChanged: { connect: jest.Mock };
  };
  let notebookTrackerMock: INotebookTracker;
  let themeManagerMock: {
    theme: string | null;
    isLight: jest.Mock;
    themeChanged: { connect: jest.Mock };
  };
  let settingRegistryMock: { load: jest.Mock };
  let documentManagerMock: IDocumentManager;

  let commandsMap: Map<string, any>;
  let currentChangedCallback:
    | ((
        sender: unknown,
        args: { oldValue: any; newValue: any }
      ) => Promise<void>)
    | null = null;
  let themeChangedCallback: (() => void) | null = null;
  let resolveRestored: () => void;
  let rejectRestored: (reason?: unknown) => void;
  let registeredEmitterListeners: Array<{
    event: string;
    listener: Parameters<typeof eventEmitter.on>[1];
  }>;
  let registeredWindowListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
  }>;

  const configureRequestAPI = (overrides: IMockRequestApiOverrides = {}) => {
    const settingsResponse = overrides.settings ?? DEFAULT_SETTINGS;
    const resourceManagerHandler = overrides.checkResourceManager ?? {
      status: 'OK'
    };
    const versionHandler = overrides.jupyterlabVersion ?? '0.1.0';
    const updatePluginHandler = overrides.updatePlugin ?? {};

    (requestAPI as jest.Mock).mockImplementation(
      (endpoint: string, ...args: unknown[]) => {
        if (endpoint === 'settings') {
          return Promise.resolve(settingsResponse);
        }
        if (endpoint.startsWith('checkResourceManager')) {
          return typeof resourceManagerHandler === 'function'
            ? resourceManagerHandler()
            : Promise.resolve(resourceManagerHandler);
        }
        if (endpoint.startsWith('jupyterlabVersion')) {
          return typeof versionHandler === 'function'
            ? versionHandler()
            : Promise.resolve(versionHandler);
        }
        if (endpoint.startsWith('updatePlugin')) {
          return typeof updatePluginHandler === 'function'
            ? updatePluginHandler()
            : Promise.resolve(updatePluginHandler);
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
      factoryMock as unknown as IFileBrowserFactory,
      defaultFileBrowserMock,
      ('launcher' in overrides
        ? overrides.launcher
        : (launcherMock as unknown as ILauncher)) as ILauncher,
      mainMenuMock,
      labShellMock as unknown as ILabShell,
      notebookTrackerMock,
      themeManagerMock as unknown as IThemeManager,
      settingRegistryMock as unknown as ISettingRegistry,
      documentManagerMock
    );

  const getLeftSidePanels = () => {
    const leftShellCalls = appMock.shell.add.mock.calls.filter(
      call => call[1] === 'left'
    );
    return {
      bqPanel: leftShellCalls[0]?.[0] as Panel | undefined,
      dpmsPanel: leftShellCalls[1]?.[0] as Panel | undefined
    };
  };

  const getLastOpenedMainTab = () => {
    const calls = appMock.shell.add.mock.calls;
    return calls[calls.length - 1][0] as MainAreaWidget;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    document.title = initialDocumentTitle;
    commandsMap = new Map();
    currentChangedCallback = null;
    themeChangedCallback = null;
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
      restored: new Promise<void>((resolve, reject) => {
        resolveRestored = resolve;
        rejectRestored = reject;
      }),
      shell: {
        add: jest.fn(),
        activateById: jest.fn(),
        currentWidget: {
          update: jest.fn()
        }
      },
      docRegistry: {
        addWidgetExtension: jest.fn()
      },
      serviceManager: {
        contents: {
          save: jest.fn().mockResolvedValue({})
        }
      }
    };

    factoryMock = {
      tracker: {
        currentWidget: {
          model: {
            path: 'workspace/path'
          }
        }
      }
    };

    defaultFileBrowserMock = {} as IDefaultFileBrowser;
    launcherMock = { add: jest.fn() };
    mainMenuMock = {} as IMainMenu;

    labShellMock = {
      currentChanged: {
        connect: jest.fn(cb => {
          currentChangedCallback = cb;
        })
      }
    };

    notebookTrackerMock = {} as INotebookTracker;

    themeManagerMock = {
      theme: 'JupyterLab Light',
      isLight: jest.fn().mockReturnValue(true),
      themeChanged: {
        connect: jest.fn(cb => {
          themeChangedCallback = cb;
        })
      }
    };

    settingRegistryMock = {
      load: jest.fn().mockResolvedValue({
        get: jest.fn().mockReturnValue({ composite: 'us-central1' })
      })
    };

    documentManagerMock = {} as IDocumentManager;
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

  describe('1. Plugin metadata and initial activation sequence', () => {
    it('should export plugin metadata with PLUGIN_ID, autoStart, and optional dependencies', () => {
      expect(extension.id).toBe(PLUGIN_ID);
      expect(extension.autoStart).toBe(true);
      expect(Array.isArray(extension.optional)).toBe(true);
    });

    it('should attach DataprocLoggingService on activation', async () => {
      await activateExtension();

      expect(DataprocLoggingService.attach).toHaveBeenCalledTimes(1);
    });

    it('should register NotebookButtonExtension on the Notebook document registry', async () => {
      await activateExtension();

      expect(appMock.docRegistry.addWidgetExtension).toHaveBeenCalledWith(
        'Notebook',
        expect.any(NotebookButtonExtension)
      );
    });

    it('should initialize notification system with app on activation', async () => {
      await activateExtension();

      expect(setupNotificationSystem).toHaveBeenCalledWith(appMock);
    });

    it('should remove notebookValue from localStorage on window beforeunload', async () => {
      localStorage.setItem('notebookValue', 'test-cluster');

      await activateExtension();

      window.dispatchEvent(new Event('beforeunload'));
      expect(localStorage.getItem('notebookValue')).toBeNull();
    });

    it('should run executeApiChecks after app.restored resolves when document is complete', async () => {
      await activateExtension();

      resolveRestored();
      await flushPromises();

      expect(RuntimeService.checkDataprocApiEnabledService).toHaveBeenCalled();
      expect(
        BigQueryService.checkBigQueryDatasetsAPIService
      ).toHaveBeenCalled();
      expect(requestAPI).toHaveBeenCalledWith(
        'jupyterlabVersion?packageName=dataproc_jupyter_plugin',
        { method: 'GET' }
      );
    });

    it('should defer executeApiChecks until window load event when document.readyState is loading', async () => {
      jest.spyOn(document, 'readyState', 'get').mockReturnValue('loading');

      await activateExtension();

      resolveRestored();
      await flushPromises();

      expect(requestAPI).not.toHaveBeenCalledWith(
        'jupyterlabVersion?packageName=dataproc_jupyter_plugin',
        { method: 'GET' }
      );

      window.dispatchEvent(new Event('load'));
      await flushPromises();

      expect(requestAPI).toHaveBeenCalledWith(
        'jupyterlabVersion?packageName=dataproc_jupyter_plugin',
        { method: 'GET' }
      );
    });

    it('should log an error when app.restored rejects', async () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      await activateExtension();

      const restoreError = new Error('restoration failed');
      rejectRestored(restoreError);
      await flushPromises();

      expect(errorSpy).toHaveBeenCalledWith(
        'Error during app restoration:',
        restoreError
      );
    });
  });

  describe('2. Side panels initialization and theme switching', () => {
    it('should add BigQuery Dataset Explorer side panel at rank 1000 when enabled', async () => {
      await activateExtension();

      expect(BigQueryWidget).toHaveBeenCalledWith(
        appMock as unknown as JupyterLab,
        settingRegistryMock,
        true,
        themeManagerMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(Panel),
        'left',
        { rank: 1000 }
      );
    });

    it('should add DPMS side panel at rank 1001 when enabled', async () => {
      await activateExtension();

      expect(dpmsWidget).toHaveBeenCalledWith(
        appMock as unknown as JupyterLab,
        themeManagerMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(Panel),
        'left',
        { rank: 1001 }
      );
    });

    it('should coerce string feature flags ("true" and "1") to enable side panels', async () => {
      configureRequestAPI({
        settings: {
          enable_bigquery_integration: 'true',
          enable_metastore_integration: '1'
        }
      });

      await activateExtension();

      expect(BigQueryWidget).toHaveBeenCalled();
      expect(dpmsWidget).toHaveBeenCalledTimes(1);
    });

    it('should not initialize side panels when feature flags are falsy string ("false") or undefined', async () => {
      localStorage.setItem('notebookValue', 'existing-c1/clusters');
      configureRequestAPI({
        settings: {
          enable_bigquery_integration: 'false',
          enable_metastore_integration: undefined
        }
      });

      await activateExtension();

      expect(BigQueryWidget).not.toHaveBeenCalled();
      expect(dpmsWidget).not.toHaveBeenCalled();
      expect(appMock.shell.add).not.toHaveBeenCalledWith(
        expect.any(Panel),
        'left',
        expect.anything()
      );
    });

    it('should early-return from theme change handler when no side panels are initialized', async () => {
      configureRequestAPI({
        settings: {
          enable_bigquery_integration: false,
          enable_metastore_integration: false
        }
      });

      await activateExtension();

      themeManagerMock.isLight.mockClear();
      themeChangedCallback!();
      expect(themeManagerMock.isLight).not.toHaveBeenCalled();
    });

    it('should reload DPMS widget and dispose previous dpmsWidget when notebookValue is preset in localStorage', async () => {
      localStorage.setItem('notebookValue', 'existing-c1/clusters');

      await activateExtension();

      const dpmsMock = dpmsWidget as unknown as jest.Mock;
      expect(dpmsMock).toHaveBeenCalledTimes(2);
      const firstInstance = dpmsMock.mock.results[0].value as Widget;
      const secondInstance = dpmsMock.mock.results[1].value as Widget;
      expect(firstInstance.isDisposed).toBe(true);
      expect(secondInstance.isDisposed).toBe(false);
    });

    it('should apply dark side panel icons when switching to a dark theme', async () => {
      await activateExtension();
      const { bqPanel, dpmsPanel } = getLeftSidePanels();

      themeManagerMock.isLight.mockReturnValue(false);
      themeChangedCallback!();

      expect((bqPanel?.title.icon as any).name).toBe(
        'launcher:dataset-explorer-icon-dark'
      );
      expect((dpmsPanel?.title.icon as any).name).toBe(
        'launcher:dpms-icon-dark'
      );
    });

    it('should apply light side panel icons when switching to a light theme', async () => {
      await activateExtension();
      const { bqPanel, dpmsPanel } = getLeftSidePanels();

      themeManagerMock.isLight.mockReturnValue(false);
      themeChangedCallback!();

      themeManagerMock.isLight.mockReturnValue(true);
      themeChangedCallback!();

      expect((bqPanel?.title.icon as any).name).toBe(
        'launcher:dataset-explorer-icon'
      );
      expect((dpmsPanel?.title.icon as any).name).toBe('launcher:dpms-icon');
    });

    it('should default to light side panel icons without calling isLight when theme is null', async () => {
      await activateExtension();
      const { bqPanel, dpmsPanel } = getLeftSidePanels();

      themeManagerMock.isLight.mockReturnValue(false);
      themeChangedCallback!();
      expect((dpmsPanel?.title.icon as any).name).toBe(
        'launcher:dpms-icon-dark'
      );

      themeManagerMock.theme = null;
      themeManagerMock.isLight.mockClear();
      themeChangedCallback!();

      expect(themeManagerMock.isLight).not.toHaveBeenCalled();
      expect((bqPanel?.title.icon as any).name).toBe(
        'launcher:dataset-explorer-icon'
      );
      expect((dpmsPanel?.title.icon as any).name).toBe('launcher:dpms-icon');
    });
  });

  describe('3. Event emitter signal handlers', () => {
    it('should respond to dataprocConfigChange signal', async () => {
      await activateExtension();

      eventEmitter.emit('dataprocConfigChange', 'config updated');
      await flushPromises();

      expect(RuntimeService.checkDataprocApiEnabledService).toHaveBeenCalled();
    });
  });

  describe('4. Resource Manager and JupyterLab version checks', () => {
    it('should notify error if resource manager API returns error', async () => {
      configureRequestAPI({
        settings: {
          enable_bigquery_integration: false,
          enable_metastore_integration: false
        },
        checkResourceManager: {
          status: 'ERROR',
          error:
            'API [cloudresourcemanager.googleapis.com] not enabled on project'
        }
      });

      await activateExtension();

      expect(Notification.error).toHaveBeenCalledWith(
        expect.stringContaining('Cloud Resource Manager API is not enabled'),
        expect.objectContaining({ autoClose: false })
      );
    });
  });

  describe('5. Component Commands Registration & Execution', () => {
    beforeEach(async () => {
      await activateExtension();
    });

    it('should register and execute create-runtime-template-component command', () => {
      const command = commandsMap.get('create-runtime-template-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('Create a new runtime template');
      expect(command.label).toBe('New Runtime Template');

      command.execute();
      expect(RuntimeTemplate).toHaveBeenCalledWith(
        appMock,
        launcherMock,
        themeManagerMock,
        settingRegistryMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
    });

    it('should register and execute create-runtime-profile-component command', () => {
      const command = commandsMap.get('create-runtime-profile-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('Create Runtime Profile');
      expect(command.label).toBe('Create Runtime Profile');

      command.execute();
      expect(CreateRuntimeProfile).toHaveBeenCalledWith(
        appMock,
        launcherMock,
        themeManagerMock,
        settingRegistryMock,
        undefined
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
      expect(getLastOpenedMainTab().title.label).toBe(
        'Create a runtime profile'
      );
    });

    it('should open create-runtime-profile-component in edit mode when mode is edit', () => {
      const command = commandsMap.get('create-runtime-profile-component');

      command.execute({ mode: 'edit', profile: SAMPLE_RUNTIME_PROFILE });

      expect(CreateRuntimeProfile).toHaveBeenLastCalledWith(
        appMock,
        launcherMock,
        themeManagerMock,
        settingRegistryMock,
        SAMPLE_RUNTIME_PROFILE
      );
      expect(getLastOpenedMainTab().title.label).toBe('Edit runtime profile');
    });

    it('should open create-runtime-profile-component in create mode when profile is passed without edit mode', () => {
      const command = commandsMap.get('create-runtime-profile-component');

      command.execute({ profile: SAMPLE_RUNTIME_PROFILE });

      expect(CreateRuntimeProfile).toHaveBeenLastCalledWith(
        appMock,
        launcherMock,
        themeManagerMock,
        settingRegistryMock,
        undefined
      );
      expect(getLastOpenedMainTab().title.label).toBe(
        'Create a runtime profile'
      );
    });

    it('should activate existing edit tab instead of opening a duplicate for the same profile', () => {
      const command = commandsMap.get('create-runtime-profile-component');
      const addsBefore = appMock.shell.add.mock.calls.length;

      command.execute({ mode: 'edit', profile: SAMPLE_RUNTIME_PROFILE });
      const editWidget = appMock.shell.add.mock.calls[addsBefore][0];

      command.execute({ mode: 'edit', profile: { ...SAMPLE_RUNTIME_PROFILE } });

      expect(appMock.shell.add).toHaveBeenCalledTimes(addsBefore + 1);
      expect(appMock.shell.activateById).toHaveBeenCalledWith(editWidget.id);
    });

    it('should open a separate edit tab for a different runtime profile', () => {
      const command = commandsMap.get('create-runtime-profile-component');
      const addsBefore = appMock.shell.add.mock.calls.length;

      command.execute({ mode: 'edit', profile: SAMPLE_RUNTIME_PROFILE });
      command.execute({
        mode: 'edit',
        profile: {
          ...SAMPLE_RUNTIME_PROFILE,
          name: `${SAMPLE_RUNTIME_PROFILE.name}-2`
        }
      });

      expect(appMock.shell.add).toHaveBeenCalledTimes(addsBefore + 2);
    });

    it('should open a new edit tab after a previously opened edit tab is disposed', () => {
      const command = commandsMap.get('create-runtime-profile-component');
      const addsBefore = appMock.shell.add.mock.calls.length;

      command.execute({ mode: 'edit', profile: SAMPLE_RUNTIME_PROFILE });
      const editWidget = appMock.shell.add.mock.calls[addsBefore][0];
      editWidget.dispose();

      command.execute({ mode: 'edit', profile: SAMPLE_RUNTIME_PROFILE });

      expect(appMock.shell.add).toHaveBeenCalledTimes(addsBefore + 2);
    });

    it('should register and execute create-cluster-component command', () => {
      const command = commandsMap.get('create-cluster-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('Clusters');
      expect(command.label).toBe('Clusters');

      command.execute();
      expect(Cluster).toHaveBeenCalledWith(
        settingRegistryMock,
        appMock,
        themeManagerMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
    });

    it('should register and execute create-batches-component command', () => {
      const command = commandsMap.get('create-batches-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('Serverless');
      expect(command.label).toBe('Serverless');

      command.execute();
      expect(Batches).toHaveBeenCalledWith(
        settingRegistryMock,
        appMock,
        themeManagerMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
    });

    it('should register and execute create-template-component command', () => {
      const command = commandsMap.get('create-template-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('Notebook Templates');
      expect(command.label).toBe('Notebook Templates');

      command.execute();
      expect(NotebookTemplates).toHaveBeenCalledWith(
        appMock,
        themeManagerMock,
        factoryMock,
        settingRegistryMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
    });

    it('should register and execute cloud-dataproc-settings:configure command', () => {
      const command = commandsMap.get('cloud-dataproc-settings:configure');
      expect(command).toBeDefined();
      expect(command.label).toBe('Google Cloud Settings');

      command.execute();
      expect(AuthLogin).toHaveBeenCalledWith(
        appMock,
        launcherMock,
        settingRegistryMock,
        themeManagerMock
      );
      expect(appMock.shell.add).toHaveBeenCalledWith(
        expect.any(MainAreaWidget),
        'main'
      );
    });

    it('should register and execute create-bigquery-notebook-component command', async () => {
      const command = commandsMap.get('create-bigquery-notebook-component');
      expect(command).toBeDefined();
      expect(command.caption).toBe('BigQuery DataFrames');
      expect(command.label).toBe('BigQuery DataFrames');

      await command.execute();
      expect(NotebookTemplateService.handleClickService).toHaveBeenCalled();
    });

    it('should filter icon when isPalette is true on commands with icon functions', () => {
      const templateCmd = commandsMap.get('create-runtime-template-component');
      expect(templateCmd.icon({ isPalette: true })).toBeNull();
      expect(templateCmd.icon({ isPalette: false })).toBeDefined();

      const profileCmd = commandsMap.get('create-runtime-profile-component');
      expect(profileCmd.icon({ isPalette: true })).toBeNull();
      expect(profileCmd.icon({ isPalette: false })).toBeDefined();

      const clusterCmd = commandsMap.get('create-cluster-component');
      expect(clusterCmd.icon({ isPalette: true })).toBeNull();
      expect(clusterCmd.icon({ isPalette: false })).toBeDefined();

      const batchesCmd = commandsMap.get('create-batches-component');
      expect(batchesCmd.icon({ isPalette: true })).toBeNull();
      expect(batchesCmd.icon({ isPalette: false })).toBeDefined();

      const nbTemplatesCmd = commandsMap.get('create-template-component');
      expect(nbTemplatesCmd.icon({ isPalette: true })).toBeNull();
      expect(nbTemplatesCmd.icon({ isPalette: false })).toBeDefined();
    });
  });

  describe('6. Launcher Items & Dynamic Kernels', () => {
    it('should add BigQuery Notebooks launcher entry when bigquery is enabled', async () => {
      await activateExtension();

      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-bigquery-notebook-component',
          category: 'BigQuery Notebooks',
          rank: 1
        })
      );
    });

    it('should add serverless and cluster notebook kernel commands to launcher', async () => {
      await activateExtension();

      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'notebook:create-session-kernel',
          category: 'Dataproc Serverless Spark'
        })
      );

      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'notebook:create-cluster-kernel',
          category: 'Dataproc Cluster Notebooks'
        })
      );
    });

    it('should execute dynamic serverless notebook kernel command to create and open a notebook', async () => {
      await activateExtension();

      const sessionKernelCmd = commandsMap.get(
        'notebook:create-session-kernel'
      );
      expect(sessionKernelCmd).toBeDefined();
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

    it('should add static commands to launcher with correct categories and ranks', async () => {
      await activateExtension();

      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-runtime-profile-component',
          category: 'Dataproc Serverless Spark'
        })
      );
      expect(launcherMock.add).not.toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-runtime-template-component'
        })
      );
      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-cluster-component',
          rank: 1
        })
      );
      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-batches-component',
          rank: 2
        })
      );
      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-template-component',
          rank: 3
        })
      );
    });

    it('should add create-runtime-template-component to launcher when runtime profile is disabled', async () => {
      configureRequestAPI({
        settings: {
          ...DEFAULT_SETTINGS,
          enable_runtime_profile_integration: false
        }
      });

      await activateExtension();

      expect(launcherMock.add).toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-runtime-template-component',
          category: 'Dataproc Serverless Spark'
        })
      );
      expect(launcherMock.add).not.toHaveBeenCalledWith(
        expect.objectContaining({
          command: 'create-runtime-profile-component'
        })
      );
    });

    it('should execute apputils:notify on extension load', async () => {
      await activateExtension();

      expect(appMock.commands.execute).toHaveBeenCalledWith(
        'apputils:notify',
        expect.objectContaining({
          message: 'BigQuery Plugin Successfully Loaded',
          type: 'success'
        })
      );
    });
  });

  describe('7. LabShell currentChanged and titleChanged lifecycle', () => {
    const activateNotebookPanel = async (label: string, kernelName: string) => {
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
        toolbar: {
          value: {
            update: jest.fn()
          }
        },
        sessionContext: {
          value: {
            session: {
              kernel: {
                name: kernelName
              }
            }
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

    it('should connect title listener and update toolbar when switching to a NotebookPanel', async () => {
      await activateExtension();
      expect(currentChangedCallback).toBeDefined();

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
  });
});
