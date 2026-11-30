import { useLocalSearchParams } from "expo-router";

import { BankStatementScreen } from "../../features/bank-accounts/bank-statement-screen";

export default function AccountStatementRoute() {
  const { accountId, month } = useLocalSearchParams<{
    accountId: string;
    month?: string;
  }>();

  return (
    <BankStatementScreen
      key={`${accountId}/${month ?? ""}`}
      accountId={accountId}
      initialMonth={month}
    />
  );
}
