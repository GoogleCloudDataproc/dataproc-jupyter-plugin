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

jest.mock('@jupyterlab/ui-components', () => ({
  LabIcon: class MockLabIcon {
    name: string;
    react: React.FC<{ tag?: string; className?: string }>;
    constructor({ name }: { name: string; svgstr: string }) {
      this.name = name;
      this.react = ({ className }) => (
        <div data-icon={name} className={className} />
      );
    }
  }
}));

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import ImportErrorPopup from './importErrorPopup';

describe('ImportErrorPopup', () => {
  let container: HTMLDivElement;
  let root: Root;

  const sampleErrors = [
    {
      filename: '/home/airflow/gcs/dags/dag_alphaJob.py',
      timestamp: '2026-03-15T14:30:45Z',
      stack_trace: 'SyntaxError: invalid syntax on line 10'
    },
    {
      filename: '/home/airflow/gcs/dags/dag_betaJob.py',
      timestamp: '2026-03-16T08:05:09Z',
      stack_trace: 'ImportError: No module named foo'
    }
  ] as unknown as string[];

  const getButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(document.body.querySelectorAll('button')).find(
      btn => btn.textContent === label
    );

  const expectedFormattedDate = (timestamp: string): string => {
    const dateObj = new Date(timestamp);
    const formattedDate = dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const formattedTime = dateObj.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    return `${formattedDate}, ${formattedTime}`;
  };

  beforeEach(() => {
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

  it('does not render dialog when importErrorPopupOpen is false', () => {
    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={sampleErrors}
          importErrorEntries={2}
          importErrorPopupOpen={false}
          onClose={jest.fn()}
          onDelete={jest.fn()}
        />
      );
    });

    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders empty state dialog when importErrorData is empty and handles Close', () => {
    const onClose = jest.fn();

    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={[]}
          importErrorEntries={0}
          importErrorPopupOpen={true}
          onClose={onClose}
          onDelete={jest.fn()}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('No Import Errors');

    act(() => {
      getButton('Close')?.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders schedule error count, filenames, and formatted timestamps', () => {
    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={sampleErrors}
          importErrorEntries={2}
          importErrorPopupOpen={true}
          onClose={jest.fn()}
          onDelete={jest.fn()}
        />
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Schedule Errors (2)');

    const filenames = Array.from(document.body.querySelectorAll('.filename'));
    expect(filenames.map(el => el.textContent)).toEqual([
      'dag_alphaJob.py',
      'dag_betaJob.py'
    ]);

    const timestamps = Array.from(document.body.querySelectorAll('.timestamp'));
    expect(timestamps.map(el => el.textContent)).toEqual([
      expectedFormattedDate('2026-03-15T14:30:45Z'),
      expectedFormattedDate('2026-03-16T08:05:09Z')
    ]);

    // All accordion sections start collapsed.
    expect(
      document.body.querySelectorAll('pre.accordion-content')
    ).toHaveLength(0);
    expect(
      document.body.querySelectorAll('[data-icon="launcher:expand-more-icon"]')
    ).toHaveLength(2);
    expect(
      document.body.querySelectorAll('[data-icon="launcher:expand-less-icon"]')
    ).toHaveLength(0);
  });

  it('toggles individual accordion sections independently on click', () => {
    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={sampleErrors}
          importErrorEntries={2}
          importErrorPopupOpen={true}
          onClose={jest.fn()}
          onDelete={jest.fn()}
        />
      );
    });

    const titles = Array.from(
      document.body.querySelectorAll('.accordion-title')
    ) as HTMLDivElement[];

    // Expand first section.
    act(() => {
      titles[0].click();
    });
    expect(titles[0].classList.contains('active')).toBe(true);
    expect(titles[1].classList.contains('active')).toBe(false);
    expect(
      titles[0].querySelector('[data-icon="launcher:expand-less-icon"]')
    ).not.toBeNull();
    expect(
      titles[1].querySelector('[data-icon="launcher:expand-more-icon"]')
    ).not.toBeNull();
    expect(
      Array.from(document.body.querySelectorAll('pre.accordion-content')).map(
        el => el.textContent
      )
    ).toEqual(['SyntaxError: invalid syntax on line 10']);

    // Expand second section while keeping first open.
    act(() => {
      titles[1].click();
    });
    expect(titles[0].classList.contains('active')).toBe(true);
    expect(titles[1].classList.contains('active')).toBe(true);
    expect(
      Array.from(document.body.querySelectorAll('pre.accordion-content')).map(
        el => el.textContent
      )
    ).toEqual([
      'SyntaxError: invalid syntax on line 10',
      'ImportError: No module named foo'
    ]);

    // Collapse first section while second remains open.
    act(() => {
      titles[0].click();
    });
    expect(titles[0].classList.contains('active')).toBe(false);
    expect(titles[1].classList.contains('active')).toBe(true);
    expect(
      Array.from(document.body.querySelectorAll('pre.accordion-content')).map(
        el => el.textContent
      )
    ).toEqual(['ImportError: No module named foo']);
  });

  it('extracts dagId and calls onDelete without toggling the accordion', () => {
    const onDelete = jest.fn();

    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={sampleErrors}
          importErrorEntries={2}
          importErrorPopupOpen={true}
          onClose={jest.fn()}
          onDelete={onDelete}
        />
      );
    });

    const deleteButtons = Array.from(
      document.body.querySelectorAll('[title="Delete"]')
    ) as HTMLDivElement[];

    act(() => {
      deleteButtons[1].click();
    });

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith('betaJob');
    expect(
      document.body.querySelectorAll('pre.accordion-content')
    ).toHaveLength(0);
  });

  it('does not call onDelete when extracted dagId is empty or malformed', () => {
    const onDelete = jest.fn();
    const malformedErrors = [
      {
        filename: '/home/airflow/gcs/dags/dag_.py',
        timestamp: '2026-03-15T14:30:45Z',
        stack_trace: 'Error trace'
      },
      {
        filename: '/home/airflow/gcs/dags/simple.py',
        timestamp: '2026-03-15T14:30:45Z',
        stack_trace: 'Error trace'
      }
    ] as unknown as string[];

    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={malformedErrors}
          importErrorEntries={2}
          importErrorPopupOpen={true}
          onClose={jest.fn()}
          onDelete={onDelete}
        />
      );
    });

    const deleteButtons = Array.from(
      document.body.querySelectorAll('[title="Delete"]')
    ) as HTMLDivElement[];

    act(() => {
      deleteButtons[0].click();
      deleteButtons[1].click();
    });

    expect(onDelete).not.toHaveBeenCalled();
  });

  it('calls onClose when Close button is clicked in the error list dialog', () => {
    const onClose = jest.fn();

    act(() => {
      root.render(
        <ImportErrorPopup
          importErrorData={sampleErrors}
          importErrorEntries={2}
          importErrorPopupOpen={true}
          onClose={onClose}
          onDelete={jest.fn()}
        />
      );
    });

    act(() => {
      getButton('Close')?.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
