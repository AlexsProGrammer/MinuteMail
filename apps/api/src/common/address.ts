/** Addresses are stored and compared in lower case, without surrounding spaces. */
export const normalizeAddress = (value: string): string => value.trim().toLowerCase();
