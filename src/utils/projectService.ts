/**
 * @license
 * Copyright 2023 Google LLC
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

import { Notification } from '@jupyterlab/apputils';
import {
  API_HEADER_BEARER,
  API_HEADER_CONTENT_TYPE,
  gcpServiceUrls
} from '../utils/const';
import { authApi, loggedFetch } from '../utils/utils';

export interface IProjectInfo {
  projectId: string;
  name: string;
  projectNumber?: string;
}

const UNQUOTED_FILTER_VALUE_REGEX = /^[\w.-]+$/;

// Leave plain tokens unquoted so Cloud Resource Manager v1 keeps token-prefix
// matching (e.g. `id:kokoro*` -> `dataproc-kokoro-tests`). Quote values with
// special characters like `:` or spaces, keeping `*` inside the quotes.
const formatProjectFilterValue = (prefix: string): string => {
  if (UNQUOTED_FILTER_VALUE_REGEX.test(prefix)) {
    return `${prefix}*`;
  }
  const escaped = prefix.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}*"`;
};

export const projectListAPI = async (prefix: string): Promise<string[]> => {
  try {
    const credentials = await authApi();
    const { CLOUD_RESOURCE_MANAGER } = await gcpServiceUrls;
    if (!credentials) {
      return [];
    }
    const requestUrl = new URL(CLOUD_RESOURCE_MANAGER);
    const trimmedPrefix = prefix.replace(/\*/g, '').trim();
    if (trimmedPrefix.length > 0) {
      requestUrl.searchParams.append(
        'filter',
        `id:${formatProjectFilterValue(trimmedPrefix)}`
      );
    }
    requestUrl.searchParams.append('pageSize', '200');
    const resp = await loggedFetch(requestUrl.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': API_HEADER_CONTENT_TYPE,
        Authorization: API_HEADER_BEARER + credentials.access_token
      }
    });

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || data.error) {
      const errorMsg =
        data?.error?.message ||
        `Failed to list projects (${resp.status}: ${resp.statusText})`;
      Notification.emit(errorMsg, 'error', { autoClose: 5000 });
      return [];
    }

    const projects = (data?.projects ?? []) as IProjectInfo[];
    return projects.map(project => project.projectId);
  } catch (error) {
    Notification.emit(`Error listing projects: ${error}`, 'error', {
      autoClose: 5000
    });
    return [];
  }
};

export const listProjectsWithDetailsAPI = async (
  prefix: string = ''
): Promise<IProjectInfo[]> => {
  try {
    const credentials = await authApi();
    const { CLOUD_RESOURCE_MANAGER } = await gcpServiceUrls;
    if (!credentials) {
      return [];
    }
    const requestUrl = new URL(CLOUD_RESOURCE_MANAGER);
    const trimmedPrefix = prefix.replace(/\*/g, '').trim();
    if (trimmedPrefix.length > 0) {
      const filterValue = formatProjectFilterValue(trimmedPrefix);
      // Explicit OR is required because v1/projects evaluates adjacent terms as AND.
      requestUrl.searchParams.append(
        'filter',
        `name:${filterValue} OR id:${filterValue}`
      );
    }
    requestUrl.searchParams.append('pageSize', '200');
    const resp = await loggedFetch(requestUrl.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': API_HEADER_CONTENT_TYPE,
        Authorization: API_HEADER_BEARER + credentials.access_token
      }
    });

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || data.error) {
      const errorMsg =
        data?.error?.message ||
        `Failed to list projects (${resp.status}: ${resp.statusText})`;
      Notification.emit(errorMsg, 'error', { autoClose: 5000 });
      return [];
    }

    return (data?.projects ?? []) as IProjectInfo[];
  } catch (error) {
    Notification.emit(`Error listing projects: ${error}`, 'error', {
      autoClose: 5000
    });
    return [];
  }
};
