const norm = (s: string) => s.trim().normalize("NFC").toLowerCase();

/** The typed confirmation matches the baby's name: trimmed, Unicode NFC, case-insensitive. An empty name never matches. */
export const nameMatches = (typed: string, name: string) => norm(name) !== "" && norm(typed) === norm(name);
