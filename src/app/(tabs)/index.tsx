import { Text, View } from "react-native";

import { BankAccountOverview } from "../../features/bank-accounts/bank-account-overview";
import { RecentBankTransactions } from "../../features/bank-transactions/recent-bank-transactions";
import { Page } from "../../shared/ui/page";

export default function OverviewScreen() {
  return (
    <Page title="Overview">
      <BankAccountOverview />
      <View className="gap-2">
        <Text
          accessibilityRole="header"
          className="font-emphasis text-section text-ink"
        >
          Recent transactions
        </Text>
        <RecentBankTransactions />
      </View>
    </Page>
  );
}
