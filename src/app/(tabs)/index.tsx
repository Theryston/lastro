import { Text, View } from "react-native";

import { BankAccountOverview } from "../../features/bank-accounts/bank-account-overview";
import { Card } from "../../shared/ui/card";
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
        <Card>
          <Text className="font-body text-body text-muted">
            No transactions yet.
          </Text>
        </Card>
      </View>
    </Page>
  );
}
