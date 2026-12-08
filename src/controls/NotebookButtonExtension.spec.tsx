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
  MainAreaWidget,
  ToolbarButton
} from '@jupyterlab/apputils';
import { DocumentRegistry } from '@jupyterlab/docregistry';
import { ILauncher } from '@jupyterlab/launcher';
import { INotebookModel, NotebookPanel } from '@jupyterlab/notebook';
import { Kernel, KernelAPI } from '@jupyterlab/services';
import { LabIcon } from '@jupyterlab/ui-components';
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

describe('NotebookButtonExtension', () => {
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

    const disposable = extension.createNew(panel, context);

    return {
      disposable,
      sessionContext,
      insertBefore,
      insertItem,
      kernelStatusWidget: toolbarItems.get('kernel-status') as Widget,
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
    shsUri?: string;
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
          endpoints: {
            [SPARK_HISTORY_SERVER]: shsUri
          }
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

  describe('createNew and toolbar initialization', () => {
    it('returns an active IDisposable instance', () => {
      const { disposable } = setupExtensionPoint();

      expect(disposable.isDisposed).toBe(false);
    });

    it('inserts the kernel status widget before executionProgress with flex layout', () => {
      const { insertBefore, kernelStatusWidget } = setupExtensionPoint();

      expect(insertBefore).toHaveBeenCalledWith(
        'executionProgress',
        'kernel-status',
        kernelStatusWidget
      );
      expect(kernelStatusWidget).toBeInstanceOf(Widget);
      expect(kernelStatusWidget.node.className).toBe('kernel-status-toolbar');
      expect(kernelStatusWidget.node.style.display).toBe('flex');
      expect(kernelStatusWidget.node.style.alignItems).toBe('center');
    });

    it('initializes kernel status divider and value for Dataproc kernels', () => {
      const { kernelStatusWidget } = setupExtensionPoint({
        kernelDisplayName: 'PySpark (Dataproc Serverless)',
        kernelDisplayStatus: 'idle'
      });

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;

      expect(labelEl).not.toBeNull();
      expect(labelEl.textContent).toBe('|');
      expect(labelEl.style.marginRight).toBe('5px');
      expect(valueEl).not.toBeNull();
      expect(valueEl.textContent).toBe('Idle (Ready)');
      expect(valueEl.style.color).toBe('rgb(24, 128, 56)');
      expect(valueEl.style.marginRight).toBe('5px');
    });

    it('inserts the Spark Logs toolbar button at index 1000', () => {
      const { insertItem, sparkLogsButton } = setupExtensionPoint();

      expect(insertItem).toHaveBeenNthCalledWith(
        1,
        1000,
        'session-logs',
        sparkLogsButton
      );
      expect(sparkLogsButton).toBeInstanceOf(ToolbarButton);
      expect(sparkLogsButton.isHidden).toBe(false);
      expect(sparkLogsButton.render().props).toEqual(
        expect.objectContaining({
          tooltip: 'Spark Logs',
          className: 'dark-theme-logs',
          icon: expect.objectContaining({ name: 'launcher:logs-icon' })
        })
      );
    });

    it('inserts the Session Details toolbar button at index 1000 and hides it initially', () => {
      const { insertItem, sessionDetailsButton } = setupExtensionPoint();

      expect(insertItem).toHaveBeenNthCalledWith(
        2,
        1000,
        'session-details',
        sessionDetailsButton
      );
      expect(sessionDetailsButton).toBeInstanceOf(ToolbarButton);
      expect(sessionDetailsButton.isHidden).toBe(true);
      expect(sessionDetailsButton.render().props).toEqual(
        expect.objectContaining({
          tooltip: 'Session Details',
          className: 'dark-theme-logs',
          icon: expect.objectContaining({ name: 'launcher:session-logs-icon' })
        })
      );
    });

    it('inserts the disabled Session Details placeholder button at index 1000', () => {
      const { insertItem, sessionDetailsButtonDisable } = setupExtensionPoint();

      expect(insertItem).toHaveBeenNthCalledWith(
        3,
        1000,
        'session-details-disable',
        sessionDetailsButtonDisable
      );
      expect(sessionDetailsButtonDisable).toBeInstanceOf(ToolbarButton);
      expect(sessionDetailsButtonDisable.isHidden).toBe(false);
      expect(sessionDetailsButtonDisable.onClick).toBeUndefined();
      expect(sessionDetailsButtonDisable.render().props).toEqual(
        expect.objectContaining({
          tooltip: 'Please wait till session is ready',
          className: 'dark-theme-logs-disable',
          icon: expect.objectContaining({ name: 'launcher:session-logs-icon' })
        })
      );
    });

    it('hides divider and status value text for Local kernels on initialization', () => {
      const { kernelStatusWidget } = setupExtensionPoint({
        kernelDisplayName: 'Python 3 (Local)',
        kernelDisplayStatus: 'idle'
      });

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;

      expect(labelEl.textContent).toBe('');
      expect(valueEl.textContent).toBe('');
      expect(valueEl.style.color).toBe('rgb(24, 128, 56)');
    });

    it('hides divider while displaying status value text when kernelDisplayName is No Kernel', () => {
      const { kernelStatusWidget } = setupExtensionPoint({
        kernelDisplayName: 'No Kernel',
        kernelDisplayStatus: 'unknown'
      });

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;

      expect(labelEl.textContent).toBe('');
      expect(valueEl.textContent).toBe('Unknown');
      expect(valueEl.style.color).toBe('rgb(201, 201, 201)');
    });
  });

  describe('kernel status updates and color mapping', () => {
    test.each([
      ['idle', 'Idle (Ready)', 'rgb(24, 128, 56)'],
      ['busy', 'Busy (Executing)', 'rgb(58, 141, 255)'],
      ['starting', 'Starting', 'rgb(255, 179, 0)'],
      ['restarting', 'Restarting', 'rgb(151, 71, 255)'],
      ['unknown', 'Unknown', 'rgb(201, 201, 201)'],
      ['terminating', 'Terminating', 'rgb(255, 152, 0)'],
      ['IDLE', 'IDLE', 'rgb(24, 128, 56)']
    ])(
      'displays "%s" as "%s" with color %s for non-local kernels',
      async (status, expectedText, expectedColor) => {
        const { kernelStatusWidget, sessionContext } = setupExtensionPoint({
          kernelDisplayName: 'PySpark (Dataproc Serverless)',
          kernelDisplayStatus: 'starting'
        });

        sessionContext.kernelDisplayStatus = status;
        sessionContext.statusChanged.emit(status);
        await flushPromises();

        const labelEl = kernelStatusWidget.node.querySelector(
          '.kernel-status-label'
        ) as HTMLElement;
        const valueEl = kernelStatusWidget.node.querySelector(
          '.kernel-status-value'
        ) as HTMLElement;

        expect(labelEl.textContent).toBe('|');
        expect(valueEl.textContent).toBe(expectedText);
        expect(valueEl.style.color).toBe(expectedColor);
      }
    );

    it('displays "initializing" as "Initializing" and assigns its status color', async () => {
      const { kernelStatusWidget, sessionContext } = setupExtensionPoint({
        kernelDisplayName: 'PySpark (Dataproc Serverless)',
        kernelDisplayStatus: 'starting'
      });

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;

      // Capture the color assigned to style.color directly because getStatusColor('initializing')
      // currently includes leading whitespace that jsdom's CSSStyleDeclaration ignores.
      let assignedColor: string | undefined;
      Object.defineProperty(valueEl.style, 'color', {
        configurable: true,
        set(value: string) {
          assignedColor = value;
        }
      });

      sessionContext.kernelDisplayStatus = 'initializing';
      sessionContext.statusChanged.emit('initializing');
      await flushPromises();

      expect(labelEl.textContent).toBe('|');
      expect(valueEl.textContent).toBe('Initializing');
      expect(assignedColor?.trim()).toBe('#455A64');
    });

    it('clears divider and status text when kernel switches to Local', async () => {
      const { kernelStatusWidget, sessionContext } = setupExtensionPoint({
        kernelDisplayName: 'PySpark (Dataproc Serverless)',
        kernelDisplayStatus: 'busy'
      });

      sessionContext.kernelDisplayName = 'Python 3 (Local)';
      sessionContext.kernelDisplayStatus = 'busy';
      sessionContext.statusChanged.emit('busy');
      await flushPromises();

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;

      expect(labelEl.textContent).toBe('');
      expect(valueEl.textContent).toBe('');
    });

    it('updates kernel status on connectionStatusChanged after sessionChanged fires', async () => {
      const { kernelStatusWidget, sessionContext } = setupExtensionPoint({
        kernelDisplayName: 'PySpark (Dataproc Serverless)',
        kernelDisplayStatus: 'starting'
      });

      sessionContext.sessionChanged.emit(null);
      sessionContext.kernelDisplayStatus = 'busy';
      sessionContext.connectionStatusChanged.emit('connected');
      await flushPromises();

      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;
      expect(valueEl.textContent).toBe('Busy (Executing)');
      expect(valueEl.style.color).toBe('rgb(58, 141, 255)');
    });

    it('leaves kernel status widget empty when status DOM elements are removed before statusChanged fires', async () => {
      const { kernelStatusWidget, sessionContext } = setupExtensionPoint();

      kernelStatusWidget.node.innerHTML = '';
      sessionContext.kernelDisplayStatus = 'busy';
      sessionContext.statusChanged.emit('busy');
      await flushPromises();

      expect(kernelStatusWidget.node.innerHTML).toBe('');
      expect(
        kernelStatusWidget.node.querySelector('.kernel-status-label')
      ).toBeNull();
      expect(
        kernelStatusWidget.node.querySelector('.kernel-status-value')
      ).toBeNull();
    });

    it('leaves status value unchanged when only the label element is removed before statusChanged fires', async () => {
      const { kernelStatusWidget, sessionContext } = setupExtensionPoint({
        kernelDisplayName: 'PySpark (Dataproc Serverless)',
        kernelDisplayStatus: 'idle'
      });

      const labelEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-label'
      ) as HTMLElement;
      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;
      labelEl.remove();

      sessionContext.kernelDisplayStatus = 'busy';
      sessionContext.statusChanged.emit('busy');
      await flushPromises();

      expect(valueEl.textContent).toBe('Idle (Ready)');
      expect(valueEl.style.color).toBe('rgb(24, 128, 56)');
    });
  });

  describe('core session details and button click handlers', () => {
    it('fetches session details via authenticatedFetch for a valid Dataproc session kernel', async () => {
      const { sessionContext } = setupExtensionPoint({
        session: { kernel: { id: 'kernel-dataproc-1' } }
      });

      listRunningSpy.mockResolvedValueOnce([
        createRunningKernel('other-kernel'),
        createRunningKernel('kernel-dataproc-1', {
          endpointParentResource:
            '//dataproc.googleapis.com/projects/my-project-1/locations/us-central1/sessions/my-session_01'
        })
      ]);
      mockAuthenticatedFetch.mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({
          runtimeInfo: {
            endpoints: {
              [SPARK_HISTORY_SERVER]: 'https://shs.example.com/sessions/01'
            }
          }
        })
      });

      sessionContext.sessionChanged.emit(null);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(listRunningSpy).toHaveBeenCalledTimes(1);
      expect(mockAuthenticatedFetch).toHaveBeenCalledWith({
        uri: 'sessions/my-session_01',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'locations'
      });
    });

    it('shows Session Details and Spark Logs buttons and hides disabled placeholder when SHS URI is present', async () => {
      const {
        sparkLogsButton,
        sessionDetailsButton,
        sessionDetailsButtonDisable
      } = await activateDataprocSession({
        kernelId: 'kernel-dataproc-1',
        sessionId: 'my-session_01',
        shsUri: 'https://shs.example.com/sessions/01'
      });

      expect(sessionDetailsButtonDisable.isHidden).toBe(true);
      expect(sessionDetailsButton.isHidden).toBe(false);
      expect(sparkLogsButton.isHidden).toBe(false);
    });

    it('does nothing when Session Details is clicked without an active sessionId', () => {
      const { sessionDetailsButton } = setupExtensionPoint();

      sessionDetailsButton.onClick();

      expect(mockSessionTemplate).not.toHaveBeenCalled();
      expect(mockApp.shell.add).not.toHaveBeenCalled();
    });

    it('does nothing when Spark Logs is clicked without an active shsUri', () => {
      const { sparkLogsButton } = setupExtensionPoint();

      sparkLogsButton.onClick();

      expect(windowOpenSpy).not.toHaveBeenCalled();
    });

    it('opens SessionTemplate inside a MainAreaWidget in main shell when Session Details is clicked', async () => {
      const { sessionDetailsButton } = await activateDataprocSession({
        kernelId: 'kernel-click-1',
        sessionId: 'sess-click-99',
        shsUri: 'https://shs.example.com/99'
      });

      sessionDetailsButton.onClick();

      expect(mockSessionTemplate).toHaveBeenCalledTimes(1);
      expect(mockSessionTemplate).toHaveBeenCalledWith(
        mockApp,
        mockLauncher,
        mockThemeManager,
        'sess-click-99'
      );

      expect(mockApp.shell.add).toHaveBeenCalledTimes(1);
      const [addedWidget, area] = (mockApp.shell.add as jest.Mock).mock
        .calls[0];
      expect(area).toBe('main');
      expect(addedWidget).toBeInstanceOf(MainAreaWidget);
      expect(addedWidget.content).toBe(
        mockSessionTemplate.mock.results[0].value
      );
      expect(addedWidget.title.label).toBe('Serverless');
      expect(addedWidget.title.icon).toBeInstanceOf(LabIcon);
      expect((addedWidget.title.icon as LabIcon).name).toBe(
        'launcher:serverless-icon'
      );
    });

    it('opens the Spark History Server URI in a new tab when Spark Logs is clicked', async () => {
      const shsUrl = 'https://shs.dataproc.googleusercontent.com/session-42';
      const { sparkLogsButton } = await activateDataprocSession({
        kernelId: 'kernel-shs-click',
        sessionId: 'sess-42',
        shsUri: shsUrl
      });

      sparkLogsButton.onClick();

      expect(windowOpenSpy).toHaveBeenCalledTimes(1);
      expect(windowOpenSpy).toHaveBeenCalledWith(shsUrl, '_blank');
    });
  });

  describe('dispose', () => {
    it('sets isDisposed to true', () => {
      const { disposable } = setupExtensionPoint();

      disposable.dispose();

      expect(disposable.isDisposed).toBe(true);
    });

    it('disposes kernelStatusWidget', () => {
      const { disposable, kernelStatusWidget } = setupExtensionPoint();

      disposable.dispose();

      expect(kernelStatusWidget.isDisposed).toBe(true);
    });

    it('disconnects statusChanged so subsequent status updates are ignored', async () => {
      const { disposable, kernelStatusWidget, sessionContext } =
        setupExtensionPoint({
          kernelDisplayName: 'PySpark (Dataproc Serverless)',
          kernelDisplayStatus: 'idle'
        });

      const valueEl = kernelStatusWidget.node.querySelector(
        '.kernel-status-value'
      ) as HTMLElement;
      expect(valueEl.textContent).toBe('Idle (Ready)');

      disposable.dispose();

      sessionContext.kernelDisplayStatus = 'busy';
      sessionContext.statusChanged.emit('busy');
      await flushPromises();

      expect(valueEl.textContent).toBe('Idle (Ready)');
    });

    it('disconnects sessionChanged so subsequent session changes do not attach kernel listeners', async () => {
      const { disposable, sessionContext } = setupExtensionPoint();

      disposable.dispose();

      sessionContext.sessionChanged.emit(null);
      sessionContext.kernelChanged.emit(null);
      await flushPromises();

      expect(listRunningSpy).not.toHaveBeenCalled();
    });
  });
});
