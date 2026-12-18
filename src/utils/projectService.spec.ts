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

jest.mock('@jupyterlab/apputils', () => ({
  ...jest.requireActual('@jupyterlab/apputils'),
  Notification: { emit: jest.fn() }
}));

import { Notification } from '@jupyterlab/apputils';
import { listProjectsWithDetailsAPI, projectListAPI } from './projectService';
import { authApi, loggedFetch } from './utils';

const mockAuth = authApi as jest.Mock;
const mockFetch = loggedFetch as jest.Mock;

const jsonResponse = (body: unknown, ok = true, status = 200) => ({
  ok,
  status,
  statusText: ok ? 'OK' : 'Forbidden',
  json: async () => body
});

const PROJECT = { projectId: 'alpha', name: 'Alpha', projectNumber: '1' };

describe('projectListAPI', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ project_id: 'p', access_token: 'token' });
  });

  it('lists project IDs filtered by project ID prefix', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ projects: [PROJECT] }));

    await expect(projectListAPI('al')).resolves.toEqual(['alpha']);
    const url = new URL(mockFetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(
      'https://cloudresourcemanager.googleapis.com/v1/projects'
    );
    expect(url.searchParams.get('filter')).toBe('id:al*');
    expect(url.searchParams.get('pageSize')).toBe('200');
  });

  it('quotes domain-scoped project IDs with wildcard inside quotes', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ projects: [] }));

    await expect(projectListAPI('google.com:alpha')).resolves.toEqual([]);
    const url = new URL(mockFetch.mock.calls[0][0]);
    expect(url.searchParams.get('filter')).toBe('id:"google.com:alpha*"');
  });

  it('omits the filter when prefix is empty or whitespace', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({}));

    await expect(projectListAPI('')).resolves.toEqual([]);
    await expect(projectListAPI('   ')).resolves.toEqual([]);
    expect(
      new URL(mockFetch.mock.calls[0][0]).searchParams.get('filter')
    ).toBeNull();
    expect(
      new URL(mockFetch.mock.calls[1][0]).searchParams.get('filter')
    ).toBeNull();
  });

  it('strips wildcard characters and omits filter when only wildcards or whitespace remain', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ projects: [] }))
      .mockResolvedValueOnce(jsonResponse({ projects: [] }))
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({}));

    await projectListAPI('*foo');
    await projectListAPI('foo*');
    await projectListAPI('*');
    await projectListAPI('  **  ');

    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('filter')).toBe(
      'id:foo*'
    );
    expect(new URL(mockFetch.mock.calls[1][0]).searchParams.get('filter')).toBe(
      'id:foo*'
    );
    expect(
      new URL(mockFetch.mock.calls[2][0]).searchParams.get('filter')
    ).toBeNull();
    expect(
      new URL(mockFetch.mock.calls[3][0]).searchParams.get('filter')
    ).toBeNull();
  });

  it('reports the API error message on JSON failures and HTTP status on non-JSON failures', async () => {
    mockFetch
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: 'Permission denied' } }, false, 403)
      )
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        }
      });

    await expect(projectListAPI('al')).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenNthCalledWith(
      1,
      'Permission denied',
      'error',
      { autoClose: 5000 }
    );

    await expect(projectListAPI('al')).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenNthCalledWith(
      2,
      'Failed to list projects (502: Bad Gateway)',
      'error',
      { autoClose: 5000 }
    );
  });

  it('shows an error and returns no project IDs when the request throws', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));

    await expect(projectListAPI('al')).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenCalledWith(
      expect.stringContaining('offline'),
      'error',
      { autoClose: 5000 }
    );
  });

  it('returns no project IDs when signed out', async () => {
    mockAuth.mockResolvedValueOnce(undefined);

    await expect(projectListAPI('al')).resolves.toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('listProjectsWithDetailsAPI', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ project_id: 'p', access_token: 'token' });
  });

  it('lists projects with details, filtered by name or ID prefix', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ projects: [PROJECT] }));

    await expect(listProjectsWithDetailsAPI('al')).resolves.toEqual([PROJECT]);
    const url = new URL(mockFetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(
      'https://cloudresourcemanager.googleapis.com/v1/projects'
    );
    expect(url.searchParams.get('filter')).toBe('name:al* OR id:al*');
    expect(url.searchParams.get('pageSize')).toBe('200');
  });

  it('quotes and escapes queries containing spaces or special characters', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ projects: [] }))
      .mockResolvedValueOnce(jsonResponse({ projects: [] }))
      .mockResolvedValueOnce(jsonResponse({ projects: [] }));

    await listProjectsWithDetailsAPI('My Project');
    await listProjectsWithDetailsAPI('google.com:alpha');
    await listProjectsWithDetailsAPI('foo"bar\\baz');

    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('filter')).toBe(
      'name:"My Project*" OR id:"My Project*"'
    );
    expect(new URL(mockFetch.mock.calls[1][0]).searchParams.get('filter')).toBe(
      'name:"google.com:alpha*" OR id:"google.com:alpha*"'
    );
    expect(new URL(mockFetch.mock.calls[2][0]).searchParams.get('filter')).toBe(
      'name:"foo\\"bar\\\\baz*" OR id:"foo\\"bar\\\\baz*"'
    );
  });

  it('lists all projects when no prefix or only whitespace is given', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({}));

    await expect(listProjectsWithDetailsAPI()).resolves.toEqual([]);
    await expect(listProjectsWithDetailsAPI('   ')).resolves.toEqual([]);
    expect(
      new URL(mockFetch.mock.calls[0][0]).searchParams.get('filter')
    ).toBeNull();
    expect(
      new URL(mockFetch.mock.calls[1][0]).searchParams.get('filter')
    ).toBeNull();
  });

  it('returns no projects when signed out', async () => {
    mockAuth.mockResolvedValueOnce(undefined);

    await expect(listProjectsWithDetailsAPI()).resolves.toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('shows the API error and returns no projects when the request fails', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ error: { message: 'Permission denied' } }, false, 403)
    );

    await expect(listProjectsWithDetailsAPI()).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenCalledWith(
      'Permission denied',
      'error',
      { autoClose: 5000 }
    );
  });

  it('strips wildcard characters and omits filter when only wildcards remain', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ projects: [] }))
      .mockResolvedValueOnce(jsonResponse({}));

    await listProjectsWithDetailsAPI('*foo');
    await listProjectsWithDetailsAPI('*');

    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('filter')).toBe(
      'name:foo* OR id:foo*'
    );
    expect(
      new URL(mockFetch.mock.calls[1][0]).searchParams.get('filter')
    ).toBeNull();
  });

  it('reports the HTTP status when a failed response is not JSON', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      }
    });

    await expect(listProjectsWithDetailsAPI()).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenCalledWith(
      'Failed to list projects (503: Service Unavailable)',
      'error',
      { autoClose: 5000 }
    );
  });

  it('shows an error and returns no projects when the request throws', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));

    await expect(listProjectsWithDetailsAPI()).resolves.toEqual([]);
    expect(Notification.emit).toHaveBeenCalledWith(
      expect.stringContaining('offline'),
      'error',
      { autoClose: 5000 }
    );
  });
});
