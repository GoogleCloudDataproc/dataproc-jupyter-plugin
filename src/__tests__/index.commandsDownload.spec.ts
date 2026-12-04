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

import * as path from 'path';
import { ILabShell, JupyterFrontEnd } from '@jupyterlab/application';
import { IThemeManager, MainAreaWidget } from '@jupyterlab/apputils';
import { IDocumentManager } from '@jupyterlab/docmanager';
import {
  IDefaultFileBrowser,
  IFileBrowserFactory
} from '@jupyterlab/filebrowser';
import { ILauncher } from '@jupyterlab/launcher';
import { IMainMenu } from '@jupyterlab/mainmenu';
import { INotebookTracker } from '@jupyterlab/notebook';
import { KernelAPI, KernelSpecAPI } from '@jupyterlab/services';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import extension from '../index';
import { CreateRuntimeProfile } from '../runtimeProfile/createRuntimeProfile';
import { requestAPI } from '../handler/handler';
import { eventEmitter } from '../utils/signalEmitter';
import NotebookTemplateService from '../notebookTemplates/notebookTemplatesService';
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
jest.mock('../dpms/dpmsWidget', () => ({
  dpmsWidget: jest.fn(() => new (require('@lumino/widgets').Widget)())
}));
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

const SAMPLE_RUNTIME_PROFILE = {
  name: 'projects/test-project/locations/us-central1/sessionTemplates/sample-profile',
  jupyterSession: { displayName: 'sample-profile', kernel: 'PYTHON' }
};

interface IMockNotebookContent {
  cells: Array<{ source?: string[] }>;
}

describe('extension index.ts runtime profile edit flows and BigQuery notebook downloads', () => {
  let appMock: {
    commands: { addCommand: jest.Mock; execute: jest.Mock };
    restored: Promise<void>;
    shell: {
      add: jest.Mock;
      activateById: jest.Mock;
      currentWidget: { update: jest.Mock } | null;
    };
    docRegistry: { addWidgetExtension: jest.Mock };
    serviceManager: { contents: { save: jest.Mock } };
  };
  let factoryMock: {
    tracker: { currentWidget: { model: { path: string } } | null };
  };
  let launcherMock: { add: jest.Mock };
  let themeManagerMock: {
    theme: string | null;
    isLight: jest.Mock;
    themeChanged: { connect: jest.Mock };
  };
  let settingRegistryMock: { load: jest.Mock };
  let commandsMap: Map<string, any>;
  let registeredEmitterListeners: Array<{
    event: string;
    listener: Parameters<typeof eventEmitter.on>[1];
  }>;
  let registeredWindowListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
  }>;

  const getLastOpenedMainTab = () => {
    const calls = appMock.shell.add.mock.calls;
    return calls[calls.length - 1][0] as MainAreaWidget;
  };

  const mockBigQueryDownloadCallback = (
    notebookContent: IMockNotebookContent
  ) => {
    (
      NotebookTemplateService.handleClickService as jest.Mock
    ).mockImplementationOnce(async (template, cb) => {
      await cb(notebookContent, template.url);
    });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    localStorage.clear();
    commandsMap = new Map();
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
    (KernelSpecAPI.getSpecs as jest.Mock).mockResolvedValue({
      kernelspecs: {}
    });

    (requestAPI as jest.Mock).mockImplementation(
      (endpoint: string, ...args: unknown[]) => {
        if (endpoint === 'settings') {
          return Promise.resolve(DEFAULT_SETTINGS);
        }
        if (endpoint.startsWith('checkResourceManager')) {
          return Promise.resolve({ status: 'OK' });
        }
        return defaultRequestAPIImpl
          ? defaultRequestAPIImpl(endpoint, ...args)
          : Promise.resolve({});
      }
    );

    appMock = {
      commands: {
        addCommand: jest.fn((id: string, options: any) => {
          commandsMap.set(id, options);
          return { dispose: jest.fn() };
        }),
        execute: jest.fn().mockResolvedValue({ path: 'test-doc-path' })
      },
      restored: new Promise<void>(() => {}),
      shell: {
        add: jest.fn(),
        activateById: jest.fn(),
        currentWidget: { update: jest.fn() }
      },
      docRegistry: { addWidgetExtension: jest.fn() },
      serviceManager: {
        contents: { save: jest.fn().mockResolvedValue({}) }
      }
    };

    factoryMock = {
      tracker: { currentWidget: { model: { path: 'workspace/path' } } }
    };
    launcherMock = { add: jest.fn() };
    themeManagerMock = {
      theme: 'JupyterLab Light',
      isLight: jest.fn().mockReturnValue(true),
      themeChanged: { connect: jest.fn() }
    };
    settingRegistryMock = {
      load: jest.fn().mockResolvedValue({
        get: jest.fn().mockReturnValue({ composite: 'us-central1' })
      })
    };

    await extension.activate(
      appMock as unknown as JupyterFrontEnd,
      factoryMock as unknown as IFileBrowserFactory,
      {} as IDefaultFileBrowser,
      launcherMock as unknown as ILauncher,
      {} as IMainMenu,
      { currentChanged: { connect: jest.fn() } } as unknown as ILabShell,
      {} as INotebookTracker,
      themeManagerMock as unknown as IThemeManager,
      settingRegistryMock as unknown as ISettingRegistry,
      {} as IDocumentManager
    );
  });

  afterEach(() => {
    registeredEmitterListeners.splice(0).forEach(({ event, listener }) => {
      eventEmitter.off(event, listener);
    });
    registeredWindowListeners.splice(0).forEach(({ type, listener }) => {
      window.removeEventListener(type, listener);
    });
    jest.restoreAllMocks();
  });

  describe('Runtime profile edit and deduplication flows', () => {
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
  });

  describe('BigQuery quickstart notebook download callback', () => {
    it('should download BigQuery notebook to local workspace path with injected PROJECT_ID and REGION', async () => {
      const command = commandsMap.get('create-bigquery-notebook-component');
      const notebookContent: IMockNotebookContent = {
        cells: [{}, {}, { source: ['# Config\n', '', ''] }]
      };
      mockBigQueryDownloadCallback(notebookContent);

      await command.execute();

      const expectedPath = `workspace/path${path.sep}bigframes_quickstart.ipynb`;
      expect(notebookContent.cells[2].source?.[1]).toBe(
        "PROJECT_ID = 'test-project' \n"
      );
      expect(notebookContent.cells[2].source?.[2]).toBe(
        "REGION = 'us-central1'\n"
      );
      expect(appMock.serviceManager.contents.save).toHaveBeenCalledWith(
        expectedPath,
        {
          type: 'file',
          format: 'text',
          content: JSON.stringify(notebookContent)
        }
      );
      expect(appMock.shell.currentWidget?.update).toHaveBeenCalled();
      expect(appMock.commands.execute).toHaveBeenCalledWith('docmanager:open', {
        path: expectedPath
      });
    });

    it('should download BigQuery notebook to root directory when file browser path starts with gs:', async () => {
      const command = commandsMap.get('create-bigquery-notebook-component');
      factoryMock.tracker.currentWidget = {
        model: { path: 'gs://my-bucket/notebooks' }
      };
      const notebookContent: IMockNotebookContent = {
        cells: [{}, {}, { source: ['# Config\n', '', ''] }]
      };
      mockBigQueryDownloadCallback(notebookContent);

      await command.execute();

      const expectedPath = `${path.sep}bigframes_quickstart.ipynb`;
      expect(appMock.serviceManager.contents.save).toHaveBeenCalledWith(
        expectedPath,
        expect.objectContaining({ type: 'file', format: 'text' })
      );
      expect(appMock.commands.execute).toHaveBeenCalledWith('docmanager:open', {
        path: expectedPath
      });
    });

    it('should skip PROJECT_ID and REGION injection when authApi returns null during notebook download', async () => {
      const command = commandsMap.get('create-bigquery-notebook-component');
      appMock.shell.currentWidget = null;
      (authApi as jest.Mock).mockResolvedValueOnce(null);

      const notebookContent: IMockNotebookContent = {
        cells: [
          {},
          {},
          { source: ['', 'unchanged-project', 'unchanged-region'] }
        ]
      };
      mockBigQueryDownloadCallback(notebookContent);

      await command.execute();

      expect(notebookContent.cells[2].source?.[1]).toBe('unchanged-project');
      expect(notebookContent.cells[2].source?.[2]).toBe('unchanged-region');
      expect(appMock.serviceManager.contents.save).toHaveBeenCalledWith(
        `workspace/path${path.sep}bigframes_quickstart.ipynb`,
        expect.objectContaining({ type: 'file', format: 'text' })
      );
    });

    it('should log error and abort download when no active file browser widget exists', async () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const command = commandsMap.get('create-bigquery-notebook-component');
      factoryMock.tracker.currentWidget = null;
      mockBigQueryDownloadCallback({
        cells: [{}, {}, { source: ['', '', ''] }]
      });

      await command.execute();

      expect(errorSpy).toHaveBeenCalledWith(
        'No active file browser widget found.'
      );
      expect(appMock.serviceManager.contents.save).not.toHaveBeenCalled();
    });
  });
});
