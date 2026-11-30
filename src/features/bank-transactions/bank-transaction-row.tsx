import { Text } from "react-native";

import { TransactionRow } from "../../shared/ui/transaction-row";
import { formatAccountBalance } from "../bank-accounts/bank-account";
import {
  getSignedAmountInCents,
  type BankTransaction,
} from "./bank-transaction";

export function BankTransactionRow({
  transaction,
  detail,
  onPress,
}: {
  transaction: BankTransaction;
  detail: string;
  onPress: () => void;
}) {
  const isCredit = transaction.direction === "credit";
  const amount = formatAccountBalance(getSignedAmountInCents(transaction));

  return (
    <TransactionRow
      title={transaction.description}
      detail={detail}
      amount={isCredit ? `+${amount}` : amount}
      tone={isCredit ? "positive" : "negative"}
      icon={
        <Text
          className={`font-emphasis text-section ${isCredit ? "text-positive" : "text-negative"}`}
        >
          {isCredit ? "↙" : "↗"}
        </Text>
      }
      onPress={onPress}
    />
  );
}
