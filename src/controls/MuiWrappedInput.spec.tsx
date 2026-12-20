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
import type { InputProps } from 'semantic-ui-react';
import { Input } from './MuiWrappedInput';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('MuiWrappedInput (Input)', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockOnChange: jest.Mock;
  let mockOnBlur: jest.Mock;

  const getTextFieldRoot = (): HTMLElement => {
    const rootEl = container.querySelector('.MuiTextField-root');
    expect(rootEl).not.toBeNull();
    return rootEl as HTMLElement;
  };

  const getInputBaseRoot = (): HTMLElement => {
    const inputBase = container.querySelector('.MuiInputBase-root');
    expect(inputBase).not.toBeNull();
    return inputBase as HTMLElement;
  };

  const getInputElement = (): HTMLInputElement => {
    const input = container.querySelector('input.MuiInputBase-input');
    expect(input).not.toBeNull();
    return input as HTMLInputElement;
  };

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

  const changeInputValue = (nextValue: string) => {
    const input = getInputElement();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    act(() => {
      nativeSetter?.call(input, nextValue);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  const renderInput = (props: Partial<InputProps> = {}) => {
    const mergedProps: InputProps = {
      onChange: mockOnChange,
      onBlur: mockOnBlur,
      ...props
    };

    act(() => {
      root?.render(<Input {...mergedProps} />);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockOnChange = jest.fn();
    mockOnBlur = jest.fn();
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
    it('renders a MUI TextField containing an HTML text input', () => {
      renderInput();

      const input = getInputElement();
      expect(getTextFieldRoot().contains(input)).toBe(true);
      expect(input.type).toBe('text');
    });

    it('applies the styled marginTop of 10px to the TextField root element', () => {
      renderInput();

      expect(window.getComputedStyle(getTextFieldRoot()).marginTop).toBe(
        '10px'
      );
    });

    it('defines the styled padding of 9.5px 14px for descendant .MuiInputBase-input elements', () => {
      renderInput();

      const rootClasses = Array.from(getTextFieldRoot().classList);
      const cssRules = getInjectedCssRules();
      const matchingRule = cssRules.find(
        rule =>
          rootClasses.some(cls =>
            rule.includes(`.${cls} .MuiInputBase-input`)
          ) && /padding:\s*9\.5px 14px/.test(rule)
      );
      expect(matchingRule).toBeDefined();
    });

    it('merges a custom className onto the TextField root while preserving styled rules', () => {
      renderInput({ className: 'create-batch-style' });

      const textFieldRoot = getTextFieldRoot();
      expect(textFieldRoot.classList.contains('create-batch-style')).toBe(true);
      expect(window.getComputedStyle(textFieldRoot).marginTop).toBe('10px');
    });

    it('forwards the controlled value prop to the input element', () => {
      renderInput({ value: 'batch-id-001' });

      expect(getInputElement().value).toBe('batch-id-001');
    });

    it('updates the input value when the controlled value prop changes on re-render', () => {
      renderInput({ value: 'initial-value' });
      expect(getInputElement().value).toBe('initial-value');

      renderInput({ value: 'updated-value' });

      expect(getInputElement().value).toBe('updated-value');
    });

    it('renders an empty string when value is empty', () => {
      renderInput({ value: '' });

      expect(getInputElement().value).toBe('');
    });

    it('forwards defaultValue for uncontrolled usage and allows local input updates', () => {
      renderInput({ defaultValue: 'default-cluster' });

      const input = getInputElement();
      expect(input.value).toBe('default-cluster');

      changeInputValue('edited-cluster');

      expect(input.value).toBe('edited-cluster');
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(expect.anything(), {
        value: 'edited-cluster'
      });
    });

    it('forwards the placeholder prop to the input element', () => {
      renderInput({ placeholder: 'Enter batch ID' });

      expect(getInputElement().placeholder).toBe('Enter batch ID');
    });

    it('forwards the Label prop to render an associated label and outlined legend', () => {
      renderInput({ Label: 'Batch ID*' });

      const input = getInputElement();
      const label = container.querySelector('label');
      const legend = container.querySelector(
        '.MuiOutlinedInput-notchedOutline legend'
      );

      expect(label).not.toBeNull();
      expect(label?.textContent).toBe('Batch ID*');
      expect(label?.getAttribute('for')).toBe(input.id);
      expect(legend?.textContent).toBe('Batch ID*');
    });

    it('omits the label element when Label is not provided', () => {
      renderInput({ Label: undefined });

      expect(container.querySelector('label')).toBeNull();
    });

    it('does not forward unsupported InputProps such as readOnly, type, or error', () => {
      renderInput({
        value: 'test',
        readOnly: true,
        type: 'number',
        error: true
      });

      const input = getInputElement();
      expect(input.readOnly).toBe(false);
      expect(input.type).toBe('text');
      expect(getInputBaseRoot().classList.contains('Mui-error')).toBe(false);
    });
  });

  describe('disabled state', () => {
    it('marks the input and input root as disabled when disabled is true', () => {
      renderInput({ disabled: true, value: 'us-central1' });

      expect(getInputElement().disabled).toBe(true);
      expect(getInputBaseRoot().classList.contains('Mui-disabled')).toBe(true);
    });

    it('keeps the input enabled when disabled is false', () => {
      renderInput({ disabled: false, value: 'us-central1' });

      expect(getInputElement().disabled).toBe(false);
      expect(getInputBaseRoot().classList.contains('Mui-disabled')).toBe(false);
    });

    it('keeps the input enabled by default when disabled is omitted', () => {
      renderInput({ disabled: undefined, value: 'us-central1' });

      expect(getInputElement().disabled).toBe(false);
      expect(getInputBaseRoot().classList.contains('Mui-disabled')).toBe(false);
    });
  });

  describe('callbacks and interactions', () => {
    it('invokes onChange with the change event and data object containing the new value', () => {
      let observedTargetValue: string | undefined;
      mockOnChange.mockImplementation(
        (e: React.ChangeEvent<HTMLInputElement>) => {
          observedTargetValue = e.target.value;
        }
      );
      renderInput({ value: '' });

      changeInputValue('my-dataproc-job');

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      const [eventArg, dataArg] = mockOnChange.mock.calls[0];
      expect(eventArg.type).toBe('change');
      expect(eventArg.target).toBe(getInputElement());
      expect(observedTargetValue).toBe('my-dataproc-job');
      expect(dataArg).toEqual({ value: 'my-dataproc-job' });
    });

    it('invokes onChange with an empty string value when the input is cleared', () => {
      let observedTargetValue: string | undefined;
      mockOnChange.mockImplementation(
        (e: React.ChangeEvent<HTMLInputElement>) => {
          observedTargetValue = e.target.value;
        }
      );
      renderInput({ value: 'existing-value' });

      changeInputValue('');

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      const [eventArg, dataArg] = mockOnChange.mock.calls[0];
      expect(eventArg.type).toBe('change');
      expect(eventArg.target).toBe(getInputElement());
      expect(observedTargetValue).toBe('');
      expect(dataArg).toEqual({ value: '' });
    });

    it('invokes onChange for each consecutive edit with the corresponding value', () => {
      renderInput({ defaultValue: '' });

      changeInputValue('first');
      changeInputValue('first-second');

      expect(mockOnChange).toHaveBeenCalledTimes(2);
      expect(mockOnChange).toHaveBeenNthCalledWith(1, expect.anything(), {
        value: 'first'
      });
      expect(mockOnChange).toHaveBeenNthCalledWith(2, expect.anything(), {
        value: 'first-second'
      });
    });

    it('uses the latest onChange callback after re-render', () => {
      const nextOnChange = jest.fn();
      renderInput({ value: '', onChange: mockOnChange });
      renderInput({ value: '', onChange: nextOnChange });

      changeInputValue('updated');

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(nextOnChange).toHaveBeenCalledTimes(1);
      expect(nextOnChange).toHaveBeenCalledWith(expect.anything(), {
        value: 'updated'
      });
    });

    it('does not throw when input changes and onChange is omitted', () => {
      renderInput({ defaultValue: 'initial', onChange: undefined });

      expect(() => {
        changeInputValue('updated');
      }).not.toThrow();
    });

    it('invokes onBlur directly with the focus event when the input loses focus', () => {
      renderInput({ value: 'batch-1' });

      const input = getInputElement();
      act(() => {
        input.focus();
      });
      act(() => {
        input.blur();
      });

      expect(mockOnBlur).toHaveBeenCalledTimes(1);
      expect(mockOnBlur.mock.calls[0]).toHaveLength(1);
      const [blurEvent] = mockOnBlur.mock.calls[0];
      expect(blurEvent.type).toBe('blur');
      expect(blurEvent.target).toBe(input);
    });

    it('does not throw when blurred and onBlur is omitted', () => {
      renderInput({ value: 'batch-1', onBlur: undefined });

      const input = getInputElement();
      act(() => {
        input.focus();
      });

      expect(() => {
        act(() => {
          input.blur();
        });
      }).not.toThrow();
    });
  });
});
