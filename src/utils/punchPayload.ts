/** The JSON part of a self punch. Empty optionals are left out rather than sent as null. */
export function punchPayload({ branchId, latitude, longitude, accuracyMetres, breakReason, mocked }: {
  branchId: string;
  latitude: number;
  longitude: number;
  accuracyMetres?: number;
  breakReason?: string;
  /** Android marked the fix as coming from a mock-location app; the server refuses it. */
  mocked?: boolean;
}) {
  return {
    branchId,
    latitude,
    longitude,
    ...(accuracyMetres != null ? { accuracyMetres } : {}),
    ...(breakReason ? { breakReason } : {}),
    ...(mocked ? { mocked: true } : {}),
  };
}
