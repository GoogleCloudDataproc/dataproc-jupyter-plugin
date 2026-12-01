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

jest.mock('../utils/utils', () => ({
  authApi: jest.fn(),
  loggedFetch: jest.fn()
}));

jest.mock('../utils/loggingService', () => ({
  DataprocLoggingService: { log: jest.fn() },
  LOG_LEVEL: { INFO: 'INFO', ERROR: 'ERROR' }
}));

jest.mock('@jupyterlab/apputils', () => ({
  ...jest.requireActual('@jupyterlab/apputils'),
  Notification: { emit: jest.fn() }
}));

import { Notification } from '@jupyterlab/apputils';
import { DpmsService } from './dpmsService';
import { authApi, loggedFetch } from '../utils/utils';
import { DataprocLoggingService, LOG_LEVEL } from '../utils/loggingService';

const flush = () => new Promise<void>(resolve => process.nextTick(resolve));

const mockCreds = {
  access_token: 'test-token',
  project_id: 'test-project',
  region_id: 'us-central1'
};

const mockOk = (data: unknown) =>
  (loggedFetch as jest.Mock).mockResolvedValueOnce({
    json: jest.fn().mockResolvedValue(data)
  });

const mockJsonFail = () =>
  (loggedFetch as jest.Mock).mockResolvedValueOnce({
    json: jest.fn().mockRejectedValue(new Error('bad json'))
  });

const mockNetFail = (msg: string) =>
  (loggedFetch as jest.Mock).mockRejectedValueOnce(new Error(msg));

describe('DpmsService', () => {
  let errSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    (authApi as jest.Mock).mockResolvedValue(mockCreds);
    errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errSpy.mockRestore();
  });

  describe('getColumnDetailsAPIService', () => {
    const runCol = async (name = 'e1', nb = 'nb', data: any = []) => {
      const setCol = jest.fn();
      const setLoad = jest.fn();
      await DpmsService.getColumnDetailsAPIService(
        name,
        nb,
        setCol,
        setLoad,
        data
      );
      await flush();
      return { setCol, setLoad };
    };

    it('fetches column details, appends response, and stops loading when data is truthy', async () => {
      const payload = {
        name: 'entries/e1',
        displayName: 'users',
        schema: { columns: [] }
      };
      mockOk(payload);
      const { setCol, setLoad } = await runCol('entries/e1', 'nb', [{}]);

      expect(loggedFetch).toHaveBeenCalledWith(
        'https://datacatalog.googleapis.com/v1/entries/e1',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer test-token',
            'X-Goog-User-Project': 'test-project'
          }
        }
      );
      expect(setCol.mock.calls[0][0]([{ displayName: 'prev' }])).toEqual([
        { displayName: 'prev' },
        payload
      ]);
      expect(setLoad).toHaveBeenCalledWith(false);
    });

    it('uses empty project header and skips setIsLoading when project_id and data are falsy', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce({ access_token: 'tok' });
      mockOk({ displayName: 'orders' });
      const { setLoad } = await runCol('entries/e2', 'nb', null);

      expect(loggedFetch).toHaveBeenCalledWith(
        'https://datacatalog.googleapis.com/v1/entries/e2',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Goog-User-Project': '' })
        })
      );
      expect(setLoad).not.toHaveBeenCalled();
    });

    it('skips when unauthenticated/empty notebook and handles json/fetch errors', async () => {
      (authApi as jest.Mock).mockResolvedValueOnce(null);
      await runCol('e1', 'nb');
      await runCol('e1', '');
      expect(loggedFetch).not.toHaveBeenCalled();

      mockJsonFail();
      await runCol();
      expect(errSpy).toHaveBeenCalledWith(expect.any(Error));

      mockNetFail('net fail');
      await runCol();
      expect(DataprocLoggingService.log).toHaveBeenCalledWith(
        'Error getting column details',
        LOG_LEVEL.ERROR
      );
      expect(Notification.emit).toHaveBeenCalledWith(
        'Error getting column details : Error: net fail',
        'error',
        { autoClose: 5000 }
      );
    });
  });

  describe('getTableDetailsAPIService', () => {
    const runTables = async (db = 'db', nb = 'nb', totalDbs = 2) => {
      const s = {
        setTotalTables: jest.fn(),
        setTotalDbs: jest.fn(),
        setEntries: jest.fn(),
        setDesc: jest.fn()
      };
      await DpmsService.getTableDetailsAPIService(
        db,
        nb,
        'my-dpms',
        totalDbs,
        s.setTotalTables,
        s.setTotalDbs,
        s.setEntries,
        s.setDesc
      );
      await flush();
      return s;
    };

    it('fetches tables, filters empty displayName, and sets descriptions with None fallback', async () => {
      mockOk({
        results: [
          {
            displayName: 't1',
            relativeResourceName: 'res/t1',
            description: 'Table 1'
          },
          {
            displayName: 't2',
            relativeResourceName: 'res/t2',
            description: ''
          },
          {
            displayName: '',
            relativeResourceName: 'res/skip',
            description: 'skip'
          }
        ]
      });
      const s = await runTables('analytics_db', 'nb', 2);

      expect(loggedFetch).toHaveBeenCalledWith(
        'https://datacatalog.googleapis.com/v1/catalog:search',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            query:
              'system=dataproc_metastore AND type=TABLE parent=test-project.us-central1.my-dpms.analytics_db',
            scope: { includeProjectIds: ['test-project'] }
          })
        })
      );
      expect(s.setEntries).toHaveBeenCalledWith(['res/t1', 'res/t2']);
      expect(s.setDesc).toHaveBeenCalledWith({ t1: 'Table 1', t2: 'None' });
      expect(s.setTotalTables).toHaveBeenCalledWith(2);
      expect(s.setTotalDbs).not.toHaveBeenCalled();
    });

    it('decrements totalDatabases on missing results or json error, and handles rejection/skip', async () => {
      mockOk({});
      const empty = await runTables('empty_db', 'nb', 1);
      expect(empty.setTotalDbs).toHaveBeenCalledWith(0);
      expect(empty.setEntries).toHaveBeenCalledWith([]);
      expect(empty.setDesc).toHaveBeenCalledWith({});
      expect(empty.setTotalTables).toHaveBeenCalledWith(0);

      mockJsonFail();
      const jsonErr = await runTables('db', 'nb', 3);
      expect(errSpy).toHaveBeenCalledWith(expect.any(Error));
      expect(jsonErr.setTotalDbs).toHaveBeenCalledWith(2);

      mockNetFail('table net fail');
      await runTables();
      expect(DataprocLoggingService.log).toHaveBeenCalledWith(
        'Error getting table details',
        LOG_LEVEL.ERROR
      );
      expect(Notification.emit).toHaveBeenCalledWith(
        'Error getting table details : Error: table net fail',
        'error',
        { autoClose: 5000 }
      );

      (loggedFetch as jest.Mock).mockClear();
      await runTables('db', '');
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });

  describe('getDatabaseDetailsAPIService', () => {
    const runDbs = async (nb = 'nb') => {
      const s = {
        setDbDetails: jest.fn(),
        setDbNames: jest.fn(),
        setTotalDbs: jest.fn(),
        setApiErr: jest.fn(),
        setSchemaErr: jest.fn(),
        setNoDpms: jest.fn(),
        setLoading: jest.fn(),
        setApiMsg: jest.fn()
      };
      await DpmsService.getDatabaseDetailsAPIService(
        nb,
        'dpms-1',
        s.setDbDetails,
        s.setDbNames,
        s.setTotalDbs,
        s.setApiErr,
        s.setSchemaErr,
        s.setNoDpms,
        s.setLoading,
        s.setApiMsg
      );
      await flush();
      return s;
    };

    it('sets database details and clears error flags when results are returned', async () => {
      mockOk({
        results: [
          { displayName: 'default', description: 'Default DB' },
          { displayName: 'raw', description: '' },
          { displayName: '', description: 'Ignored' }
        ]
      });
      const s = await runDbs();

      expect(s.setDbDetails).toHaveBeenCalledWith({
        default: 'Default DB',
        raw: 'None'
      });
      expect(s.setDbNames).toHaveBeenCalledWith(['default', 'raw']);
      expect(s.setTotalDbs).toHaveBeenCalledWith(2);
      expect(s.setApiErr).toHaveBeenCalledWith(false);
      expect(s.setSchemaErr).toHaveBeenCalledWith(false);
    });

    it('sets apiError or schemaError when results are missing and handles rejections/skips', async () => {
      mockOk({ error: { code: '403', message: 'API disabled' } });
      const apiErr = await runDbs();
      expect(apiErr.setApiErr).toHaveBeenCalledWith(true);
      expect(apiErr.setApiMsg).toHaveBeenCalledWith('API disabled');
      expect(apiErr.setSchemaErr).toHaveBeenCalledWith(false);
      expect(apiErr.setNoDpms).toHaveBeenCalledWith(true);
      expect(apiErr.setLoading).toHaveBeenCalledWith(false);

      mockOk({});
      const schemaErr = await runDbs();
      expect(schemaErr.setSchemaErr).toHaveBeenCalledWith(true);
      expect(schemaErr.setApiErr).toHaveBeenCalledWith(false);

      mockJsonFail();
      await runDbs();
      expect(errSpy).toHaveBeenCalledWith(expect.any(Error));

      mockNetFail('db net');
      await runDbs();
      expect(DataprocLoggingService.log).toHaveBeenCalledWith(
        'Error getting database details',
        LOG_LEVEL.ERROR
      );
      expect(Notification.emit).toHaveBeenCalledWith(
        'Error getting database details : Error: db net',
        'error',
        { autoClose: 5000 }
      );

      (loggedFetch as jest.Mock).mockClear();
      await runDbs('');
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });

  describe.each([
    {
      name: 'getClusterDetailsAPIService',
      fn: DpmsService.getClusterDetailsAPIService,
      nb: 'cluster-1',
      url: 'https://dataproc.googleapis.com/v1/projects/test-project/regions/us-central1/clusters/cluster-1',
      wrapDpms: (svc: string) => ({
        config: { metastoreConfig: { dataprocMetastoreService: svc } }
      }),
      errMsg: 'Cluster not found',
      logMsg: 'Error listing session details',
      notifyPrefix: 'Failed to fetch session details'
    },
    {
      name: 'getSessionDetailsAPIService',
      fn: DpmsService.getSessionDetailsAPIService,
      nb: 'tpl-1',
      url: 'https://dataproc.googleapis.com/v1/projects/test-project/locations/us-central1/sessionTemplates/tpl-1',
      wrapDpms: (svc: string) => ({
        environmentConfig: { peripheralsConfig: { metastoreService: svc } }
      }),
      errMsg: 'Session denied',
      logMsg: 'Error listing clusters details',
      notifyPrefix: 'Failed to fetch cluster details'
    }
  ])('$name', ({ fn, nb, url, wrapDpms, errMsg, logMsg, notifyPrefix }) => {
    const run = async (targetNb = nb) => {
      const s = {
        setLoading: jest.fn(),
        setFlag: jest.fn(),
        setNoDpms: jest.fn(),
        setDpms: jest.fn()
      };
      await fn(targetNb, s.setLoading, s.setFlag, s.setNoDpms, s.setDpms);
      await flush();
      return s;
    };

    it('extracts metastore instance name and handles path without slash', async () => {
      mockOk(wrapDpms('projects/p/locations/r/services/dpms-inst'));
      const s = await run();

      expect(loggedFetch).toHaveBeenCalledWith(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-token'
        }
      });
      expect(s.setDpms).toHaveBeenCalledWith('dpms-inst');
      expect(s.setNoDpms).toHaveBeenCalledWith(false);
      expect(s.setFlag).toHaveBeenCalledWith(false);

      mockOk(wrapDpms('dpms-no-slash'));
      const noSlash = await run();
      expect(noSlash.setDpms).toHaveBeenCalledWith('');
    });

    it('handles unconfigured DPMS, error payloads, skips, and rejections', async () => {
      mockOk({ error: { code: 403, message: errMsg } });
      const errCall = await run();
      expect(errCall.setNoDpms).toHaveBeenCalledWith(true);
      expect(errCall.setFlag).toHaveBeenCalledWith(true);
      expect(Notification.emit).toHaveBeenCalledWith(errMsg, 'error', {
        autoClose: 5000
      });

      (Notification.emit as jest.Mock).mockClear();
      mockOk({});
      await run();
      expect(Notification.emit).not.toHaveBeenCalled();

      mockJsonFail();
      await run();
      expect(errSpy).toHaveBeenCalledWith(expect.any(Error));

      mockNetFail('net err');
      const netCall = await run();
      expect(netCall.setLoading).toHaveBeenCalledWith(false);
      expect(DataprocLoggingService.log).toHaveBeenCalledWith(
        logMsg,
        LOG_LEVEL.ERROR
      );
      expect(Notification.emit).toHaveBeenCalledWith(
        `${notifyPrefix} : Error: net err`,
        'error',
        { autoClose: 5000 }
      );

      (loggedFetch as jest.Mock).mockClear();
      await run('');
      expect(loggedFetch).not.toHaveBeenCalled();
    });
  });
});
