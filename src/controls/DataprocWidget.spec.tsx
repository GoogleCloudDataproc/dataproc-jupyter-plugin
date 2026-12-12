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

import React, { act } from 'react';
import { IThemeManager, ReactWidget } from '@jupyterlab/apputils';
import { IChangedArgs } from '@jupyterlab/coreutils';
import { MessageLoop } from '@lumino/messaging';
import { Signal } from '@lumino/signaling';
import { Widget } from '@lumino/widgets';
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
  React.useEffect(() => {
    onTheme?.(theme);
  }, [onTheme, theme]);
  return <div data-testid="theme-probe">{theme.palette.mode}</div>;
};

class TestDataprocWidget extends DataprocWidget {
  private onTheme?: (theme: Theme) => void;

  constructor(themeManager: IThemeManager, onTheme?: (theme: Theme) => void) {
    super(themeManager);
    this.onTheme = onTheme;
  }

  public renderInternal(): React.ReactElement {
    return <ThemeProbe onTheme={this.onTheme} />;
  }
}

const SHARED_BASE_COMPONENT_KEYS = [
  'MuiButton',
  'MuiInputBase',
  'MuiAutocomplete',
  'MuiInputLabel'
] as const;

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

  const attachWidget = (widget: TestDataprocWidget) => {
    act(() => {
      Widget.attach(widget, container);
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
  });

  afterEach(() => {
    widgets.forEach(widget => {
      if (widget.isAttached) {
        act(() => {
          Widget.detach(widget);
        });
      }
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

      it('includes light-specific MuiOutlinedInput and MuiFormLabel overrides', () => {
        expect(
          lightTheme.components?.MuiOutlinedInput?.styleOverrides
            ?.notchedOutline
        ).toBeDefined();
        expect(
          lightTheme.components?.MuiFormLabel?.styleOverrides?.root
        ).toBeDefined();
      });

      it('merges shared base component configurations into lightTheme', () => {
        SHARED_BASE_COMPONENT_KEYS.forEach(key => {
          expect(lightTheme.components?.[key]).toBeDefined();
        });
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

      it('shares identical deepmerged base component configurations with lightTheme', () => {
        SHARED_BASE_COMPONENT_KEYS.forEach(key => {
          expect(darkTheme.components?.[key]).toBeDefined();
          expect(darkTheme.components?.[key]).toEqual(
            lightTheme.components?.[key]
          );
        });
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
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, 'JupyterLab Dark', false);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).toHaveBeenCalledTimes(1);
      expect(themeManager.isLight).toHaveBeenCalledWith('JupyterLab Dark');
      expect(widget.isLight).toBe(false);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('updates isLight to true and calls update when switching from dark to light theme', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, 'JupyterLab Light', true);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).toHaveBeenCalledTimes(1);
      expect(themeManager.isLight).toHaveBeenCalledWith('JupyterLab Light');
      expect(widget.isLight).toBe(true);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('reverts isLight to true and calls update when theme changes from dark to null', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, null, false);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).not.toHaveBeenCalled();
      expect(widget.isLight).toBe(true);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('does not call update when switching between two light themes', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, 'Custom Light Theme', true);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).toHaveBeenCalledTimes(1);
      expect(themeManager.isLight).toHaveBeenCalledWith('Custom Light Theme');
      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('does not call update when switching between two dark themes', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const widget = createWidget(themeManager);
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, 'Custom Dark Theme', false);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).toHaveBeenCalledTimes(1);
      expect(themeManager.isLight).toHaveBeenCalledWith('Custom Dark Theme');
      expect(widget.isLight).toBe(false);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('does not call update when theme changes from light to null', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      attachWidget(widget);
      const updateSpy = jest.spyOn(widget, 'update');
      themeManager.isLight.mockClear();

      act(() => {
        emitThemeChange(themeManager, null, false);
        MessageLoop.flush();
      });

      expect(themeManager.isLight).not.toHaveBeenCalled();
      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('render and Lumino update lifecycle', () => {
    it('renders renderInternal output inside ThemeProvider when attached', () => {
      const themeManager = createMockThemeManager();
      const widget = createWidget(themeManager);

      attachWidget(widget);

      expect(
        widget.node.querySelector('[data-testid="theme-probe"]')
      ).not.toBeNull();
    });

    it('provides lightTheme to descendants when isLight is true', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      attachWidget(widget);

      expect(onTheme).toHaveBeenCalledWith(lightTheme);
      expect(
        widget.node.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('light');
    });

    it('provides darkTheme to descendants when isLight is false', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      attachWidget(widget);

      expect(onTheme).toHaveBeenCalledWith(darkTheme);
      expect(
        widget.node.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('dark');
    });

    it('re-renders with darkTheme via MessageLoop when themeChanged switches from light to dark', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      attachWidget(widget);
      expect(onTheme).toHaveBeenLastCalledWith(lightTheme);

      act(() => {
        emitThemeChange(themeManager, 'JupyterLab Dark', false);
        MessageLoop.flush();
      });

      expect(onTheme).toHaveBeenLastCalledWith(darkTheme);
      expect(
        widget.node.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('dark');
    });

    it('re-renders with lightTheme via MessageLoop when themeChanged switches from dark to light', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Dark',
        isLight: false
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      attachWidget(widget);
      expect(onTheme).toHaveBeenLastCalledWith(darkTheme);

      act(() => {
        emitThemeChange(themeManager, 'JupyterLab Light', true);
        MessageLoop.flush();
      });

      expect(onTheme).toHaveBeenLastCalledWith(lightTheme);
      expect(
        widget.node.querySelector('[data-testid="theme-probe"]')?.textContent
      ).toBe('light');
    });

    it('does not re-render via MessageLoop when themeChanged keeps the same polarity', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const onTheme = jest.fn();
      const widget = createWidget(themeManager, onTheme);

      attachWidget(widget);
      const renderInternalSpy = jest.spyOn(widget, 'renderInternal');
      onTheme.mockClear();

      act(() => {
        emitThemeChange(themeManager, 'Custom Light Theme', true);
        MessageLoop.flush();
      });

      expect(renderInternalSpy).not.toHaveBeenCalled();
      expect(onTheme).not.toHaveBeenCalled();
    });
  });

  describe('dispose', () => {
    it('marks the widget as disposed via super.dispose', () => {
      const themeManager = createMockThemeManager();
      const widget = createWidget(themeManager);

      widget.dispose();

      expect(widget.isDisposed).toBe(true);
    });

    it('disconnects the exact slot registered with themeChanged and returns true', () => {
      const themeManager = createMockThemeManager();
      const connectSpy = jest.spyOn(themeManager.themeChanged, 'connect');
      const disconnectSpy = jest.spyOn(themeManager.themeChanged, 'disconnect');
      const widget = createWidget(themeManager);
      const [connectedSlot] = connectSpy.mock.calls[0];

      widget.dispose();

      expect(disconnectSpy).toHaveBeenCalledTimes(1);
      expect(disconnectSpy).toHaveBeenCalledWith(connectedSlot, widget);
      expect(disconnectSpy).toHaveReturnedWith(true);
    });

    it('ignores subsequent themeChanged emissions after dispose', () => {
      const themeManager = createMockThemeManager({
        theme: 'JupyterLab Light',
        isLight: true
      });
      const widget = createWidget(themeManager);
      const updateSpy = jest.spyOn(widget, 'update');

      widget.dispose();
      emitThemeChange(themeManager, 'JupyterLab Dark', false);

      expect(widget.isLight).toBe(true);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
