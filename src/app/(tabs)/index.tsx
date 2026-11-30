import { Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";

export default function OverviewScreen() {
  return (
    <Page title="Overview">
      <Card tone="summary">
        <Text className="font-body text-body text-light">
          Total account balance
        </Text>
        <Text className="mt-2 font-emphasis text-section text-surface">
          No balance to show
        </Text>
      </Card>
      <View className="gap-2">
        <Text
          accessibilityRole="header"
          className="font-emphasis text-section text-ink"
        >
          My accounts
        </Text>
        <Card>
          <Text className="font-body text-body text-muted">
            No accounts yet.
          </Text>
        </Card>
      </View>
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
