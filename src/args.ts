/** The value after `flag`, as in `--dir .agents/skills`. */
export const option = (
  args: string[],
  flag: string,
  example: string,
): string | undefined => {
  const index = args.indexOf(flag);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--"))
    throw new Error(`${flag} needs a value, as in ${flag} ${example}`);
  return value;
};
