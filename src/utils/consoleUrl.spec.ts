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

import { PageConfig } from '@jupyterlab/coreutils';
import {
  GLOBAL_CONSOLE_ORIGIN,
  getConsoleOrigin,
  getConsoleUrl,
  isConsoleOriginManaged
} from './consoleUrl';

describe('consoleUrl', () => {
  let getOptionSpy: jest.SpyInstance;

  const mockPageConfig = (options: Record<string, string | undefined> = {}) => {
    getOptionSpy.mockImplementation((key: string) => options[key] ?? '');
  };

  beforeEach(() => {
    getOptionSpy = jest.spyOn(PageConfig, 'getOption');
    mockPageConfig();
  });

  afterEach(() => {
    getOptionSpy.mockRestore();
  });

  describe('getConsoleOrigin', () => {
    it.each([
      'https://console.cloud.google.com',
      'https://console.us.cloud.google.com',
      'https://console.eu.cloud.google.com'
    ])('returns %s when valid', origin => {
      mockPageConfig({ consoleOrigin: origin });
      expect(getConsoleOrigin()).toBe(origin);
    });

    it.each([
      '',
      'https://evil.com',
      'http://console.cloud.google.com',
      'javascript:alert(1)',
      'https://console.us-1.cloud.google.com',
      'https://console.cloud.google.com/'
    ])('returns null for invalid origin %j', origin => {
      mockPageConfig({ consoleOrigin: origin });
      expect(getConsoleOrigin()).toBeNull();
    });
  });

  describe('isConsoleOriginManaged', () => {
    it('returns true only when consoleOriginManaged is "true"', () => {
      mockPageConfig({ consoleOriginManaged: 'true' });
      expect(isConsoleOriginManaged()).toBe(true);
    });

    it.each(['', 'false', 'TRUE', '1'])(
      'returns false when consoleOriginManaged is %j',
      value => {
        mockPageConfig({ consoleOriginManaged: value });
        expect(isConsoleOriginManaged()).toBe(false);
      }
    );
  });

  describe('getConsoleUrl', () => {
    it('uses valid consoleOrigin when unmanaged', () => {
      mockPageConfig({ consoleOrigin: 'https://console.eu.cloud.google.com' });
      expect(getConsoleUrl('/dataproc/clusters')).toBe(
        'https://console.eu.cloud.google.com/dataproc/clusters'
      );
    });

    it('uses valid consoleOrigin when managed', () => {
      mockPageConfig({
        consoleOrigin: 'https://console.us.cloud.google.com',
        consoleOriginManaged: 'true'
      });
      expect(getConsoleUrl('/dataproc/clusters')).toBe(
        'https://console.us.cloud.google.com/dataproc/clusters'
      );
    });

    it('uses valid global consoleOrigin when managed', () => {
      mockPageConfig({
        consoleOrigin: GLOBAL_CONSOLE_ORIGIN,
        consoleOriginManaged: 'true'
      });
      expect(getConsoleUrl('/dataproc/clusters')).toBe(
        `${GLOBAL_CONSOLE_ORIGIN}/dataproc/clusters`
      );
    });

    it('returns null when consoleOrigin is missing and host is managed', () => {
      mockPageConfig({ consoleOriginManaged: 'true' });
      expect(getConsoleUrl('/dataproc/clusters')).toBeNull();
    });

    it.each([
      'https://evil.com',
      'http://console.cloud.google.com',
      'javascript:alert(1)',
      'https://console.us-1.cloud.google.com',
      'https://console.cloud.google.com/'
    ])(
      'returns null when consoleOrigin is invalid (%j) and host is managed',
      origin => {
        mockPageConfig({
          consoleOrigin: origin,
          consoleOriginManaged: 'true'
        });
        expect(getConsoleUrl('/dataproc/clusters')).toBeNull();
      }
    );

    it.each([
      {},
      { consoleOriginManaged: 'false' },
      { consoleOrigin: 'https://evil.com' },
      { consoleOrigin: 'https://evil.com', consoleOriginManaged: 'false' }
    ])('falls back to global Console when unmanaged (%j)', options => {
      mockPageConfig(options);
      expect(getConsoleUrl('/dataproc/clusters')).toBe(
        `${GLOBAL_CONSOLE_ORIGIN}/dataproc/clusters`
      );
    });

    describe('globalOnly option', () => {
      it('returns global URL when unmanaged', () => {
        mockPageConfig();
        expect(getConsoleUrl('/gcr', { globalOnly: true })).toBe(
          `${GLOBAL_CONSOLE_ORIGIN}/gcr`
        );
      });

      it('returns global URL when managed with global consoleOrigin', () => {
        mockPageConfig({
          consoleOrigin: GLOBAL_CONSOLE_ORIGIN,
          consoleOriginManaged: 'true'
        });
        expect(getConsoleUrl('/gcr', { globalOnly: true })).toBe(
          `${GLOBAL_CONSOLE_ORIGIN}/gcr`
        );
      });

      it.each([
        'https://console.us.cloud.google.com',
        'https://console.eu.cloud.google.com'
      ])('returns null when consoleOrigin is jurisdictional (%s)', origin => {
        mockPageConfig({
          consoleOrigin: origin,
          consoleOriginManaged: 'true'
        });
        expect(getConsoleUrl('/gcr', { globalOnly: true })).toBeNull();
      });

      it('returns null when consoleOrigin is jurisdictional and unmanaged', () => {
        mockPageConfig({
          consoleOrigin: 'https://console.eu.cloud.google.com'
        });
        expect(getConsoleUrl('/gcr', { globalOnly: true })).toBeNull();
      });

      it('returns null when consoleOrigin is missing and host is managed', () => {
        mockPageConfig({ consoleOriginManaged: 'true' });
        expect(getConsoleUrl('/gcr', { globalOnly: true })).toBeNull();
      });
    });
  });
});
