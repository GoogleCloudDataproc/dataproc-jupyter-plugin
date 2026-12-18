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
import type { ReactTagsInputProps } from 'react-tagsinput';
import { TagsInput } from './MuiWrappedTagsInput';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

interface IMockMuiChipsInputProps {
  className?: string;
  onChange?: (tags: string[]) => void;
  addOnBlur?: boolean;
  value?: string[];
  placeholder?: string;
  [key: string]: unknown;
}

const mockMuiChipsInput = jest.fn<
  React.ReactElement,
  [IMockMuiChipsInputProps]
>();

// Mock mui-chips-input because it ships ESM-only output excluded from Jest transforms.
jest.mock('mui-chips-input', () => ({
  MuiChipsInput: (props: IMockMuiChipsInputProps) => mockMuiChipsInput(props)
}));

describe('MuiWrappedTagsInput (TagsInput)', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let mockOnChange: jest.Mock;

  const getLastChipsInputProps = (): IMockMuiChipsInputProps => {
    const calls = mockMuiChipsInput.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1][0];
  };

  const getChipsInputElement = (): HTMLDivElement => {
    const element = container.querySelector('[data-testid="mui-chips-input"]');
    expect(element).not.toBeNull();
    return element as HTMLDivElement;
  };

  const renderTagsInput = (
    props: Partial<ReactTagsInputProps<string>> = {}
  ) => {
    const mergedProps: ReactTagsInputProps<string> = {
      value: ['tag-one', 'tag-two'],
      onChange: mockOnChange,
      ...props
    };

    act(() => {
      root?.render(<TagsInput {...mergedProps} />);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockOnChange = jest.fn();
    mockMuiChipsInput.mockImplementation((props: IMockMuiChipsInputProps) => (
      <div
        data-testid="mui-chips-input"
        className={props.className}
        data-placeholder={props.placeholder ?? ''}
        data-add-on-blur={String(props.addOnBlur)}
      >
        {(props.value ?? []).map((tag, index) => (
          <span key={`${tag}-${index}`} data-testid="chip-item">
            {tag}
          </span>
        ))}
      </div>
    ));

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

  describe('rendering and styling', () => {
    it('renders the underlying MuiChipsInput component', () => {
      renderTagsInput();

      expect(mockMuiChipsInput).toHaveBeenCalledTimes(1);
      expect(
        container.querySelector('[data-testid="mui-chips-input"]')
      ).not.toBeNull();
    });

    it('applies the styled marginTop of 10px to the rendered root element', () => {
      renderTagsInput();

      const element = getChipsInputElement();
      expect(element.className).not.toBe('');
      expect(window.getComputedStyle(element).marginTop).toBe('10px');
    });

    it('merges a custom className with the styled className on MuiChipsInput', () => {
      renderTagsInput({ className: 'custom-tags-input' });

      const element = getChipsInputElement();
      const receivedProps = getLastChipsInputProps();
      expect(element.classList.contains('custom-tags-input')).toBe(true);
      expect(receivedProps.className).toContain('custom-tags-input');
      expect(window.getComputedStyle(element).marginTop).toBe('10px');
    });

    it('forwards only the supported wrapper props and omits unsupported ReactTagsInputProps', () => {
      renderTagsInput({
        className: 'custom-tags',
        value: ['alpha'],
        addOnBlur: true,
        inputProps: {
          placeholder: 'Add tag',
          name: 'tags-field',
          maxLength: 20
        },
        disabled: true,
        onlyUnique: true,
        maxTags: 5,
        addKeys: [13, 9]
      });

      const receivedProps = getLastChipsInputProps();
      expect(Object.keys(receivedProps).sort()).toEqual([
        'addOnBlur',
        'className',
        'onChange',
        'placeholder',
        'value'
      ]);
      expect(receivedProps.disabled).toBeUndefined();
      expect(receivedProps.onlyUnique).toBeUndefined();
      expect(receivedProps.maxTags).toBeUndefined();
      expect(receivedProps.addKeys).toBeUndefined();
      expect(receivedProps.inputProps).toBeUndefined();
    });
  });

  describe('value and placeholder forwarding', () => {
    it('forwards the provided tags array as value to MuiChipsInput', () => {
      const tags = ['spark', 'dataproc', 'jupyter'];
      renderTagsInput({ value: tags });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.value).toBe(tags);
      const renderedChips = Array.from(
        container.querySelectorAll('[data-testid="chip-item"]')
      ).map(el => el.textContent);
      expect(renderedChips).toEqual(tags);
    });

    it('forwards an empty tags array when value is empty', () => {
      const emptyTags: string[] = [];
      renderTagsInput({ value: emptyTags });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.value).toBe(emptyTags);
      expect(
        container.querySelectorAll('[data-testid="chip-item"]')
      ).toHaveLength(0);
    });

    it('forwards inputProps.placeholder as placeholder to MuiChipsInput', () => {
      renderTagsInput({
        inputProps: { placeholder: 'Enter network tags' }
      });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.placeholder).toBe('Enter network tags');
      expect(getChipsInputElement().getAttribute('data-placeholder')).toBe(
        'Enter network tags'
      );
    });

    it('passes undefined placeholder when inputProps is omitted', () => {
      renderTagsInput({ inputProps: undefined });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.placeholder).toBeUndefined();
    });

    it('passes undefined placeholder when inputProps does not define placeholder', () => {
      renderTagsInput({ inputProps: { id: 'tags-input' } });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.placeholder).toBeUndefined();
    });

    it('forwards updated value prop on re-render', () => {
      renderTagsInput({ value: ['initial'] });

      renderTagsInput({ value: ['initial', 'added'] });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.value).toEqual(['initial', 'added']);
      const renderedChips = Array.from(
        container.querySelectorAll('[data-testid="chip-item"]')
      ).map(el => el.textContent);
      expect(renderedChips).toEqual(['initial', 'added']);
    });

    it('forwards updated placeholder prop on re-render', () => {
      renderTagsInput({ inputProps: { placeholder: 'Initial placeholder' } });

      renderTagsInput({ inputProps: { placeholder: 'Updated placeholder' } });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.placeholder).toBe('Updated placeholder');
      expect(getChipsInputElement().getAttribute('data-placeholder')).toBe(
        'Updated placeholder'
      );
    });
  });

  describe('addOnBlur coercion', () => {
    it('forwards addOnBlur as true when addOnBlur prop is true', () => {
      renderTagsInput({ addOnBlur: true });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.addOnBlur).toBe(true);
      expect(getChipsInputElement().getAttribute('data-add-on-blur')).toBe(
        'true'
      );
    });

    it('forwards addOnBlur as false when addOnBlur prop is false', () => {
      renderTagsInput({ addOnBlur: false });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.addOnBlur).toBe(false);
      expect(getChipsInputElement().getAttribute('data-add-on-blur')).toBe(
        'false'
      );
    });

    it('coerces omitted addOnBlur to boolean false', () => {
      renderTagsInput({ addOnBlur: undefined });

      const receivedProps = getLastChipsInputProps();
      expect(receivedProps.addOnBlur).toBe(false);
    });

    it('updates addOnBlur when toggled on re-render', () => {
      renderTagsInput({ addOnBlur: false });
      expect(getLastChipsInputProps().addOnBlur).toBe(false);

      renderTagsInput({ addOnBlur: true });
      expect(getLastChipsInputProps().addOnBlur).toBe(true);
    });
  });

  describe('onChange handling', () => {
    it('invokes onChange with the updated tags array and empty changed and changedIndexes arrays', () => {
      renderTagsInput({ value: ['tag-one'] });

      const updatedTags = ['tag-one', 'tag-two'];
      act(() => {
        getLastChipsInputProps().onChange?.(updatedTags);
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(updatedTags, [], []);
    });

    it('forwards an empty tags array when all tags are cleared', () => {
      renderTagsInput({ value: ['tag-one'] });

      act(() => {
        getLastChipsInputProps().onChange?.([]);
      });

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith([], [], []);
    });

    it('invokes onChange on each subsequent update with the corresponding tags array', () => {
      renderTagsInput({ value: [] });

      act(() => {
        getLastChipsInputProps().onChange?.(['first']);
        getLastChipsInputProps().onChange?.(['first', 'second']);
      });

      expect(mockOnChange).toHaveBeenCalledTimes(2);
      expect(mockOnChange).toHaveBeenNthCalledWith(1, ['first'], [], []);
      expect(mockOnChange).toHaveBeenNthCalledWith(
        2,
        ['first', 'second'],
        [],
        []
      );
    });

    it('uses the latest onChange callback after re-render', () => {
      const nextOnChange = jest.fn();
      renderTagsInput({ onChange: mockOnChange });
      renderTagsInput({ onChange: nextOnChange });

      act(() => {
        getLastChipsInputProps().onChange?.(['rebound-tag']);
      });

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(nextOnChange).toHaveBeenCalledTimes(1);
      expect(nextOnChange).toHaveBeenCalledWith(['rebound-tag'], [], []);
    });
  });
});
