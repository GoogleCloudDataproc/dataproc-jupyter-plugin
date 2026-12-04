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
import { IThemeManager, Notification } from '@jupyterlab/apputils';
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

const flushPromises = () =>
  new Promise<void>(resolve => setTimeout(resolve, 0));

const DEFAULT_CREDENTIALS = {
  project_id: 'test-project',
  login_error: false,
  config_error: false
};

interface IMockRequestApiOverrides {
  settings?: Record<string, unknown>;
  checkResourceManager?:
    | { status: string; error?: string }
    | (() => Promise<unknown>);
  jupyterlabVersion?: string | (() => Promise<unknown>);
  updatePlugin?: Record<string, unknown> | (() => Promise<unknown>);
}

describe('extension index.ts Resource Manager and JupyterLab version checks', () => {
  let appMock: JupyterFrontEnd;
  let factoryMock: IFileBrowserFactory;
  let launcherMock: ILauncher;
  let labShellMock: ILabShell;
  let themeManagerMock: IThemeManager;
  let settingRegistryMock: ISettingRegistry;
  let resolveRestored: () => void;
  let registeredEmitterListeners: Array<{
    event: string;
    listener: Parameters<typeof eventEmitter.on>[1];
  }>;
  let registeredWindowListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
  }>;

  const configureRequestAPI = (overrides: IMockRequestApiOverrides = {}) => {
    const settingsResponse = overrides.settings ?? {};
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

  const activateExtension = () =>
    extension.activate(
      appMock,
      factoryMock,
      {} as IDefaultFileBrowser,
      launcherMock,
      {} as IMainMenu,
      labShellMock,
      {} as INotebookTracker,
      themeManagerMock,
      settingRegistryMock,
      {} as IDocumentManager
    );

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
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

    configureRequestAPI();

    appMock = {
      commands: {
        addCommand: jest.fn(() => ({ dispose: jest.fn() })),
        execute: jest.fn().mockResolvedValue({ path: 'test-doc-path' })
      },
      restored: new Promise<void>(resolve => {
        resolveRestored = resolve;
      }),
      shell: {
        add: jest.fn(),
        currentWidget: { update: jest.fn() }
      },
      docRegistry: { addWidgetExtension: jest.fn() },
      serviceManager: {
        contents: { save: jest.fn().mockResolvedValue({}) }
      }
    } as unknown as JupyterFrontEnd;

    factoryMock = {
      tracker: { currentWidget: { model: { path: 'workspace/path' } } }
    } as unknown as IFileBrowserFactory;
    launcherMock = { add: jest.fn() } as unknown as ILauncher;
    labShellMock = {
      currentChanged: { connect: jest.fn() }
    } as unknown as ILabShell;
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
    jest.restoreAllMocks();
  });

  describe('Resource Manager API checks', () => {
    it('should notify error when Cloud Resource Manager API is not enabled', async () => {
      configureRequestAPI({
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

    it('should open Cloud Resource Manager API library link when Enable action is clicked', async () => {
      const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
      configureRequestAPI({
        checkResourceManager: {
          status: 'ERROR',
          error:
            'API [cloudresourcemanager.googleapis.com] not enabled on project'
        }
      });

      await activateExtension();

      const actions = (Notification.error as jest.Mock).mock.calls[0][1]
        .actions;
      actions[0].callback();

      expect(openSpy).toHaveBeenCalledWith(
        'https://console.cloud.google.com/apis/library/cloudresourcemanager.googleapis.com?project=test-project',
        '_blank'
      );
    });

    it('should notify generic error message for other Resource Manager API errors', async () => {
      configureRequestAPI({
        checkResourceManager: {
          status: 'ERROR',
          error: 'Permission denied on resource'
        }
      });

      await activateExtension();

      expect(Notification.error).toHaveBeenCalledWith(
        'Error calling into the Resource Manager API: Permission denied on resource',
        { autoClose: false }
      );
    });

    it('should notify generic error when Resource Manager returns status ERROR without error details and credentials are undefined', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce(undefined);
      configureRequestAPI({
        checkResourceManager: { status: 'ERROR' }
      });

      await activateExtension();

      expect(Notification.error).toHaveBeenCalledWith(
        'Error calling into the Resource Manager API: undefined',
        { autoClose: false }
      );
    });

    it('should skip Resource Manager error notification when authApi returns login_error', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce({
        login_error: true,
        config_error: false
      });
      configureRequestAPI({
        checkResourceManager: {
          status: 'ERROR',
          error:
            'API [cloudresourcemanager.googleapis.com] not enabled on project'
        }
      });

      await activateExtension();

      expect(Notification.error).not.toHaveBeenCalled();
    });

    it('should skip Resource Manager error notification when authApi returns config_error', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce({
        login_error: false,
        config_error: true
      });
      configureRequestAPI({
        checkResourceManager: {
          status: 'ERROR',
          error:
            'API [cloudresourcemanager.googleapis.com] not enabled on project'
        }
      });

      await activateExtension();

      expect(Notification.error).not.toHaveBeenCalled();
    });

    it('should log error and not throw when checkResourceManager request rejects', async () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const networkError = new Error('network failure');
      configureRequestAPI({
        checkResourceManager: () => Promise.reject(networkError)
      });

      await activateExtension();

      expect(errorSpy).toHaveBeenCalledWith(
        'Resource manager Api not enabled:',
        networkError
      );
    });
  });

  describe('JupyterLab plugin version checks', () => {
    it('should not prompt for update when installed JupyterLab plugin version is up to date', async () => {
      configureRequestAPI({ jupyterlabVersion: '0.1.0' });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      expect(Notification.info).not.toHaveBeenCalled();
    });

    it('should prompt for update when a newer JupyterLab plugin version is available', async () => {
      configureRequestAPI({ jupyterlabVersion: '99.0.0' });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      expect(Notification.info).toHaveBeenCalledWith(
        'There is a new version of Dataproc extension available. Would you like to update the extension?',
        expect.objectContaining({ autoClose: false })
      );
    });

    it('should show warning notification when user clicks Ignore on update prompt', async () => {
      configureRequestAPI({ jupyterlabVersion: '99.0.0' });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      const actions = (Notification.info as jest.Mock).mock.calls[0][1].actions;
      actions[1].callback();

      expect(Notification.warning).toHaveBeenCalledWith(
        'Update Cancelled bu user'
      );
    });

    it('should call updatePlugin and reload page when user clicks Update', async () => {
      const reloadMock = jest.fn();
      jest.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        reload: reloadMock
      } as Location);
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      configureRequestAPI({ jupyterlabVersion: '99.0.0' });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      const actions = (Notification.info as jest.Mock).mock.calls[0][1].actions;
      await actions[0].callback();

      expect(logSpy).toHaveBeenCalledWith(
        'Update JupyterLab to the latest version'
      );
      expect(requestAPI).toHaveBeenCalledWith(
        'updatePlugin?packageName=dataproc_jupyter_plugin',
        { method: 'POST' }
      );
      expect(reloadMock).toHaveBeenCalledTimes(1);
    });

    it('should notify error when updatePlugin fails during Update action', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      const updateError = new Error('pip install failed');
      configureRequestAPI({
        jupyterlabVersion: '99.0.0',
        updatePlugin: () => Promise.reject(updateError)
      });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      const actions = (Notification.info as jest.Mock).mock.calls[0][1].actions;
      await actions[0].callback();

      expect(logSpy).toHaveBeenCalledWith(
        'Update JupyterLab to the latest version'
      );
      expect(Notification.error).toHaveBeenCalledWith(
        `Update failed.${updateError}`
      );
    });

    it('should notify error and log failure when fetching JupyterLab version fails', async () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const versionError = new Error('version endpoint error');
      configureRequestAPI({
        jupyterlabVersion: () => Promise.reject(versionError)
      });

      await activateExtension();
      resolveRestored();
      await flushPromises();

      expect(Notification.error).toHaveBeenCalledWith(
        `Failed to fetch JupyterLab version:${versionError}`
      );
      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to check API status:',
        versionError
      );
    });
  });
});
