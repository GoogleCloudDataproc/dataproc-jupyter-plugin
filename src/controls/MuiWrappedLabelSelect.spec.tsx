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
import { Select } from './MuiWrappedLabelSelect';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const LABEL_ID = 'demo-multiple-name-label';

const DEFAULT_OPTIONS: DropdownItemProps[] = [
  { key: 'us-central1', value: 'us-central1', text: 'us-central1 (Iowa)' },
  { key: 'us-east1', value: 'us-east1', text: 'us-east1 (South Carolina)' },
  { key: 'europe-west1', value: 'europe-west1', text: 'europe-west1 (Belgium)' }
];

describe('MuiWrappedLabelSelect (Select)', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockOnChange: jest.Mock;
  let mockOnFocus: jest.Mock;
  let mockOnBlur: jest.Mock;

  const getFormControl = (): HTMLElement => {
    const formControl = container.querySelector('.MuiFormControl-root');
    expect(formControl).not.toBeNull();
    return formControl as HTMLElement;
  };

  const getInputLabel = (): HTMLLabelElement => {
    const label = container.querySelector(`label#${LABEL_ID}`);
    expect(label).not.toBeNull();
    return label as HTMLLabelElement;
  };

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
      Label: 'Region',
      value: 'us-central1',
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

    // Suppress the known React missing-key warning from MuiWrappedLabelSelect's unkeyed options.map.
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

  describe('FormControl, InputLabel, and accessibility linkage', () => {
    it('renders a full-width FormControl wrapper around InputLabel and MuiSelect', () => {
      renderSelect();

      const formControl = getFormControl();
      expect(formControl.style.width).toBe('100%');
      expect(formControl.contains(getInputLabel())).toBe(true);
      expect(formControl.contains(getSelectRoot())).toBe(true);
    });

    it('renders an InputLabel with id "demo-multiple-name-label" displaying the Label prop', () => {
      renderSelect({ Label: 'Compute Region' });

      const label = getInputLabel();
      expect(label.id).toBe(LABEL_ID);
      expect(label.textContent).toBe('Compute Region');
    });

    it('links the select trigger to InputLabel via aria-labelledby referencing demo-multiple-name-label', () => {
      renderSelect({ Label: 'Compute Region' });

      const labelledBy = getSelectTrigger().getAttribute('aria-labelledby');
      expect(labelledBy).not.toBeNull();
      expect(labelledBy?.split(/\s+/)).toContain(LABEL_ID);
    });

    it('forwards the Label prop to the outlined fieldset legend', () => {
      renderSelect({ Label: 'Compute Region' });

      const legend = container.querySelector(
        '.MuiOutlinedInput-notchedOutline legend'
      );
      expect(legend).not.toBeNull();
      expect(legend?.textContent).toBe('Compute Region');
    });

    it('renders empty InputLabel text and a zero-width space legend placeholder when Label is omitted', () => {
      renderSelect({ Label: undefined });

      expect(getInputLabel().textContent).toBe('');
      const legendSpan = container.querySelector(
        '.MuiOutlinedInput-notchedOutline legend span.notranslate'
      );
      expect(legendSpan).not.toBeNull();
      expect(legendSpan?.textContent).toBe('\u200B');
    });

    it('updates InputLabel text and fieldset legend when Label prop changes on re-render', () => {
      renderSelect({ Label: 'Region' });
      renderSelect({ Label: 'Zone' });

      expect(getInputLabel().textContent).toBe('Zone');
      expect(
        container.querySelector('.MuiOutlinedInput-notchedOutline legend')
          ?.textContent
      ).toBe('Zone');
    });
  });

  describe('rendering, styling, and options', () => {
    it('renders the select trigger displaying the text of the selected option', () => {
      renderSelect({ value: 'us-east1' });

      const trigger = getSelectTrigger();
      expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
      expect(trigger.textContent).toBe('us-east1 (South Carolina)');
    });

    it('sets the underlying native input value to the provided value prop', () => {
      renderSelect({ value: 'europe-west1' });

      expect(getNativeInput().value).toBe('europe-west1');
    });

    it('updates displayed text and native input value when value prop changes on re-render', () => {
      renderSelect({ value: 'us-central1' });
      expect(getSelectTrigger().textContent).toBe('us-central1 (Iowa)');

      renderSelect({ value: 'europe-west1' });

      expect(getSelectTrigger().textContent).toBe('europe-west1 (Belgium)');
      expect(getNativeInput().value).toBe('europe-west1');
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

    it('merges a custom className onto the select root rather than FormControl while preserving styled rules', () => {
      renderSelect({ className: 'region-label-select' });

      const selectRoot = getSelectRoot();
      expect(selectRoot.classList.contains('region-label-select')).toBe(true);
      expect(getFormControl().classList.contains('region-label-select')).toBe(
        false
      );
      expect(window.getComputedStyle(selectRoot).marginTop).toBe('10px');
    });

    it('renders all provided options with matching text and data-value attributes when opened', () => {
      renderSelect({ value: 'us-central1' });

      openMenu();

      const menuOptions = getMenuOptions();
      expect(menuOptions).toHaveLength(3);
      expect(
        menuOptions.map(option => ({
          value: option.getAttribute('data-value'),
          text: option.textContent
        }))
      ).toEqual([
        { value: 'us-central1', text: 'us-central1 (Iowa)' },
        { value: 'us-east1', text: 'us-east1 (South Carolina)' },
        { value: 'europe-west1', text: 'europe-west1 (Belgium)' }
      ]);
    });

    it('marks the currently selected option with aria-selected and Mui-selected class', () => {
      renderSelect({ value: 'us-east1' });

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
      renderSelect({ value: 'us-central1' });
      openMenu();

      act(() => {
        getMenuOptions()[2].click();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      const [eventArg, dataArg] = mockOnChange.mock.calls[0];
      expect(eventArg).toEqual(
        expect.objectContaining({
          target: expect.objectContaining({ value: 'europe-west1' })
        })
      );
      expect(dataArg).toEqual({ value: 'europe-west1' });
    });

    it('does not invoke onChange when clicking the already selected option', () => {
      renderSelect({ value: 'us-east1' });
      openMenu();

      act(() => {
        getMenuOptions()[1].click();
      });

      expect(mockOnChange).not.toHaveBeenCalled();
    });

    it('does not throw when an option is selected and onChange is omitted', () => {
      renderSelect({ value: 'us-central1', onChange: undefined });
      openMenu();

      expect(() => {
        act(() => {
          getMenuOptions()[1].click();
        });
      }).not.toThrow();
    });

    it('invokes onFocus with event and current value prop when the select receives focus', () => {
      renderSelect({ value: 'us-east1' });

      act(() => {
        getSelectTrigger().focus();
      });

      expect(mockOnFocus).toHaveBeenCalledTimes(1);
      expect(mockOnFocus).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'focus' }),
        { value: 'us-east1' }
      );
    });

    it('passes the updated value prop to onFocus after a re-render', () => {
      renderSelect({ value: 'us-central1' });
      renderSelect({ value: 'europe-west1' });

      act(() => {
        getSelectTrigger().focus();
      });

      expect(mockOnFocus).toHaveBeenCalledTimes(1);
      expect(mockOnFocus).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'focus' }),
        { value: 'europe-west1' }
      );
    });

    it('does not throw when focused and onFocus is omitted', () => {
      renderSelect({ value: 'us-central1', onFocus: undefined });

      expect(() => {
        act(() => {
          getSelectTrigger().focus();
        });
      }).not.toThrow();
    });

    it('invokes onBlur with event and target value when the select loses focus', () => {
      renderSelect({ value: 'us-east1' });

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
          target: expect.objectContaining({ value: 'us-east1' })
        }),
        { value: 'us-east1' }
      );
    });

    it('does not throw when blurred and onBlur is omitted', () => {
      renderSelect({ value: 'us-central1', onBlur: undefined });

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
