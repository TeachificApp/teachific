/** Read-only compatibility projections for uncalled retained code; never invent missing price/configuration authority. */
export function course360LaunchCorrectiveLegacyField(value: object, key: string): unknown {
  return Reflect.get(value, key);
}
export function course360LaunchCorrectiveLegacyString(value: object, key: string): string | undefined {
  const field = course360LaunchCorrectiveLegacyField(value, key);
  return typeof field === "string" ? field : undefined;
}
export function course360LaunchCorrectiveLegacyBoolean(value: object, key: string): boolean | undefined {
  const field = course360LaunchCorrectiveLegacyField(value, key);
  return typeof field === "boolean" ? field : undefined;
}
