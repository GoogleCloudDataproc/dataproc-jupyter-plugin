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
  login: jest.fn()
}));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { JupyterLab } from '@jupyterlab/application';
import LoginErrorComponent from './loginErrorComponent';
import { login } from './utils';

const mockLogin = login as jest.Mock;

describe('LoginErrorComponent', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders nothing when both loginError and configError are false or omitted', () => {
    act(() => {
      root.render(
        <LoginErrorComponent
          setLoginError={jest.fn()}
          setConfigError={jest.fn()}
        />
      );
    });

    expect(container.innerHTML).toBe('');
  });

  it('renders config error view with default class and executes configure command on click', () => {
    const execute = jest.fn();
    const mockApp = { commands: { execute } } as unknown as JupyterLab;
    const parentClick = jest.fn();

    act(() => {
      root.render(
        <div onClick={parentClick}>
          <LoginErrorComponent
            configError={true}
            setLoginError={jest.fn()}
            setConfigError={jest.fn()}
            app={mockApp}
          />
        </div>
      );
    });

    const errorEl = container.querySelector('.login-error-parent');
    expect(errorEl?.textContent).toBe(
      'Please configure gcloud with account, project-id and region'
    );

    const configBtn = container.querySelector(
      'button.config-button'
    ) as HTMLButtonElement;
    expect(configBtn).not.toBeNull();
    expect(configBtn.textContent).toBe('Configure Settings');

    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true
    });
    act(() => {
      configBtn.dispatchEvent(clickEvent);
    });

    expect(clickEvent.defaultPrevented).toBe(true);
    expect(parentClick).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledWith('cloud-dataproc-settings:configure');
  });

  it('handles Configure Settings click safely when app is not provided', () => {
    const parentClick = jest.fn();

    act(() => {
      root.render(
        <div onClick={parentClick}>
          <LoginErrorComponent
            configError={true}
            setLoginError={jest.fn()}
            setConfigError={jest.fn()}
          />
        </div>
      );
    });

    const configBtn = container.querySelector(
      'button.config-button'
    ) as HTMLButtonElement;
    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true
    });

    act(() => {
      configBtn.dispatchEvent(clickEvent);
    });

    expect(clickEvent.defaultPrevented).toBe(true);
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('uses sidepanel class for configError when fromPage is sidepanel', () => {
    act(() => {
      root.render(
        <LoginErrorComponent
          configError={true}
          fromPage="sidepanel"
          setLoginError={jest.fn()}
          setConfigError={jest.fn()}
        />
      );
    });

    expect(container.querySelector('.sidepanel-login-error')).not.toBeNull();
    expect(container.querySelector('.login-error-parent')).toBeNull();
  });

  it('prioritizes configError over loginError when both are true', () => {
    act(() => {
      root.render(
        <LoginErrorComponent
          configError={true}
          loginError={true}
          setLoginError={jest.fn()}
          setConfigError={jest.fn()}
        />
      );
    });

    expect(container.textContent).toContain(
      'Please configure gcloud with account, project-id and region'
    );
    expect(container.textContent).not.toContain('Please login to continue');
  });

  it('renders login error view with default classes and calls login(setLoginError) on click', () => {
    const setLoginError = jest.fn();

    act(() => {
      root.render(
        <LoginErrorComponent
          loginError={true}
          setLoginError={setLoginError}
          setConfigError={jest.fn()}
        />
      );
    });

    const errorEl = container.querySelector('.login-error-parent');
    expect(errorEl?.textContent).toBe('Please login to continue');

    const signInBtn = container.querySelector(
      '[role="button"].signin-google-icon'
    ) as HTMLDivElement;
    expect(signInBtn).not.toBeNull();

    act(() => {
      signInBtn.click();
    });

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(mockLogin).toHaveBeenCalledWith(setLoginError);
  });

  it('uses sidepanel classes for loginError when fromPage is sidepanel', () => {
    act(() => {
      root.render(
        <LoginErrorComponent
          loginError={true}
          fromPage="sidepanel"
          setLoginError={jest.fn()}
          setConfigError={jest.fn()}
        />
      );
    });

    expect(container.querySelector('.sidepanel-login-error')).not.toBeNull();
    expect(
      container.querySelector('[role="button"].sidepanel-signin-google-icon')
    ).not.toBeNull();
  });
});
