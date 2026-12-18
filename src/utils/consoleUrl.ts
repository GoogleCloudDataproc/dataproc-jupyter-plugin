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

export const GLOBAL_CONSOLE_ORIGIN = 'https://console.cloud.google.com';

const CONSOLE_ORIGIN_PATTERN =
  /^https:\/\/console(\.[a-z]+)?\.cloud\.google\.com$/;

export function getConsoleOrigin(): string | null {
  const origin = PageConfig.getOption('consoleOrigin');
  return CONSOLE_ORIGIN_PATTERN.test(origin) ? origin : null;
}

export function isConsoleOriginManaged(): boolean {
  return PageConfig.getOption('consoleOriginManaged') === 'true';
}

export function getConsoleUrl(
  path: string,
  options?: { globalOnly?: boolean }
): string | null {
  const origin =
    getConsoleOrigin() ??
    (isConsoleOriginManaged() ? null : GLOBAL_CONSOLE_ORIGIN);
  if (origin === null) {
    return null;
  }
  if (options?.globalOnly && origin !== GLOBAL_CONSOLE_ORIGIN) {
    return null;
  }
  return `${origin}${path}`;
}
