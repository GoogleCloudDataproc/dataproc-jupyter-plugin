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

jest.mock('./utils', () => ({
  authApi: jest.fn(),
  loggedFetch: jest.fn()
}));

jest.mock('./loggingService', () => ({
  ...jest.requireActual('./loggingService'),
  DataprocLoggingService: {
    log: jest.fn()
  }
}));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import ViewLogs from './viewLogs';
import {
  API_HEADER_BEARER,
  API_HEADER_CONTENT_TYPE,
  SPARK_HISTORY_SERVER,
  VIEW_LOGS_BATCH_URL,
  VIEW_LOGS_CLUSTER_URL,
  VIEW_LOGS_SESSION_URL
} from './const';
import { authApi, loggedFetch } from './utils';
import { DataprocLoggingService, LOG_LEVEL } from './loggingService';

const mockAuthApi = authApi as jest.Mock;
const mockLoggedFetch = loggedFetch as jest.Mock;
const mockLog = DataprocLoggingService.log as jest.Mock;

describe('ViewLogs', () => {
  let container: HTMLDivElement;
  let root: Root;
  let windowOpenSpy: jest.SpyInstance;

  const getButtons = (): HTMLDivElement[] =>
    Array.from(container.querySelectorAll('[role="button"]'));

  const flushPromises = () =>
    act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

  beforeEach(() => {
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    windowOpenSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    windowOpenSpy.mockRestore();
  });

  it('renders disabled VIEW SPARK LOGS button and visible VIEW CLOUD LOGS button when no targets are provided', () => {
    act(() => {
      root.render(<ViewLogs />);
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-disabled action-cluster-section');
    expect(firstBtn.textContent).toBe('VIEW SPARK LOGS');
    expect(secondBtn.textContent).toBe('VIEW CLOUD LOGS');

    act(() => {
      firstBtn.click();
      secondBtn.click();
    });

    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(mockLoggedFetch).not.toHaveBeenCalled();
  });

  it('opens cluster cloud logs URL and hides second button text when clusterInfo is provided', () => {
    act(() => {
      root.render(
        <ViewLogs
          clusterInfo={{
            clusterName: 'my-cluster',
            clusterUuid: 'uuid-1234'
          }}
          projectName="my-project"
        />
      );
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-cluster-section');
    expect(firstBtn.textContent).toBe('VIEW CLOUD LOGS');
    expect(secondBtn.textContent).toBe('');

    act(() => {
      firstBtn.click();
    });

    expect(windowOpenSpy).toHaveBeenCalledWith(
      `${VIEW_LOGS_CLUSTER_URL}"my-cluster" resource.labels.cluster_uuid="uuid-1234"?project=my-project`,
      '_blank'
    );
  });

  it('opens batch Spark History Server endpoint and batch cloud logs URL', () => {
    const sparkUrl = 'https://spark-history.example.com/batch-1';
    act(() => {
      root.render(
        <ViewLogs
          batchInfoResponse={{
            name: 'projects/proj-1/locations/us-central1/batches/batch-1',
            createTime: '2026-04-01T12:00:00Z',
            runtimeInfo: {
              endpoints: {
                [SPARK_HISTORY_SERVER]: sparkUrl
              }
            }
          }}
        />
      );
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-cluster-section');
    expect(firstBtn.textContent).toBe('VIEW SPARK LOGS');
    expect(secondBtn.textContent).toBe('VIEW CLOUD LOGS');

    act(() => {
      firstBtn.click();
    });
    expect(windowOpenSpy).toHaveBeenNthCalledWith(1, sparkUrl, '_blank');

    act(() => {
      secondBtn.click();
    });
    expect(windowOpenSpy).toHaveBeenNthCalledWith(
      2,
      `${VIEW_LOGS_BATCH_URL} resource.labels.project_id="proj-1" resource.labels.location="us-central1" resource.labels.batch_id="batch-1";cursorTimestamp=2026-04-01T12:00:00Z;?project=proj-1`,
      '_blank'
    );
  });

  it('disables Spark logs button when batch endpoints lack Spark History Server and ignores incomplete batch cloud logs info', () => {
    act(() => {
      root.render(
        <ViewLogs
          batchInfoResponse={{
            name: 'projects/proj-1/short',
            createTime: '2026-04-01T12:00:00Z',
            runtimeInfo: {
              endpoints: { Other: 'https://example.com' }
            }
          }}
        />
      );
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-disabled action-cluster-section');

    act(() => {
      firstBtn.click();
      secondBtn.click();
    });
    expect(windowOpenSpy).not.toHaveBeenCalled();

    // Missing createTime with a full 6-part name should also skip window.open.
    act(() => {
      root.render(
        <ViewLogs
          batchInfoResponse={{
            name: 'projects/proj-1/locations/us-central1/batches/batch-1'
          }}
        />
      );
    });

    act(() => {
      getButtons()[1].click();
    });
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it('opens session Spark History Server endpoint and session cloud logs URL', () => {
    const sparkUrl = 'https://spark-history.example.com/session-9';
    act(() => {
      root.render(
        <ViewLogs
          sessionInfo={{
            name: 'projects/proj-2/locations/europe-west1/sessions/session-9',
            createTime: '2026-05-10T09:15:00Z',
            runtimeInfo: {
              endpoints: {
                [SPARK_HISTORY_SERVER]: sparkUrl
              }
            }
          }}
        />
      );
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-cluster-section');
    expect(firstBtn.textContent).toBe('VIEW SPARK LOGS');
    expect(secondBtn.textContent).toBe('VIEW CLOUD LOGS');

    act(() => {
      firstBtn.click();
    });
    expect(windowOpenSpy).toHaveBeenNthCalledWith(1, sparkUrl, '_blank');

    act(() => {
      secondBtn.click();
    });
    expect(windowOpenSpy).toHaveBeenNthCalledWith(
      2,
      `${VIEW_LOGS_SESSION_URL} resource.labels.project_id="proj-2" resource.labels.location="europe-west1" resource.labels.session_id="session-9";cursorTimestamp=2026-05-10T09:15:00Z;?project=proj-2`,
      '_blank'
    );
  });

  it('disables Spark logs button when sessionInfo lacks a Spark History Server endpoint', () => {
    act(() => {
      root.render(
        <ViewLogs
          sessionInfo={{
            name: 'projects/proj-2/locations/europe-west1/sessions/session-10',
            createTime: '2026-05-10T09:15:00Z',
            runtimeInfo: {
              endpoints: { Other: 'https://example.com' }
            }
          }}
        />
      );
    });

    const [firstBtn] = getButtons();
    expect(firstBtn.className).toBe('action-disabled action-cluster-section');

    act(() => {
      firstBtn.click();
    });
    expect(windowOpenSpy).not.toHaveBeenCalled();

    // Also handle sessionInfo without runtimeInfo.
    act(() => {
      root.render(
        <ViewLogs
          sessionInfo={{
            name: 'projects/proj-2/locations/europe-west1/sessions/session-10',
            createTime: '2026-05-10T09:15:00Z'
          }}
        />
      );
    });
    expect(getButtons()[0].className).toBe(
      'action-disabled action-cluster-section'
    );
    act(() => {
      getButtons()[0].click();
    });
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it('fetches cluster details and opens Spark History Server URL when clusterName is provided', async () => {
    mockAuthApi.mockResolvedValueOnce({
      project_id: 'job-proj',
      region_id: 'us-east1',
      access_token: 'secret-token'
    });
    const sparkUrl = 'https://dataproc-cluster.example.com/sparkhistory/';
    mockLoggedFetch.mockResolvedValueOnce({
      json: jest.fn().mockResolvedValueOnce({
        config: {
          endpointConfig: {
            httpPorts: {
              [SPARK_HISTORY_SERVER]: sparkUrl
            }
          }
        }
      })
    });

    act(() => {
      root.render(<ViewLogs clusterName="analytics-cluster" />);
    });

    const [firstBtn, secondBtn] = getButtons();
    expect(firstBtn.className).toBe('action-cluster-section');
    expect(firstBtn.textContent).toBe('VIEW SPARK LOGS');
    expect(secondBtn.textContent).toBe('');

    act(() => {
      firstBtn.click();
    });
    await flushPromises();

    expect(mockLoggedFetch).toHaveBeenCalledWith(
      'https://dataproc.googleapis.com/v1/projects/job-proj/regions/us-east1/clusters/analytics-cluster',
      {
        method: 'GET',
        headers: {
          'Content-Type': API_HEADER_CONTENT_TYPE,
          Authorization: API_HEADER_BEARER + 'secret-token'
        }
      }
    );
    expect(windowOpenSpy).toHaveBeenCalledWith(sparkUrl);
  });

  it('calls setErrorView(true) when cluster details API returns 404', async () => {
    const setErrorView = jest.fn();
    mockAuthApi.mockResolvedValueOnce({
      project_id: 'job-proj',
      region_id: 'us-east1',
      access_token: 'secret-token'
    });
    mockLoggedFetch.mockResolvedValueOnce({
      json: jest.fn().mockResolvedValueOnce({
        error: { code: 404 }
      })
    });

    act(() => {
      root.render(
        <ViewLogs clusterName="deleted-cluster" setErrorView={setErrorView} />
      );
    });

    act(() => {
      getButtons()[0].click();
    });
    await flushPromises();

    expect(setErrorView).toHaveBeenCalledWith(true);
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it('does not call loggedFetch when authApi returns undefined', async () => {
    mockAuthApi.mockResolvedValueOnce(undefined);

    act(() => {
      root.render(<ViewLogs clusterName="analytics-cluster" />);
    });

    act(() => {
      getButtons()[0].click();
    });
    await flushPromises();

    expect(mockLoggedFetch).not.toHaveBeenCalled();
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it('logs error to console when response.json() rejects', async () => {
    const jsonError = new Error('Invalid JSON');
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    mockAuthApi.mockResolvedValueOnce({
      project_id: 'job-proj',
      region_id: 'us-east1',
      access_token: 'secret-token'
    });
    mockLoggedFetch.mockResolvedValueOnce({
      json: jest.fn().mockRejectedValueOnce(jsonError)
    });

    try {
      act(() => {
        root.render(<ViewLogs clusterName="analytics-cluster" />);
      });

      act(() => {
        getButtons()[0].click();
      });
      await flushPromises();

      expect(consoleErrorSpy).toHaveBeenCalledWith(jsonError);
      expect(windowOpenSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('logs to console and DataprocLoggingService when loggedFetch rejects', async () => {
    const fetchError = new Error('Network failure');
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    mockAuthApi.mockResolvedValueOnce({
      project_id: 'job-proj',
      region_id: 'us-east1',
      access_token: 'secret-token'
    });
    mockLoggedFetch.mockRejectedValueOnce(fetchError);

    try {
      act(() => {
        root.render(<ViewLogs clusterName="analytics-cluster" />);
      });

      act(() => {
        getButtons()[0].click();
      });
      await flushPromises();

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Error listing clusters Details',
        fetchError
      );
      expect(mockLog).toHaveBeenCalledWith(
        'Error listing clusters Details',
        LOG_LEVEL.ERROR
      );
      expect(windowOpenSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
