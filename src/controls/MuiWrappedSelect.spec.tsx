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
import type { DropdownItemProps, SelectProps } from 'semantic-ui-react';
import { Select } from './MuiWrappedSelect';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_OPTIONS: DropdownItemProps[] = [
  { key: '50', value: '50', text: '50 rows' },
  { key: '100', value: '100', text: '100 rows' },
  { key: '200', value: '200', text: '200 rows' }
];

describe('MuiWrappedSelect (Select)', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockOnChange: jest.Mock;
  let mockOnFocus: jest.Mock;
  let mockOnBlur: jest.Mock;

  const getSelectRoot = (): HTMLElement => {
    const rootEl = container.querySelector('.MuiInputBase-root');
    expect(rootEl).not.toBeNull();
    return rootEl as HTMLElement;
  };

  const getSelectTrigger = (): HTMLElement => {
    const trigger = container.querySelector('.MuiSelect-select');
    expect(trigger).not.toBeNull();
    return trigger as HTMLElement;
  };

  const getNativeInput = (): HTMLInputElement => {
    const input = container.querySelector('.MuiSelect-nativeInput');
    expect(input).not.toBeNull();
    return input as HTMLInputElement;
  };

  const openMenu = () => {
    const trigger = getSelectTrigger();
    act(() => {
      trigger.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      );
    });
  };

  const getMenuOptions = (): HTMLElement[] =>
    Array.from(document.body.querySelectorAll('[role="option"]'));

  const getInjectedCssRules = (): string[] =>
    Array.from(document.head.querySelectorAll('style[data-emotion]')).flatMap(
      styleEl => {
        const sheet = (styleEl as HTMLStyleElement).sheet;
        if (sheet && sheet.cssRules.length > 0) {
          return Array.from(sheet.cssRules).map(rule => rule.cssText);
        }
        return styleEl.textContent ? [styleEl.textContent] : [];
      }
    );

  const renderSelect = (props: Partial<SelectProps> = {}) => {
    const mergedProps: SelectProps = {
      value: '50',
      options: DEFAULT_OPTIONS,
      onChange: mockOnChange,
      onFocus: mockOnFocus,
      onBlur: mockOnBlur,
      ...props
    };

    act(() => {
      root?.render(<Select {...mergedProps} />);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockOnChange = jest.fn();
    mockOnFocus = jest.fn();
    mockOnBlur = jest.fn();

    // Suppress the known React missing-key warning from MuiWrappedSelect's unkeyed options.map.
    const originalConsoleError = console.error;
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      if (
        typeof args[0] === 'string' &&
        args[0].includes('Each child in a list should have a unique "key" prop')
      ) {
        return;
      }
      originalConsoleError(...args);
    });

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
    container.remove();
    jest.restoreAllMocks();
  });

  describe('rendering, styling, and props forwarding', () => {
    it('renders the select trigger displaying the text of the selected option', () => {
      renderSelect({ value: '100' });

      const trigger = getSelectTrigger();
      expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
      expect(trigger.textContent).toBe('100 rows');
    });

    it('sets the underlying native input value to the provided value prop', () => {
      renderSelect({ value: '200' });

      expect(getNativeInput().value).toBe('200');
    });

    it('updates displayed text and native input value when value prop changes on re-render', () => {
      renderSelect({ value: '50' });
      expect(getSelectTrigger().textContent).toBe('50 rows');

      renderSelect({ value: '200' });

      expect(getSelectTrigger().textContent).toBe('200 rows');
      expect(getNativeInput().value).toBe('200');
    });

    it('applies the styled marginTop of 10px to the select root element', () => {
      renderSelect();

      expect(window.getComputedStyle(getSelectRoot()).marginTop).toBe('10px');
    });

    it('defines the styled padding of 9.5px 14px for descendant .MuiInputBase-input elements', () => {
      renderSelect();

      const rootClasses = Array.from(getSelectRoot().classList);
      const cssRules = getInjectedCssRules();
      const matchingRule = cssRules.find(
        rule =>
          rootClasses.some(cls =>
            rule.includes(`.${cls} .MuiInputBase-input`)
          ) && /padding:\s*9\.5px 14px/.test(rule)
      );
      expect(matchingRule).toBeDefined();
    });

    it('merges a custom className onto the select root while preserving styled rules', () => {
      renderSelect({ className: 'page-size-selection' });

      const selectRoot = getSelectRoot();
      expect(selectRoot.classList.contains('page-size-selection')).toBe(true);
      expect(window.getComputedStyle(selectRoot).marginTop).toBe('10px');
    });

    it('forwards the Label prop to the outlined fieldset legend', () => {
      renderSelect({ Label: 'Page size' });

      const legend = container.querySelector(
        '.MuiOutlinedInput-notchedOutline legend'
      );
      expect(legend).not.toBeNull();
      expect(legend?.textContent).toBe('Page size');
    });

    it('renders only a zero-width space placeholder in the fieldset legend when Label is omitted', () => {
      renderSelect({ Label: undefined });

      const legendSpan = container.querySelector(
        '.MuiOutlinedInput-notchedOutline legend span.notranslate'
      );
      expect(legendSpan).not.toBeNull();
      expect(legendSpan?.textContent).toBe('\u200B');
    });

    it('renders all provided options with matching text and data-value attributes when opened', () => {
      renderSelect({ value: '50' });

      openMenu();

      const menuOptions = getMenuOptions();
      expect(menuOptions).toHaveLength(3);
      expect(
        menuOptions.map(option => ({
          value: option.getAttribute('data-value'),
          text: option.textContent
        }))
      ).toEqual([
        { value: '50', text: '50 rows' },
        { value: '100', text: '100 rows' },
        { value: '200', text: '200 rows' }
      ]);
    });

    it('marks the currently selected option with aria-selected and Mui-selected class', () => {
      renderSelect({ value: '100' });

      openMenu();

      const menuOptions = getMenuOptions();
      expect(menuOptions[0].getAttribute('aria-selected')).toBe('false');
      expect(menuOptions[0].classList.contains('Mui-selected')).toBe(false);
      expect(menuOptions[1].getAttribute('aria-selected')).toBe('true');
      expect(menuOptions[1].classList.contains('Mui-selected')).toBe(true);
      expect(menuOptions[2].getAttribute('aria-selected')).toBe('false');
      expect(menuOptions[2].classList.contains('Mui-selected')).toBe(false);
    });

    it('renders an empty listbox without errors when options is empty', () => {
      renderSelect({ value: '', options: [] });

      openMenu();

      const listbox = document.body.querySelector('[role="listbox"]');
      expect(listbox).not.toBeNull();
      expect(getMenuOptions()).toHaveLength(0);
    });

    it('renders an empty native input value when value is an empty string', () => {
      renderSelect({ value: '' });

      expect(getNativeInput().value).toBe('');
    });
  });

  describe('disabled state', () => {
    it('marks the select root, trigger, and native input as disabled when disabled is true', () => {
      renderSelect({ disabled: true });

      expect(getSelectRoot().classList.contains('Mui-disabled')).toBe(true);
      expect(getSelectTrigger().getAttribute('aria-disabled')).toBe('true');
      expect(getNativeInput().disabled).toBe(true);
    });

    it('prevents opening the options listbox when disabled is true', () => {
      renderSelect({ disabled: true });

      openMenu();

      expect(document.body.querySelector('[role="listbox"]')).toBeNull();
      expect(getMenuOptions()).toHaveLength(0);
    });

    it('leaves the select interactive when disabled is false', () => {
      renderSelect({ disabled: false });

      expect(getSelectRoot().classList.contains('Mui-disabled')).toBe(false);
      expect(getSelectTrigger().getAttribute('aria-disabled')).toBeNull();
      expect(getNativeInput().disabled).toBe(false);

      openMenu();
      expect(getMenuOptions()).toHaveLength(3);
    });
  });

  describe('callbacks and interactions', () => {
    it('invokes onChange with event and selected value data when a different option is clicked', () => {
      renderSelect({ value: '50' });
      openMenu();

      act(() => {
        getMenuOptions()[2].click();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      const [eventArg, dataArg] = mockOnChange.mock.calls[0];
      expect(eventArg).toEqual(
        expect.objectContaining({
          target: expect.objectContaining({ value: '200' })
        })
      );
      expect(dataArg).toEqual({ value: '200' });
    });

    it('does not invoke onChange when clicking the already selected option', () => {
      renderSelect({ value: '100' });
      openMenu();

      act(() => {
        getMenuOptions()[1].click();
      });

      expect(mockOnChange).not.toHaveBeenCalled();
    });

    it('does not throw when an option is selected and onChange is omitted', () => {
      renderSelect({ value: '50', onChange: undefined });
      openMenu();

      expect(() => {
        act(() => {
          getMenuOptions()[1].click();
        });
      }).not.toThrow();
    });

    it('invokes onFocus with event and current value prop when the select receives focus', () => {
      renderSelect({ value: '100' });

      act(() => {
        getSelectTrigger().focus();
      });

      expect(mockOnFocus).toHaveBeenCalledTimes(1);
      expect(mockOnFocus).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'focus' }),
        { value: '100' }
      );
    });

    it('passes the updated value prop to onFocus after a re-render', () => {
      renderSelect({ value: '50' });
      renderSelect({ value: '200' });

      act(() => {
        getSelectTrigger().focus();
      });

      expect(mockOnFocus).toHaveBeenCalledTimes(1);
      expect(mockOnFocus).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'focus' }),
        { value: '200' }
      );
    });

    it('does not throw when focused and onFocus is omitted', () => {
      renderSelect({ value: '50', onFocus: undefined });

      expect(() => {
        act(() => {
          getSelectTrigger().focus();
        });
      }).not.toThrow();
    });

    it('invokes onBlur with event and target value when the select loses focus', () => {
      renderSelect({ value: '100' });

      const trigger = getSelectTrigger();
      act(() => {
        trigger.focus();
      });
      act(() => {
        trigger.blur();
      });

      expect(mockOnBlur).toHaveBeenCalledTimes(1);
      expect(mockOnBlur).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'blur',
          target: expect.objectContaining({ value: '100' })
        }),
        { value: '100' }
      );
    });

    it('does not throw when blurred and onBlur is omitted', () => {
      renderSelect({ value: '50', onBlur: undefined });

      const trigger = getSelectTrigger();
      act(() => {
        trigger.focus();
      });

      expect(() => {
        act(() => {
          trigger.blur();
        });
      }).not.toThrow();
    });
  });
});
