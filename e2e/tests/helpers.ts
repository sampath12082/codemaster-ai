// Shared helpers. Every run creates fresh users so tests never depend on earlier data.

export function uniqueEmail(prefix = 'e2e'): string {
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  return `${prefix}.${stamp}@example.com`;
}

export const PASSWORD = 'E2e-Password-2026!';   // 12 to 72 bytes, as the register form requires
