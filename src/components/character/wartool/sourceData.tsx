import { type ReactNode, createContext, useContext, useMemo } from 'react';
import type { ArtSwitch, FigurePart, FigurePartDecal, TintSet } from './types';

type WartoolAppearanceDecal = Omit<FigurePartDecal, 'comment'> & {
  variants: number;
};
type WartoolAppearancePart = Pick<FigurePart, 'id' | 'requestedVariants'> & {
  decals: WartoolAppearanceDecal[];
};

/** Public, source-backed Figleaf snapshots already served by Killboard's Gear Preview. */
export type WartoolAppearanceSnapshot = {
  parts: Record<string, WartoolAppearancePart>;
  switches: Record<
    string,
    Pick<ArtSwitch, 'decalValues' | 'colors'> & Partial<ArtSwitch>
  >;
  strings?: Record<string, string>;
};
export type WartoolTintSet = Pick<
  TintSet,
  | 'maskSourceIndex'
  | 'colorSourceIndex'
  | 'tintSourceIndex'
  | 'dye1Red'
  | 'dye1Green'
  | 'dye1Blue'
  | 'dye2Red'
  | 'dye2Green'
  | 'dye2Blue'
  | 'maxDye1Red'
  | 'maxDye1Green'
  | 'maxDye1Blue'
  | 'maxDye2Red'
  | 'maxDye2Green'
  | 'maxDye2Blue'
>;
export type WartoolDyeSnapshot = { tintSets: WartoolTintSet[] };

type RecordFilter = { value?: string; sourceIndex?: number; '@raw'?: string };
export type WartoolRecordProvider = {
  getMany: <T>(
    resource: string,
    params: { ids: number[] },
  ) => Promise<{ data: T[] }>;
  getList: <T>(
    resource: string,
    params: {
      filter?: RecordFilter;
      pagination?: { page: number; perPage: number };
      sort?: { field: string; order: 'ASC' | 'DESC' };
    },
  ) => Promise<{ data: T[] }>;
  /** Name-keyed item snapshots do not carry database IDs or a Figleaf source-string join. */
  getFigurePartByName?: (
    name: string,
  ) => Pick<WartoolAppearancePart, 'requestedVariants' | 'decals'> | undefined;
};

/** Item rows supplement the canonical CharacterArt FigureParts without replacing their IDs. */
export const mergeFigurePartSnapshots = <Part,>(
  characterParts: Record<string, Part>,
  itemParts: Record<string, Part>,
): Record<string, Part> => ({ ...itemParts, ...characterParts });

const createProvider = (
  appearance: WartoolAppearanceSnapshot,
  dyes: WartoolDyeSnapshot,
  strings: Record<string, string>,
): WartoolRecordProvider => {
  const stringRows = Object.entries({ ...appearance.strings, ...strings }).map(
    ([id, value]) => ({
      id: Number(id),
      value,
    }),
  );
  const sourceIndexByFigurePart = new Map<string, number>();
  for (const row of stringRows) {
    const key = row.value.toLowerCase();
    if (!sourceIndexByFigurePart.has(key))
      sourceIndexByFigurePart.set(key, row.id);
  }
  const partRows = Object.entries(appearance.parts).map(
    ([name, part]) =>
      ({
        ...part,
        sourceIndex: sourceIndexByFigurePart.get(name.toLowerCase()) ?? -1,
      }) as FigurePart,
  );
  const partsByName = new Map(
    Object.entries(appearance.parts).map(([name, part]) => [
      name.replace(/\.figpart$/i, '').toLowerCase(),
      part,
    ]),
  );
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('gpInspectWartoolMaterials')
  ) {
    (
      window as Window & { __gearPreviewWartoolSourceProbe?: unknown }
    ).__gearPreviewWartoolSourceProbe = {
      itemPartKeys: [...partsByName.keys()].filter((name) =>
        name.includes('em_armor_kn_01'),
      ),
      itemPartRows: partRows
        .filter((row) => String(row.sourceIndex) === '-1' || row.id == null)
        .filter((row) =>
          partsByName.has(
            stringRows
              .find((entry) => entry.id === row.sourceIndex)
              ?.value?.replace(/\.figpart$/i, '')
              .toLowerCase() ?? '',
          ),
        )
        .slice(0, 5)
        .map((row) => ({ id: row.id, sourceIndex: row.sourceIndex })),
      sourceNames: stringRows
        .filter((row) =>
          /em_armor_kn_01_(?:belt|body|boots)\.figpart/i.test(row.value),
        )
        .map((row) => ({ id: row.id, value: row.value })),
      decalNames: [14886, 14887, 14888, 14916, 14889].map((id) => ({
        id,
        value: stringRows.find((row) => row.id === id)?.value,
      })),
    };
  }
  const switches = Object.entries(appearance.switches).map(([id, row]) => ({
    ...row,
    id: Number(id),
  }));

  return {
    getFigurePartByName(name) {
      return partsByName.get(name.replace(/\.figpart$/i, '').toLowerCase());
    },
    async getMany<T>(resource: string, { ids }: { ids: number[] }) {
      const rows =
        resource === 'figleaffigureparts'
          ? partRows
          : resource === 'figleafartswitches'
            ? switches
            : resource === 'figleafstrings'
              ? stringRows
              : [];
      return {
        data: rows
          .filter((row) => row.id != null && ids.includes(row.id))
          .map((row) => row as T),
      };
    },
    async getList<T>(
      resource: string,
      {
        filter = {},
      }: {
        filter?: RecordFilter;
        pagination?: { page: number; perPage: number };
        sort?: { field: string; order: 'ASC' | 'DESC' };
      },
    ) {
      let rows: Array<{ id?: number; [key: string]: unknown }> = [];
      if (resource === 'figleafstrings') {
        rows = stringRows;
        if (filter.value != null)
          rows = rows.filter((row) => row.value === filter.value);
      } else if (resource === 'figleaffigureparts') {
        rows = partRows;
        if (filter.sourceIndex != null)
          rows = rows.filter((row) => row.sourceIndex === filter.sourceIndex);
      } else if (resource === 'figleaftintsets') {
        const ids = new Set(
          (filter['@raw'] ?? '')
            .split('|')
            .map((term) => Number(term.split('=')[1]))
            .filter(Number.isFinite),
        );
        rows = dyes.tintSets.filter((row) => ids.has(row.maskSourceIndex));
      }
      return { data: rows as T[] };
    },
  };
};

const WartoolDataContext = createContext<WartoolRecordProvider | null>(null);

export const WartoolSourceDataProvider = ({
  appearance,
  dyes,
  strings = {},
  children,
}: {
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  strings?: Record<string, string>;
  children: ReactNode;
}) => {
  const provider = useMemo(
    () => createProvider(appearance, dyes, strings),
    [appearance, dyes, strings],
  );
  return (
    <WartoolDataContext.Provider value={provider}>
      {children}
    </WartoolDataContext.Provider>
  );
};

export const useWartoolDataProvider = () => {
  const provider = useContext(WartoolDataContext);
  if (provider == null)
    throw new Error(
      'WartoolSourceDataProvider is required for the extracted viewer',
    );
  return provider;
};
