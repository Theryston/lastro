import { useLocalSearchParams } from "expo-router";

import { BankStatementScreen } from "../features/bank-accounts/bank-statement-screen";

export default function ConsolidatedStatementRoute() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  return <BankStatementScreen key={month} initialMonth={month} />;
}
