import { Text } from "react-native";

import {
  TransactionRow,
  transactionIconColors,
} from "../../shared/ui/transaction-row";
import { formatAccountBalance } from "../bank-accounts/bank-account";
import type { Category } from "../categories/category";
import { CategoryIcon } from "../categories/category-icon";
import {
  getSignedAmountInCents,
  type BankTransaction,
} from "./bank-transaction";

export function BankTransactionRow({
  transaction,
  details,
  category,
  showSeparator,
  onPress,
}: {
  transaction: BankTransaction;
  details: readonly string[];
  category?: Category;
  showSeparator: boolean;
  onPress: () => void;
}) {
  const isCredit = transaction.direction === "credit";
  const tone = isCredit ? "positive" : "negative";
  const amount = formatAccountBalance(getSignedAmountInCents(transaction));

  return (
    <TransactionRow
      title={transaction.description}
      detail={[...details, category?.name].filter(Boolean).join(" · ")}
      amount={isCredit ? `+${amount}` : amount}
      showSeparator={showSeparator}
      tone={tone}
      icon={
        category ? (
          <CategoryIcon
            icon={category.icon}
            color={transactionIconColors[tone]}
          />
        ) : (
          <Text
            className={`font-emphasis text-section ${isCredit ? "text-positive" : "text-negative"}`}
          >
            {isCredit ? "↙" : "↗"}
          </Text>
        )
      }
      onPress={onPress}
    />
  );
}
