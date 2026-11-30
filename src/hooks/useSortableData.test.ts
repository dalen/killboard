import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SortConfigDirection, useSortableData } from './useSortableData';

interface Row {
  name: string;
  stats: { kills: number };
}

const rows: Row[] = [
  { name: 'bravo', stats: { kills: 5 } },
  { name: 'alpha', stats: { kills: 12 } },
  { name: 'charlie', stats: { kills: 1 } },
];

const names = (items: Row[]) => items.map((row) => row.name);

describe('useSortableData', () => {
  it('keeps the original order without a sort config', () => {
    const { result } = renderHook(() => useSortableData(rows));

    expect(names(result.current.items)).toEqual(['bravo', 'alpha', 'charlie']);
    expect(result.current.sortConfig).toBeNull();
  });

  it('sorts by an initial config, including nested keys', () => {
    const { result } = renderHook(() =>
      useSortableData(rows, {
        direction: SortConfigDirection.ascending,
        key: 'stats.kills',
      }),
    );

    expect(names(result.current.items)).toEqual(['charlie', 'bravo', 'alpha']);
  });

  it('sorts descending first, then toggles to ascending on the same key', () => {
    const { result } = renderHook(() => useSortableData(rows));

    act(() => {
      result.current.requestSort('name');
    });
    expect(result.current.sortConfig).toEqual({
      direction: SortConfigDirection.descending,
      key: 'name',
    });
    expect(names(result.current.items)).toEqual(['charlie', 'bravo', 'alpha']);

    act(() => {
      result.current.requestSort('name');
    });
    expect(names(result.current.items)).toEqual(['alpha', 'bravo', 'charlie']);
  });

  it('starts descending again when switching keys', () => {
    const { result } = renderHook(() =>
      useSortableData(rows, {
        direction: SortConfigDirection.ascending,
        key: 'name',
      }),
    );

    act(() => {
      result.current.requestSort('stats.kills');
    });

    expect(names(result.current.items)).toEqual(['alpha', 'bravo', 'charlie']);
  });

  it('does not mutate the input array', () => {
    const input = [...rows];
    renderHook(() =>
      useSortableData(input, {
        direction: SortConfigDirection.ascending,
        key: 'name',
      }),
    );

    expect(names(input)).toEqual(['bravo', 'alpha', 'charlie']);
  });
});
