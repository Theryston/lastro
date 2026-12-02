import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { BankAccountOverview } from "../../features/bank-accounts/bank-account-overview";
import { RecentBankTransactions } from "../../features/bank-transactions/recent-bank-transactions";
import CreditCardList from "../../features/credit-cards/credit-card-list";
import { Page } from "../../shared/ui/page";

export default function HomeScreen() {
  return (
    <Page>
      <BankAccountOverview afterSummary={<CreditCardList />} />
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
        <RecentBankTransactions />
      </View>
    </Page>
  );
}
