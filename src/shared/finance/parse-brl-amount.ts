export function parsePositiveBrlAmountInCents(value: string) {
  let amount = value.trim();
  if (/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/.test(amount)) {
    amount = amount.replaceAll(".", "");
  }
  if (!/^(?:\d+(?:[,.]\d{1,2})?|[,.]\d{1,2})$/.test(amount)) return;

  const [whole, fraction = ""] = amount.split(/[,.]/);
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (Number.isSafeInteger(cents) && cents > 0) return cents;
}
