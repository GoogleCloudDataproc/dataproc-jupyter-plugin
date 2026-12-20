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
import { Dropdown } from './MuiWrappedDropdown';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_OPTIONS = ['alpha-cluster', 'beta-cluster', 'gamma-cluster'];

describe('MuiWrappedDropdown (Dropdown)', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockOnChange: jest.Mock;

  const getAutocompleteRoot = (): HTMLElement => {
    const rootEl = container.querySelector('.MuiAutocomplete-root');
    expect(rootEl).not.toBeNull();
    return rootEl as HTMLElement;
  };

  const getInput = (): HTMLInputElement => {
    const input = container.querySelector('input[role="combobox"]');
    expect(input).not.toBeNull();
    return input as HTMLInputElement;
  };

  const getOptions = (): HTMLElement[] =>
    Array.from(document.body.querySelectorAll('[role="option"]'));

  const getOptionTexts = (): string[] =>
    getOptions().map(option => option.textContent ?? '');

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

  const openDropdown = () => {
    const openButton = container.querySelector(
      'button[aria-label="Open"]'
    ) as HTMLButtonElement | null;
    expect(openButton).not.toBeNull();
    act(() => {
      openButton?.click();
    });
  };

  const typeIntoInput = (value: string) => {
    const input = getInput();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    act(() => {
      input.focus();
      nativeSetter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  const renderDropdown = (
    props: Partial<React.ComponentProps<typeof Dropdown>> = {}
  ) => {
    const mergedProps: React.ComponentProps<typeof Dropdown> = {
      value: null,
      options: DEFAULT_OPTIONS,
      onChange: mockOnChange,
      ...props
    };

    act(() => {
      root?.render(<Dropdown {...mergedProps} />);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockOnChange = jest.fn();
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
    it('renders a combobox input inside an Autocomplete with placeholder "Search..."', () => {
      renderDropdown();

      const input = getInput();
      expect(getAutocompleteRoot().contains(input)).toBe(true);
      expect(input.placeholder).toBe('Search...');
    });

    it('defines styled padding of 0 for descendant .MuiInputBase-root elements', () => {
      renderDropdown();

      const rootClasses = Array.from(getAutocompleteRoot().classList);
      const cssRules = getInjectedCssRules();
      const matchingRule = cssRules.find(
        rule =>
          rootClasses.some(cls =>
            rule.includes(`.${cls} .MuiInputBase-root`)
          ) && /padding:\s*0(?:px)?;/.test(rule)
      );
      expect(matchingRule).toBeDefined();
    });

    it('defines styled borderStyle of none for descendant .MuiOutlinedInput-notchedOutline elements', () => {
      renderDropdown();

      const notchedOutline = container.querySelector(
        '.MuiOutlinedInput-notchedOutline'
      ) as HTMLElement | null;
      expect(notchedOutline).not.toBeNull();
      const rootClasses = Array.from(getAutocompleteRoot().classList);
      const cssRules = getInjectedCssRules();
      const matchingRule = cssRules.find(
        rule =>
          rootClasses.some(cls =>
            rule.includes(`.${cls} .MuiOutlinedInput-notchedOutline`)
          ) && /border-style:\s*none/.test(rule)
      );
      expect(matchingRule).toBeDefined();
    });

    it('merges a custom className onto the Autocomplete root element', () => {
      renderDropdown({ className: 'custom-wrapped-dropdown' });

      const autocompleteRoot = getAutocompleteRoot();
      expect(
        autocompleteRoot.classList.contains('custom-wrapped-dropdown')
      ).toBe(true);
    });

    it('displays the provided controlled value in the combobox input', () => {
      renderDropdown({ value: 'beta-cluster' });

      expect(getInput().value).toBe('beta-cluster');
    });

    it('displays an empty input when value is null', () => {
      renderDropdown({ value: null });

      expect(getInput().value).toBe('');
    });

    it('updates the displayed input value when value prop changes on re-render', () => {
      renderDropdown({ value: 'alpha-cluster' });
      expect(getInput().value).toBe('alpha-cluster');

      renderDropdown({ value: 'gamma-cluster' });

      expect(getInput().value).toBe('gamma-cluster');
    });

    it('does not forward the disabled prop to the underlying Autocomplete', () => {
      renderDropdown({ disabled: true });

      expect(getInput().disabled).toBe(false);
    });

    it('does not forward the noOptionsText prop to the underlying Autocomplete', () => {
      renderDropdown({ options: [], noOptionsText: 'Custom empty state' });
      openDropdown();

      const noOptionsEl = document.body.querySelector(
        '.MuiAutocomplete-noOptions'
      );
      expect(noOptionsEl?.textContent).toBe('No options');
    });
  });

  describe('options display and filtering', () => {
    it('renders all provided options when the dropdown is opened', () => {
      renderDropdown();

      openDropdown();

      expect(getOptionTexts()).toEqual(DEFAULT_OPTIONS);
    });

    it('marks the currently selected option with aria-selected="true"', () => {
      renderDropdown({ value: 'beta-cluster' });

      openDropdown();

      const options = getOptions();
      expect(options[0].getAttribute('aria-selected')).toBe('false');
      expect(options[1].getAttribute('aria-selected')).toBe('true');
      expect(options[2].getAttribute('aria-selected')).toBe('false');
    });

    it('renders the default "No options" message when options is empty', () => {
      renderDropdown({ options: [] });

      openDropdown();

      expect(getOptions()).toHaveLength(0);
      const noOptionsEl = document.body.querySelector(
        '.MuiAutocomplete-noOptions'
      );
      expect(noOptionsEl?.textContent).toBe('No options');
    });

    it('filters visible options based on typed search input', () => {
      renderDropdown();

      typeIntoInput('gam');

      expect(getOptionTexts()).toEqual(['gamma-cluster']);
    });

    it('displays "No options" when typed input matches none of the options', () => {
      renderDropdown();

      typeIntoInput('nonexistent');

      expect(getOptions()).toHaveLength(0);
      expect(
        document.body.querySelector('.MuiAutocomplete-noOptions')?.textContent
      ).toBe('No options');
    });

    it('updates available options when the options prop changes on re-render', () => {
      renderDropdown({ options: ['old-option'] });
      renderDropdown({ options: ['new-option-1', 'new-option-2'] });

      openDropdown();

      expect(getOptionTexts()).toEqual(['new-option-1', 'new-option-2']);
    });
  });

  describe('selection, clearing, and callbacks', () => {
    it('invokes onChange with the selected option and selectOption reason when an option is clicked', () => {
      renderDropdown();
      openDropdown();

      act(() => {
        getOptions()[1].click();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(
        expect.anything(),
        'beta-cluster',
        'selectOption',
        { option: 'beta-cluster' }
      );
    });

    it('invokes onChange with null and clear reason when the clear button is clicked', () => {
      renderDropdown({ value: 'alpha-cluster' });

      const clearButton = container.querySelector(
        'button[aria-label="Clear"]'
      ) as HTMLButtonElement | null;
      expect(clearButton).not.toBeNull();

      act(() => {
        clearButton?.click();
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(
        expect.anything(),
        null,
        'clear',
        undefined
      );
    });

    it('invokes onChange when an option is selected using keyboard navigation', () => {
      renderDropdown();
      const input = getInput();

      act(() => {
        input.focus();
        input.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
        );
      });
      act(() => {
        input.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
        );
      });
      act(() => {
        input.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(
        expect.anything(),
        'alpha-cluster',
        'selectOption',
        { option: 'alpha-cluster' }
      );
    });

    it('uses the latest onChange callback after re-render', () => {
      const nextOnChange = jest.fn();
      renderDropdown({ onChange: mockOnChange });
      renderDropdown({ onChange: nextOnChange });
      openDropdown();

      act(() => {
        getOptions()[2].click();
      });

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(nextOnChange).toHaveBeenCalledTimes(1);
      expect(nextOnChange).toHaveBeenCalledWith(
        expect.anything(),
        'gamma-cluster',
        'selectOption',
        { option: 'gamma-cluster' }
      );
    });

    it('does not throw when an option is clicked and onChange is omitted', () => {
      renderDropdown({ onChange: undefined });
      openDropdown();

      expect(() => {
        act(() => {
          getOptions()[0].click();
        });
      }).not.toThrow();
    });
  });
});
