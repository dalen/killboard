export type AppearanceOptionParts = {
  parts: string[];
};

export type AppearanceBodyIdentity = {
  race: number;
  gender: number;
};

/** Keep an imported body only when it matches the currently selected identity. */
export const matchesSelectedAppearanceBody = (
  body: AppearanceBodyIdentity | undefined,
  race: number,
  gender: number,
): boolean =>
  body != null &&
  body.race === race &&
  (body.gender === gender || body.gender === 0);

/** Pick the first source-ordered option whose FigureParts are valid for this body. */
export const firstAvailableAppearanceOption = <T extends AppearanceOptionParts>(
  options: readonly T[],
  isAvailable: (option: T) => boolean,
): T | undefined => options.find(isAvailable);

/** Keep a valid explicit selection, otherwise resolve the model's first valid default. */
export const resolveAppearanceOption = <
  T extends AppearanceOptionParts & { value: number },
>(
  options: readonly T[],
  selectedValue: number | undefined,
  isAvailable: (option: T) => boolean,
): T | undefined =>
  options.find(
    (option) => option.value === selectedValue && isAvailable(option),
  ) ?? firstAvailableAppearanceOption(options, isAvailable);

/** Remove creator choices whose source-backed figure assets failed for this body. */
export const availableAppearanceOptions = <T extends AppearanceOptionParts>(
  options: T[],
  unavailablePartKeys: ReadonlySet<string>,
  body: string | undefined,
): T[] =>
  options.filter((option) =>
    option.parts.every((part) => !unavailablePartKeys.has(`${part}@${body}`)),
  );
