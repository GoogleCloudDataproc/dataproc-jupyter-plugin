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

import { JupyterLab } from '@jupyterlab/application';
import {
  ISessionContext,
  IThemeManager,
  ToolbarButton
} from '@jupyterlab/apputils';
import { DocumentRegistry } from '@jupyterlab/docregistry';
import { ILauncher } from '@jupyterlab/launcher';
import { INotebookModel, NotebookPanel } from '@jupyterlab/notebook';
import { Kernel, KernelAPI } from '@jupyterlab/services';
import { Signal } from '@lumino/signaling';
import { Widget } from '@lumino/widgets';
import { NotebookButtonExtension } from './NotebookButtonExtension';
import { SessionTemplate } from '../sessions/sessionTemplate';
import { HTTP_METHOD, SPARK_HISTORY_SERVER } from '../utils/const';
import { authenticatedFetch } from '../utils/utils';

// Mock Jupyter web/react components loaded at import time by @jupyterlab/ui-components's ToolbarButton.
jest.mock('@jupyter/web-components', () => ({
  provideJupyterDesignSystem: jest.fn().mockReturnValue({
    register: jest.fn()
  }),
  jpButton: jest.fn(),
  jpToolbar: jest.fn(),
  addJupyterLabThemeChangeListener: jest.fn()
}));

jest.mock('@jupyter/react-components', () => ({
  Button: () => null
}));

// Mock ../handler/handler to prevent ../utils/const's module-level gcpServiceUrls IIFE from making API calls.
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
  authenticatedFetch: jest.fn()
}));

jest.mock('../sessions/sessionTemplate', () => {
  const { Widget: LuminoWidget } = require('@lumino/widgets');
  return {
    SessionTemplate: jest.fn().mockImplementation(() => new LuminoWidget())
  };
});

interface IMockSessionContext {
  kernelDisplayName: string;
  kernelDisplayStatus: string;
  session: { kernel: { id: string } | null } | null;
  sessionChanged: Signal<ISessionContext, unknown>;
  statusChanged: Signal<ISessionContext, unknown>;
  connectionStatusChanged: Signal<ISessionContext, unknown>;
  kernelChanged: Signal<ISessionContext, unknown>;
}

const VALID_DATAPROC_SESSION_RESOURCE =
  '//dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/sess-valid';

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

const createMockSessionContext = (
  overrides: Partial<
    Pick<
      IMockSessionContext,
      'kernelDisplayName' | 'kernelDisplayStatus' | 'session'
    >
  > = {}
): IMockSessionContext => {
  const sessionContext = {
    kernelDisplayName: 'PySpark (Dataproc Serverless)',
    kernelDisplayStatus: 'idle',
    session: { kernel: { id: 'kernel-123' } },
    ...overrides
  } as IMockSessionContext;

  sessionContext.sessionChanged = new Signal<ISessionContext, unknown>(
    sessionContext as unknown as ISessionContext
  );
  sessionContext.statusChanged = new Signal<ISessionContext, unknown>(
    sessionContext as unknown as ISessionContext
  );
  sessionContext.connectionStatusChanged = new Signal<ISessionContext, unknown>(
    sessionContext as unknown as ISessionContext
  );
  sessionContext.kernelChanged = new Signal<ISessionContext, unknown>(
    sessionContext as unknown as ISessionContext
  );

  return sessionContext;
};

const createRunningKernel = (
  id: string,
  metadata?: Record<string, unknown>
): Kernel.IModel =>
  ({
    id,
    name: 'pyspark',
    last_activity: '2026-01-01T00:00:00Z',
    execution_state: 'idle',
    connections: 1,
    ...(metadata !== undefined ? { metadata } : {})
  } as unknown as Kernel.IModel);

describe('NotebookButtonExtension session matching and lifecycle transitions', () => {
  const mockAuthenticatedFetch = authenticatedFetch as jest.Mock;
  const mockSessionTemplate = SessionTemplate as unknown as jest.Mock;
  let listRunningSpy: jest.SpyInstance;
  let windowOpenSpy: jest.SpyInstance;

  let mockApp: JupyterLab;
  let mockLauncher: ILauncher;
  let mockThemeManager: IThemeManager;
  let extension: NotebookButtonExtension;

  const setupExtensionPoint = (
    sessionOverrides: Partial<
      Pick<
        IMockSessionContext,
        'kernelDisplayName' | 'kernelDisplayStatus' | 'session'
      >
    > = {}
  ) => {
    const toolbarItems = new Map<string, Widget>();
    const insertBefore = jest.fn(
      (_refName: string, name: string, widget: Widget) => {
        toolbarItems.set(name, widget);
        return true;
      }
    );
    const insertItem = jest.fn(
      (_index: number, name: string, widget: Widget) => {
        toolbarItems.set(name, widget);
        return true;
      }
    );

    const panel = {
      toolbar: {
        insertBefore,
        insertItem
      }
    } as unknown as NotebookPanel;

    const sessionContext = createMockSessionContext(sessionOverrides);
    const context = {
      sessionContext
    } as unknown as DocumentRegistry.IContext<INotebookModel>;

    extension.createNew(panel, context);

    return {
      sessionContext,
      sparkLogsButton: toolbarItems.get('session-logs') as ToolbarButton,
      sessionDetailsButton: toolbarItems.get(
        'session-details'
      ) as ToolbarButton,
      sessionDetailsButtonDisable: toolbarItems.get(
        'session-details-disable'
      ) as ToolbarButton
    };
  };

  const activateDataprocSession = async ({
    kernelId = 'kernel-dataproc',
    sessionId = 'sess-1',
    shsUri = 'https://shs.example.com/1'
  }: {
    kernelId?: string;
    sessionId?: string;
    shsUri?: string | null;
  } = {}) => {
    const setup = setupExtensionPoint({
      session: { kernel: { id: kernelId } }
    });

    listRunningSpy.mockResolvedValueOnce([
      createRunningKernel(kernelId, {
        endpointParentResource: `//dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/${sessionId}`
      })
    ]);
    mockAuthenticatedFetch.mockResolvedValueOnce({
      json: jest.fn().mockResolvedValue({
        runtimeInfo: {
          endpoints: shsUri ? { [SPARK_HISTORY_SERVER]: shsUri } : {}
        }
      })
    });

    setup.sessionContext.sessionChanged.emit(null);
    setup.sessionContext.kernelChanged.emit(null);
    await flushPromises();

    return setup;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthenticatedFetch.mockReset();
    listRunningSpy = jest.spyOn(KernelAPI, 'listRunning').mockResolvedValue([]);
    windowOpenSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

    mockApp = {
      shell: {
        add: jest.fn()
      }
    } as unknown as JupyterLab;
    mockLauncher = { add: jest.fn() } as unknown as ILauncher;
    mockThemeManager = {
      theme: 'JupyterLab Light',
      isLight: jest.fn().mockReturnValue(true),
      themeChanged: {
        connect: jest.fn(),
        disconnect: jest.fn()
      }
    } as unknown as IThemeManager;

    extension = new NotebookButtonExtension(
      mockApp,
      mockLauncher,
      mockThemeManager
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('kernel matching, null guards, and missing SHS handling', () => {
    test.each([
      ['null response body', null],
      ['missing runtimeInfo', {}],
      ['missing endpoints', { runtimeInfo: {} }],
      [
        'missing Spark History Server endpoint',
        { runtimeInfo: { endpoints: {} } }
      ],
      [
        'empty Spark History Server URI',
        { runtimeInfo: { endpoints: { [SPARK_HISTORY_SERVER]: '' } } }
      ]
    ])(
      'shows Session Details button and hides Spark Logs button when %s',
      async (_label, responsePayload) => {
        const {
          sessionContext,
          sparkLogsButton,
          sessionDetailsButton,
          sessionDetailsButtonDisable
        } = setupExtensionPoint({
          session: { kernel: { id: 'kernel-no-shs' } }
        });

        listRunningSpy.mockResolvedValueOnce([
          createRunningKernel('kernel-no-shs', {
            endpointParentResource:
              '//dataproc.googleapis.com/projects/test-proj/locations/us-east1/sessions/sess-no-shs'
          })
        ]);
        mockAuthenticatedFetch.mockResolvedValueOnce({
          json: jest.fn().mockResolvedValue(responsePayload)
        });

        sessionContext.sessionChanged.emit(null);
        sessionContext.kernelChanged.emit(null);
        await flushPromises();

        expect(sessionDetailsButtonDisable.isHidden).toBe(true);
        expect(sessionDetailsButton.isHidden).toBe(false);
        expect(sparkLogsButton.isHidden).toBe(true);
      }
    );

    test.each([
      [
        'kernel has no metadata',
        { kernel: { id: 'kernel-local' } },
        [createRunningKernel('kernel-local')]
      ],
      [
        'kernel metadata has no endpointParentResource',
        { kernel: { id: 'kernel-local' } },
        [createRunningKernel('kernel-local', {})]
      ],
      [
        'session is null',
        null,
        [
          createRunningKernel('kernel-dataproc', {
            endpointParentResource: VALID_DATAPROC_SESSION_RESOURCE
          })
        ]
      ],
      [
        'session kernel is null',
        { kernel: null },
        [
          createRunningKernel('kernel-dataproc', {
            endpointParentResource: VALID_DATAPROC_SESSION_RESOURCE
          })
        ]
      ],
      [
        'no running kernel matches current kernel id',
        { kernel: { id: 'kernel-unmatched' } },
        [
          createRunningKernel('kernel-dataproc', {
            endpointParentResource: VALID_DATAPROC_SESSION_RESOURCE
          })
        ]
      ],
      ['running kernels list is empty', { kernel: { id: 'missing' } }, []]
    ])(
      'hides all buttons and skips fetch when %s',
      async (_label, sessionObj, runningKernels) => {
        const {
          sessionContext,
          sparkLogsButton,
          sessionDetailsButton,
          sessionDetailsButtonDisable
        } = setupExtensionPoint({
          session: sessionObj
        });

        listRunningSpy.mockResolvedValueOnce(runningKernels);

        sessionContext.sessionChanged.emit(null);
        sessionContext.kernelChanged.emit(null);
        await flushPromises();

        expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
        expect(sparkLogsButton.isHidden).toBe(true);
        expect(sessionDetailsButton.isHidden).toBe(true);
        expect(sessionDetailsButtonDisable.isHidden).toBe(true);
      }
    );

    test.each([
      '//dataproc.googleapis.com/projects/my-proj/regions/us-central1/clusters/my-cluster',
      'https://dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/my-sess',
      '//dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/'
    ])(
      'hides all buttons and skips fetch when endpointParentResource "%s" does not match Dataproc session pattern',
      async parentResource => {
        const {
          sessionContext,
          sparkLogsButton,
          sessionDetailsButton,
          sessionDetailsButtonDisable
        } = setupExtensionPoint({
          session: { kernel: { id: 'kernel-cluster' } }
        });

        listRunningSpy.mockResolvedValueOnce([
          createRunningKernel('kernel-cluster', {
            endpointParentResource: parentResource
          })
        ]);

        sessionContext.sessionChanged.emit(null);
        sessionContext.kernelChanged.emit(null);
        await flushPromises();

        expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
        expect(sparkLogsButton.isHidden).toBe(true);
        expect(sessionDetailsButton.isHidden).toBe(true);
        expect(sessionDetailsButtonDisable.isHidden).toBe(true);
      }
    );
  });

  describe('session lifecycle and button visibility transitions', () => {
    it('hides Session Details and Spark Logs buttons after switching from an active Dataproc session to a non-Dataproc kernel', async () => {
      const {
        sessionContext,
        sparkLogsButton,
        sessionDetailsButton,
        sessionDetailsButtonDisable
      } = await activateDataprocSession();

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);

      sessionContext.session = { kernel: { id: 'kernel-local' } };
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-local')
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(sessionDetailsButton.isHidden).toBe(true);
      expect(sparkLogsButton.isHidden).toBe(true);
      expect(sessionDetailsButtonDisable.isHidden).toBe(true);
    });

    it('clears stored sessionId when switching from a Dataproc session to a non-Dataproc kernel', async () => {
      const { sessionContext, sessionDetailsButton } =
        await activateDataprocSession();

      sessionContext.session = { kernel: { id: 'kernel-local' } };
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-local')
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      sessionDetailsButton.onClick();

      expect(mockSessionTemplate).not.toHaveBeenCalled();
      expect(mockApp.shell.add).not.toHaveBeenCalled();
    });

    it('clears stored shsUri when switching from a Dataproc session to a non-Dataproc kernel', async () => {
      const { sessionContext, sparkLogsButton } =
        await activateDataprocSession();

      sessionContext.session = { kernel: { id: 'kernel-local' } };
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-local')
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      sparkLogsButton.onClick();

      expect(windowOpenSpy).not.toHaveBeenCalled();
    });

    it('hides Session Details and Spark Logs buttons after switching from an active Dataproc session to a non-session parentResource', async () => {
      const {
        sessionContext,
        sparkLogsButton,
        sessionDetailsButton,
        sessionDetailsButtonDisable
      } = await activateDataprocSession({ sessionId: 'sess-2' });

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);

      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-dataproc', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-proj/regions/us-central1/clusters/cluster-1'
        })
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(sessionDetailsButton.isHidden).toBe(true);
      expect(sparkLogsButton.isHidden).toBe(true);
      expect(sessionDetailsButtonDisable.isHidden).toBe(true);
    });

    it('clears stored sessionId when switching to a non-session parentResource', async () => {
      const { sessionContext, sessionDetailsButton } =
        await activateDataprocSession({ sessionId: 'sess-2' });

      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-dataproc', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-proj/regions/us-central1/clusters/cluster-1'
        })
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      sessionDetailsButton.onClick();

      expect(mockSessionTemplate).not.toHaveBeenCalled();
      expect(mockApp.shell.add).not.toHaveBeenCalled();
    });

    it('clears stored shsUri when switching to a non-session parentResource', async () => {
      const { sessionContext, sparkLogsButton } = await activateDataprocSession(
        { sessionId: 'sess-2' }
      );

      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-dataproc', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-proj/regions/us-central1/clusters/cluster-1'
        })
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      sparkLogsButton.onClick();

      expect(windowOpenSpy).not.toHaveBeenCalled();
    });

    it('hides Session Details and Spark Logs buttons and clears state when an active session becomes null', async () => {
      const {
        sessionContext,
        sparkLogsButton,
        sessionDetailsButton,
        sessionDetailsButtonDisable
      } = await activateDataprocSession();

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);
      mockAuthenticatedFetch.mockClear();

      sessionContext.session = null;
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-dataproc', {
          endpointParentResource: VALID_DATAPROC_SESSION_RESOURCE
        })
      ]);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
      expect(sessionDetailsButton.isHidden).toBe(true);
      expect(sparkLogsButton.isHidden).toBe(true);
      expect(sessionDetailsButtonDisable.isHidden).toBe(true);

      sessionDetailsButton.onClick();
      sparkLogsButton.onClick();
      expect(mockSessionTemplate).not.toHaveBeenCalled();
      expect(windowOpenSpy).not.toHaveBeenCalled();
    });

    it('updates sessionId, hides Spark Logs button, and clears stale shsUri when transitioning from Session A with SHS URI to Session B without SHS URI', async () => {
      const {
        sessionContext,
        sparkLogsButton,
        sessionDetailsButton,
        sessionDetailsButtonDisable
      } = await activateDataprocSession({
        kernelId: 'kernel-session-a',
        sessionId: 'session-a',
        shsUri: 'https://shs.example.com/session-a'
      });

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);

      sessionContext.session = { kernel: { id: 'kernel-session-b' } };
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-session-b', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/session-b'
        })
      ]);
      mockAuthenticatedFetch.mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({
          runtimeInfo: { endpoints: {} }
        })
      });

      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith({
        uri: 'sessions/session-b',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'locations'
      });
      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sessionDetailsButtonDisable.isHidden).toBe(true);
      expect(sparkLogsButton.isHidden).toBe(true);

      sessionDetailsButton.onClick();
      expect(mockSessionTemplate).toHaveBeenCalledTimes(1);
      expect(mockSessionTemplate).toHaveBeenCalledWith(
        mockApp,
        mockLauncher,
        mockThemeManager,
        'session-b'
      );

      sparkLogsButton.onClick();
      expect(windowOpenSpy).not.toHaveBeenCalled();
    });

    it('updates sessionId and shows Spark Logs button when transitioning from Session A without SHS URI to Session B with SHS URI', async () => {
      const { sessionContext, sparkLogsButton, sessionDetailsButton } =
        await activateDataprocSession({
          kernelId: 'kernel-session-a',
          sessionId: 'session-a',
          shsUri: null
        });

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(true);

      const sessionBShsUrl = 'https://shs.example.com/session-b';
      sessionContext.session = { kernel: { id: 'kernel-session-b' } };
      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('kernel-session-b', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-proj/locations/us-central1/sessions/session-b'
        })
      ]);
      mockAuthenticatedFetch.mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({
          runtimeInfo: {
            endpoints: {
              [SPARK_HISTORY_SERVER]: sessionBShsUrl
            }
          }
        })
      });

      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);

      sessionDetailsButton.onClick();
      expect(mockSessionTemplate).toHaveBeenCalledWith(
        mockApp,
        mockLauncher,
        mockThemeManager,
        'session-b'
      );

      sparkLogsButton.onClick();
      expect(windowOpenSpy).toHaveBeenCalledTimes(1);
      expect(windowOpenSpy).toHaveBeenCalledWith(sessionBShsUrl, '_blank');
    });

    it('immediately hides sessionDetailsButton while KernelAPI.listRunning is pending on kernel change', async () => {
      const { sessionContext, sessionDetailsButton } =
        await activateDataprocSession();
      expect(sessionDetailsButton.isHidden).toBe(false);

      let resolveKernels: (kernels: Kernel.IModel[]) => void = () => undefined;
      listRunningSpy.mockReturnValueOnce(
        new Promise<Kernel.IModel[]>(resolve => {
          resolveKernels = resolve;
        })
      );

      sessionContext.kernelChanged.emit(null);
      expect(sessionDetailsButton.isHidden).toBe(true);

      resolveKernels([]);
      await flushPromises();
    });
  });
});
