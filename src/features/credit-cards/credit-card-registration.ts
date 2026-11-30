import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";

export type CreditCardRegistration = {
  name: string;
  limit: string;
  closingDay: string;
  dueDay: string;
};

export type CreditCardRegistrationErrors = Partial<
  Record<keyof CreditCardRegistration, string>
>;

export class CreditCardRegistrationError extends Error {
  constructor(readonly fields: CreditCardRegistrationErrors) {
    super("Enter valid credit card details.");
  }
}

function parseDay(value: string) {
  const day = value.trim();
  if (!/^\d+$/.test(day)) return;

  const number = Number(day);
  if (number >= 1 && number <= 31) return number;
}

export function parseCreditCardRegistration(values: CreditCardRegistration) {
  const name = values.name.trim();
  const limitInCents = parsePositiveBrlAmountInCents(values.limit);
  const closingDay = parseDay(values.closingDay);
  const dueDay = parseDay(values.dueDay);

  if (
    !name ||
    limitInCents === undefined ||
    closingDay === undefined ||
    dueDay === undefined
  ) {
    const fields: CreditCardRegistrationErrors = {};
    if (!name) fields.name = "Enter a card name.";
    if (limitInCents === undefined) {
      fields.limit = "Enter a positive amount with up to two decimal places.";
    }
    if (closingDay === undefined) {
      fields.closingDay = "Enter a whole closing day from 1 to 31.";
    }
    if (dueDay === undefined) {
      fields.dueDay = "Enter a whole due day from 1 to 31.";
    }
    throw new CreditCardRegistrationError(fields);
  }

  return { name, limitInCents, closingDay, dueDay };
}
