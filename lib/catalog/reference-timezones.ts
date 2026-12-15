export type ReferenceTimezones = { schedule_timezone: string; ready_timezone: string };

export function validateTimezone(value: unknown): string {
  if (typeof value === "string" && /^[a-z][a-z\d_/+.-]*$/i.test(value)) {
    try {
      return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  throw new Error("Выберите часовой пояс IANA, например Europe/Berlin.");
}
