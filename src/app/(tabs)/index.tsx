import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { BankAccountOverview } from "../../features/bank-accounts/bank-account-overview";
import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";

export default function OverviewScreen() {
  return (
    <Page title="Overview">
      <BankAccountOverview />
      <View className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="shrink font-emphasis text-section text-ink"
          >
            Recent transactions
          </Text>
          <Link href="/bank-statement" push asChild>
            <Pressable
              accessibilityRole="link"
              className="min-h-11 justify-center active:opacity-75"
            >
              <Text className="font-emphasis text-body text-positive">
                View statement
              </Text>
            </Pressable>
          </Link>
        </View>
        <Card>
          <Text className="font-body text-body text-muted">
            No transactions yet.
          </Text>
        </Card>
      </View>
    </Page>
  );
}
