export function seatViewPair(selected: readonly string[], focus?: string, comparison?: string) {
  const primary = selected.find((seat) => seat === focus) ?? selected[0];
  const alternatives = selected.filter((seat) => seat !== primary);
  const secondary = alternatives.find((seat) => seat === comparison) ?? alternatives[0];
  return { primary, secondary, alternatives };
}
