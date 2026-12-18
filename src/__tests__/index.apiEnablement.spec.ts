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
import { BigQueryWidget } from '../bigQuery/bigQueryWidget';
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

describe('extension index.ts config signals and API enablement checks', () => {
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
        if (endpoint.startsWith('jupyterlabVersion')) {
          return Promise.resolve('0.1.0');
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

  it('should re-check APIs and Resource Manager on dataprocConfigChange signal', async () => {
    await activateExtension();
    (requestAPI as jest.Mock).mockClear();

    eventEmitter.emit('dataprocConfigChange', 'config updated');
    await flushPromises();

    expect(RuntimeService.checkDataprocApiEnabledService).toHaveBeenCalled();
    expect(BigQueryService.checkBigQueryDatasetsAPIService).toHaveBeenCalled();
    expect(requestAPI).toHaveBeenCalledWith('checkResourceManager', {
      method: 'POST'
    });
  });

  it('should reload BigQuery and DPMS side panels on dataprocConfigChange signal', async () => {
    await activateExtension();
    (BigQueryWidget as unknown as jest.Mock).mockClear();
    (dpmsWidget as unknown as jest.Mock).mockClear();

    eventEmitter.emit('dataprocConfigChange', 'config updated');
    await flushPromises();

    expect(BigQueryWidget).toHaveBeenCalled();
    expect(dpmsWidget).toHaveBeenCalled();
  });

  it('should notify error and open Dataproc API library link when Cloud Dataproc API is disabled', async () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    await activateExtension();

    (
      RuntimeService.checkDataprocApiEnabledService as jest.Mock
    ).mockResolvedValueOnce({ is_enabled: false });

    resolveRestored();
    await flushPromises();

    expect(Notification.error).toHaveBeenCalledWith(
      'The Cloud Dataproc API is not enabled.',
      expect.objectContaining({ autoClose: 5000 })
    );

    const options = (Notification.error as jest.Mock).mock.calls[0][1];
    options.actions[0].callback();

    expect(openSpy).toHaveBeenCalledWith(
      'https://console.cloud.google.com/apis/library/dataproc.googleapis.com?project=test-project',
      '_blank'
    );
  });

  it('should notify error and open BigQuery API library link when BigQuery API is disabled', async () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    await activateExtension();

    (
      BigQueryService.checkBigQueryDatasetsAPIService as jest.Mock
    ).mockResolvedValueOnce({ is_enabled: false });

    resolveRestored();
    await flushPromises();

    expect(Notification.error).toHaveBeenCalledWith(
      'The BigQuery API is not enabled.',
      expect.objectContaining({ autoClose: 5000 })
    );

    const options = (Notification.error as jest.Mock).mock.calls[0][1];
    options.actions[0].callback();

    expect(openSpy).toHaveBeenCalledWith(
      'https://console.cloud.google.com/apis/library/bigquery.googleapis.com?project=test-project',
      '_blank'
    );
  });

  it('should skip BigQuery API check when enable_bigquery_integration is false', async () => {
    configureRequestAPI({
      enable_bigquery_integration: false,
      enable_metastore_integration: false
    });

    await activateExtension();

    eventEmitter.emit('dataprocConfigChange', 'config updated');
    await flushPromises();

    expect(RuntimeService.checkDataprocApiEnabledService).toHaveBeenCalled();
    expect(
      BigQueryService.checkBigQueryDatasetsAPIService
    ).not.toHaveBeenCalled();
  });

  it('should skip Dataproc and BigQuery API checks when authApi returns login_error', async () => {
    await activateExtension();

    (authApi as jest.Mock).mockResolvedValueOnce({
      login_error: true,
      config_error: false
    });

    eventEmitter.emit('dataprocConfigChange', 'config updated');
    await flushPromises();

    expect(
      RuntimeService.checkDataprocApiEnabledService
    ).not.toHaveBeenCalled();
    expect(
      BigQueryService.checkBigQueryDatasetsAPIService
    ).not.toHaveBeenCalled();
  });

  it('should skip Dataproc and BigQuery API checks when authApi returns config_error', async () => {
    await activateExtension();

    (authApi as jest.Mock).mockResolvedValueOnce({
      login_error: false,
      config_error: true
    });

    eventEmitter.emit('dataprocConfigChange', 'config updated');
    await flushPromises();

    expect(
      RuntimeService.checkDataprocApiEnabledService
    ).not.toHaveBeenCalled();
    expect(
      BigQueryService.checkBigQueryDatasetsAPIService
    ).not.toHaveBeenCalled();
  });

  it('should still run API checks when authApi resolves to undefined', async () => {
    await activateExtension();

    (authApi as jest.Mock).mockResolvedValueOnce(undefined);
    (
      RuntimeService.checkDataprocApiEnabledService as jest.Mock
    ).mockResolvedValueOnce({ is_enabled: false });

    resolveRestored();
    await flushPromises();

    expect(BigQueryService.checkBigQueryDatasetsAPIService).toHaveBeenCalled();
    expect(Notification.error).toHaveBeenCalledWith(
      'The Cloud Dataproc API is not enabled.',
      expect.objectContaining({ autoClose: 5000 })
    );
  });
});
