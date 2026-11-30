export type CreditCard = {
  id: string;
  name: string;
  limitInCents: number;
  closingDay: number;
  dueDay: number;
  registrationOrder: number;
};

const amountFormat = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCreditCardAmount(amountInCents: number) {
  const cents = amountInCents % 100;
  const whole = (amountInCents - cents) / 100;
  return amountFormat
    .formatToParts(whole)
    .map(({ type, value }) =>
      type === "fraction" ? String(cents).padStart(2, "0") : value,
    )
    .join("");
}
