export interface AppearanceOptionParts {
  parts: string[];
}

/** Remove creator choices whose source-backed figure assets failed for this body. */
export const availableAppearanceOptions = <T extends AppearanceOptionParts>(
  options: T[],
  unavailablePartKeys: ReadonlySet<string>,
  body: string | undefined,
): T[] =>
  options.filter((option) =>
    option.parts.every((part) => !unavailablePartKeys.has(`${part}@${body}`)),
  );
