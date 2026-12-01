import { useRouter } from "expo-router";
import { Text } from "react-native";

import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import { resolveCategory } from "../categories/category";
import { useCategories } from "../categories/category-storage";
import { getRecentBankTransactions } from "./bank-transaction-order";
import { BankTransactionRow } from "./bank-transaction-row";
import { useBankTransactions } from "./use-bank-transactions";

const transactionMessages = {
  loading: "Loading transactions…",
  failed: "Could not load transactions.",
  ready: "No transactions yet.",
};

export function RecentBankTransactions() {
  const router = useRouter();
  const state = useBankTransactions();
  const categories = useCategories();
  const transactions =
    state.status === "ready"
      ? getRecentBankTransactions(state.transactions)
      : [];

  return (
    <Card>
      {transactions.length > 0 ? (
        transactions.map((transaction) => (
          <BankTransactionRow
            key={transaction.id}
            transaction={transaction}
            details={[formatDateOnly(transaction.movementDate)]}
            category={
              categories.status === "ready"
                ? resolveCategory(categories.items, transaction.category)
                : undefined
            }
            onPress={() =>
              router.push({
                pathname: "/bank-transactions/[transactionId]",
                params: { transactionId: transaction.id, source: "overview" },
              })
            }
          />
        ))
      ) : (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {transactionMessages[state.status]}
        </Text>
      )}
    </Card>
  );
}
