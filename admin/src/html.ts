/** Already-escaped HTML. Only `html` and `raw` create it. */
export class Safe {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

export const escape = (s: unknown): string =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const part = (v: unknown): string =>
  v instanceof Safe ? v.value : Array.isArray(v) ? v.map(part).join("") : v == null || v === false ? "" : escape(v);

/** Tagged template: every interpolated value is escaped unless it is Safe (nested `html`) or an array of those. */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Safe {
  return new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ""), ""));
}

/** Only for trusted constants (e.g. the CSS). */
export const raw = (s: string) => new Safe(s);
