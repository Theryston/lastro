export function formatBrlAmount(amountInCents: number | bigint) {
  const cents = BigInt(amountInCents);
  const isNegative = cents < 0n;
  const magnitude = isNegative ? -cents : cents;
  const whole = (magnitude / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fraction = (magnitude % 100n).toString().padStart(2, "0");
  return `${isNegative ? "-" : ""}R$\u00a0${whole},${fraction}`;
}

export function formatBrlAmountInput(amountInCents: number) {
  const cents = String(amountInCents).padStart(3, "0");
  return `${cents.slice(0, -2)},${cents.slice(-2)}`;
}
