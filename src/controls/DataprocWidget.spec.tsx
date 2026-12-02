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

import React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { IThemeManager, ReactWidget } from '@jupyterlab/apputils';
import { IChangedArgs } from '@jupyterlab/coreutils';
import { Signal } from '@lumino/signaling';
import { Theme, useTheme } from '@mui/material';
import { DataprocWidget, darkTheme, lightTheme } from './DataprocWidget';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

interface IMockThemeManager {
  theme: string | null;
  isLight: jest.Mock<boolean, [string]>;
  themeChanged: Signal<IThemeManager, IChangedArgs<string, string | null>>;
}

interface IThemeProbeProps {
  onTheme?: (theme: Theme) => void;
}

const ThemeProbe: React.FC<IThemeProbeProps> = ({ onTheme }) => {
  const theme = useTheme();
  onTheme?.(theme);
  return <div data-testid="theme-probe">{theme.palette.mode}</div>;
};

class TestDataprocWidget extends DataprocWidget {
  private onTheme?: (theme: Theme) => void;

  constructor(themeManager: IThemeManager, onTheme?: (theme: Theme) => void) {
    super(themeManager);
    this.onTheme = onTheme;
  }

  public renderElement(): React.ReactElement {
    return this.render();
  }

  protected renderInternal(): React.ReactElement {
    return <ThemeProbe onTheme={this.onTheme} />;
  }
}

const EXPECTED_BASE_COMPONENTS = {
  MuiButton: {
    styleOverrides: {
      root: {
        minWidth: 48
      }
    },
    defaultProps: {
      size: 'small'
    }
  },
  MuiInputBase: {
    styleOverrides: {
      root: {
        fontSize: 13
      },
      input: {
        fontSize: 13
      }
    },
    defaultProps: {
      size: 'small'
    }
  },
  MuiAutocomplete: {
    styleOverrides: {
      option: {
        fontSize: 13
      }
    }
  },
  MuiInputLabel: {
    styleOverrides: {
      root: {
        fontSize: 13,
        transform: 'translate(14px, 9px) scale(1)'
      },
      shrink: {
        fontSize: 14,
        transform: 'translate(12px, -7px) scale(0.75)'
      }
    }
  }
};

const createMockThemeManager = ({
  theme = 'JupyterLab Light',
  isLight = true
}: {
  theme?: string | null;
  isLight?: boolean;
} = {}): IMockThemeManager => {
  const manager = {
    theme,
    isLight: jest.fn<boolean, [string]>().mockReturnValue(isLight)
  } as IMockThemeManager;

  manager.themeChanged = new Signal<
    IThemeManager,
    IChangedArgs<string, string | null>
  >(manager as unknown as IThemeManager);

  return manager;
};

describe('DataprocWidget', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let widgets: TestDataprocWidget[];

  const createWidget = (
    themeManager: IMockThemeManager,
    onTheme?: (theme: Theme) => void
  ): TestDataprocWidget => {
    const widget = new TestDataprocWidget(
      themeManager as unknown as IThemeManager,
      onTheme
    );
    widgets.push(widget);
    return widget;
  };

  const renderWidgetElement = (widget: TestDataprocWidget) => {
    act(() => {
      root?.render(widget.renderElement());
    });
  };

  const emitThemeChange = (
    themeManager: IMockThemeManager,
    newTheme: string | null,
    isLight: boolean
  ) => {
    const oldValue = themeManager.theme;
    themeManager.theme = newTheme;
    themeManager.isLight.mockReturnValue(isLight);
    themeManager.themeChanged.emit({
      name: 'theme',
      oldValue,
      newValue: newTheme ?? ''
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    widgets = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    widgets.forEach(widget => {
      if (!widget.isDisposed) {
        widget.dispose();
      }
    });
    container.remove();
    jest.restoreAllMocks();
  });

  describe('theme definitions', () => {
    describe('lightTheme', () => {
      it('sets palette mode to light', () => {
        expect(lightTheme.palette.mode).toBe('light');
      });

      it('applies light-specific MuiOutlinedInput border color override', () => {
        expect(
          lightTheme.components?.MuiOutlinedInput?.styleOverrides
            ?.notchedOutline
        ).toEqual({
          borderColor: 'rgba(0,0,0,0.38)'
        });
      });

      it('applies light-specific MuiFormLabel text color override', () => {
        expect(
          lightTheme.components?.MuiFormLabel?.styleOverrides?.root
        ).toEqual({
          color: '#000'
        });
      });

      it('applies shared baseStyles component overrides and defaults', () => {
        expect(lightTheme.components).toEqual(
          expect.objectContaining(EXPECTED_BASE_COMPONENTS)
        );
      });
    });

    describe('darkTheme', () => {
      it('sets palette mode to dark', () => {
        expect(darkTheme.palette.mode).toBe('dark');
      });

      it('sets custom primary and secondary palette main colors', () => {
        expect(darkTheme.palette.primary.main).toBe('#FFFFFF');
        expect(darkTheme.palette.secondary.main).toBe('#7000F2');
      });

      it('applies shared baseStyles component overrides and defaults', () => {
        expect(darkTheme.components).toEqual(
          expect.objectContaining(EXPECTED_BASE_COMPONENTS)
        );
      });

      it('omits light-only MuiOutlinedInput and MuiFormLabel overrides', () => {
        expect(darkTheme.components?.MuiOutlinedInput).toBeUndefined();
        expect(darkTheme.components?.MuiFormLabel).toBeUndefined();
      });
    });
  });

  describe('constructor and initialization', () => {
    it('extends ReactWidget', () => {
      const themeManager = createMockThemeManager();
      const widget = createWidget(themeManager);

      expect(widget).toBeInstanceOf(ReactWidget);
    });

    it('sets isLight to true when themeManager reports a light theme', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });

      const widget = createWidget(themeManager);

      expect(widget.isLight).toBe(true);
      expect(themeManager.isLight).toHaveBeenCalledWith('JupyterLab Light');
    });

    it('sets isLight to false when themeManager reports a dark theme', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });

      const widget = createWidget(themeManager);

      expect(widget.isLight).toBe(false);
      expect(themeManager.isLight).toHaveBeenCalledWith('JupyterLab Dark');
    });

    it('defaults isLight to true without querying isLight when themeManager.theme is null', () => {
      const themeManager = createMockThemeManager({
        theme: null,
        isLight: false
      });

      const widget = createWidget(themeManager);

      expect(widget.isLight).toBe(true);
      expect(themeManager.isLight).not.toHaveBeenCalled();
    });

    it('connects to themeManager.themeChanged on construction', () => {
      const themeManager = createMockThemeManager();
      const connectSpy = jest.spyOn(themeManager.themeChanged, 'connect');

      const widget = createWidget(themeManager);

      expect(connectSpy).toHaveBeenCalledTimes(1);
      expect(connectSpy).toHaveBeenCalledWith(expect.any(Function), widget);
    });
  });

  describe('themeChanged handling', () => {
    it('updates isLight to false and calls update when switching from light to dark theme', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, 'JupyterLab Dark', false);

      expect(widget.isLight).toBe(false);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('updates isLight to true and calls update when switching from dark to light theme', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, 'JupyterLab Light', true);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('reverts isLight to true and calls update when theme changes from dark to null', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, null, false);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('does not call update when switching between two light themes', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, 'Custom Light Theme', true);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('does not call update when switching between two dark themes', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, 'Custom Dark Theme', false);

      expect(widget.isLight).toBe(false);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('does not call update when theme changes from light to null', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      emitThemeChange(themeManager, null, false);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('render', () => {
    it('renders renderInternal output inside ThemeProvider', () => {
      const themeManager = createMockThemeManager();
      const widget = createWidget(themeManager);

      renderWidgetElement(widget);

      expect(
        container.querySelector('[data-testid="theme-probe"]')
      ).not.toBeNull();
    });

    it('provides lightTheme to descendants when isLight is true', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      renderWidgetElement(widget);

      expect(onTheme).toHaveBeenCalledWith(lightTheme);
      expect(
        container.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('light');
    });

    it('provides darkTheme to descendants when isLight is false', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      renderWidgetElement(widget);

      expect(onTheme).toHaveBeenCalledWith(darkTheme);
      expect(
        container.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('dark');
    });

    it('provides the updated theme when re-rendered after a theme change', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);
      jest.spyOn(widget, 'update').mockImplementation(() => undefined);

      renderWidgetElement(widget);
      emitThemeChange(themeManager, 'JupyterLab Dark', false);
      renderWidgetElement(widget);

      expect(onTheme).toHaveBeenLastCalledWith(darkTheme);
      expect(
        container.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('dark');
    });
  });

  describe('dispose', () => {
    it('marks the widget as disposed via super.dispose', () => {
      const themeManager = createMockThemeManager();
      const widget = createWidget(themeManager);

      widget.dispose();

      expect(widget.isDisposed).toBe(true);
    });

    it('disconnects from themeManager.themeChanged on dispose', () => {
      const themeManager = createMockThemeManager();
      const disconnectSpy = jest.spyOn(themeManager.themeChanged, 'disconnect');
      const widget = createWidget(themeManager);

      widget.dispose();

      expect(disconnectSpy).toHaveBeenCalledTimes(1);
      expect(disconnectSpy).toHaveBeenCalledWith(expect.any(Function), widget);
    });

    it('ignores subsequent themeChanged emissions after dispose', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest
        .spyOn(widget, 'update')
        .mockImplementation(() => undefined);

      widget.dispose();
      emitThemeChange(themeManager, 'JupyterLab Dark', false);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
