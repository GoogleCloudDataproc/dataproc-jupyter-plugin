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

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../handler/handler', () => ({
  requestAPI: jest
    .fn()
    .mockResolvedValue({ storage_url: 'https://storage.googleapis.com/' })
}));

jest.mock('../utils/viewLogs', () => () => <div data-testid="view-logs" />);
jest.mock('../utils/pollingTimer', () => jest.fn(() => undefined));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import SessionDetails from './sessionDetails';
import { SessionService } from './sessionService';

describe('SessionDetails execution identity display', () => {
  let container: HTMLDivElement;
  let root: Root;

  const baseSession = {
    state: 'ACTIVE',
    name: 'projects/test-project/locations/us-central1/sessions/my-session',
    uuid: '1234-5678',
    elapsedTime: '',
    createTime: '2026-01-01T00:00:00Z',
    stateTime: '2026-01-01T00:05:00Z',
    stateHistory: [
      { stateStartTime: '2026-01-01T00:00:00Z' },
      { stateStartTime: '2026-01-01T00:01:00Z' }
    ],
    runtimeConfig: {
      version: '2.3',
      properties: {}
    },
    stateMessage: '',
    environmentConfig: {
      executionConfig: {
        subnetworkUri: 'default',
        networkTags: ['spark-tag']
      },
      peripheralsConfig: {
        metastoreService: '',
        sparkHistoryServerConfig: {
          dataprocCluster: ''
        }
      }
    }
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  const renderWithSession = async (sessionPayload: Record<string, any>) => {
    jest
      .spyOn(SessionService, 'getSessionDetailsService')
      .mockImplementation(
        async (
          _sessionSelected,
          _setErrorView,
          setIsLoading,
          _setLabelDetail,
          setSessionInfo
        ) => {
          setSessionInfo(sessionPayload);
          setIsLoading(false);
        }
      );

    await act(async () => {
      root.render(
        <SessionDetails
          sessionSelected="my-session"
          setDetailedSessionView={jest.fn()}
          detailedSessionView={true}
        />
      );
    });
  };

  const getExecutionConfigRows = () =>
    Array.from(container.querySelectorAll('.row-details'))
      .map(row => ({
        label:
          row.querySelector('.session-env-details-label')?.textContent?.trim() ||
          '',
        value:
          row.querySelector('.session-env-details-value')?.textContent?.trim() ||
          ''
      }))
      .filter(row => row.label);

  it('displays Execution identity: User account instead of Service account for END_USER_CREDENTIALS sessions with a serviceAccount field', async () => {
    await renderWithSession({
      ...baseSession,
      environmentConfig: {
        ...baseSession.environmentConfig,
        executionConfig: {
          serviceAccount: '123456-compute@developer.gserviceaccount.com',
          subnetworkUri: 'default',
          networkTags: ['spark-tag'],
          authenticationConfig: {
            userWorkloadAuthenticationType: 'END_USER_CREDENTIALS'
          }
        }
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Execution identity',
      value: 'User account'
    });
    expect(rows.find(r => r.label === 'Service account')).toBeUndefined();
    expect(rows).toContainEqual({ label: 'Sub network', value: 'default' });
    expect(rows).toContainEqual({ label: 'Network tags', value: 'spark-tag' });
  });

  it('displays Execution identity: User account for END_USER_CREDENTIALS sessions without a serviceAccount field', async () => {
    await renderWithSession({
      ...baseSession,
      environmentConfig: {
        ...baseSession.environmentConfig,
        executionConfig: {
          subnetworkUri: 'default',
          authenticationConfig: {
            userWorkloadAuthenticationType: 'END_USER_CREDENTIALS'
          }
        }
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Execution identity',
      value: 'User account'
    });
    expect(rows.find(r => r.label === 'Service account')).toBeUndefined();
  });

  it('displays Execution identity: User account instead of Service account for Runtime 3.0+ sessions without explicit authenticationConfig', async () => {
    await renderWithSession({
      ...baseSession,
      runtimeConfig: {
        version: '3.0',
        properties: {}
      },
      environmentConfig: {
        ...baseSession.environmentConfig,
        executionConfig: {
          serviceAccount: '123456-compute@developer.gserviceaccount.com',
          subnetworkUri: 'default'
        }
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Execution identity',
      value: 'User account'
    });
    expect(rows.find(r => r.label === 'Service account')).toBeUndefined();
  });

  it('displays Service account for explicit SERVICE_ACCOUNT sessions on Runtime 3.0+', async () => {
    await renderWithSession({
      ...baseSession,
      runtimeConfig: {
        version: '3.0',
        properties: {}
      },
      environmentConfig: {
        ...baseSession.environmentConfig,
        executionConfig: {
          serviceAccount: 'runner@test-project.iam.gserviceaccount.com',
          subnetworkUri: 'default',
          authenticationConfig: {
            userWorkloadAuthenticationType: 'SERVICE_ACCOUNT'
          }
        }
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Service account',
      value: 'runner@test-project.iam.gserviceaccount.com'
    });
    expect(rows.find(r => r.label === 'Execution identity')).toBeUndefined();
  });

  it('displays Service account for < 3.0 sessions without explicit authenticationConfig', async () => {
    await renderWithSession({
      ...baseSession,
      runtimeConfig: {
        version: '2.3',
        properties: {}
      },
      environmentConfig: {
        ...baseSession.environmentConfig,
        executionConfig: {
          serviceAccount: 'legacy-sa@test-project.iam.gserviceaccount.com',
          subnetworkUri: 'default'
        }
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Service account',
      value: 'legacy-sa@test-project.iam.gserviceaccount.com'
    });
    expect(rows.find(r => r.label === 'Execution identity')).toBeUndefined();
  });

  it('renders safely when environmentConfig is omitted in the API response', async () => {
    const { environmentConfig: _omitted, ...sessionWithoutEnvConfig } =
      baseSession;
    await renderWithSession({
      ...sessionWithoutEnvConfig,
      runtimeConfig: {
        version: '3.0',
        properties: {}
      }
    });

    const rows = getExecutionConfigRows();
    expect(rows).toContainEqual({
      label: 'Execution identity',
      value: 'User account'
    });
    expect(rows).toContainEqual({
      label: 'Encryption type',
      value: 'Google-managed'
    });
  });
});
