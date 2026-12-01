import { useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatDateOnlyMonth } from "../../shared/ui/local-date";
import type { CreditCard } from "../credit-cards/credit-card";
import type { CreditCardPurchaseRecord } from "../credit-cards/credit-card-purchase";
import { getCreditCardRecurrenceStatementShortcut } from "../credit-cards/credit-card-statement";

export function CreditCardRecurrenceStatementLink({
  card,
  today,
  records,
  scheduledDate,
}: {
  card: CreditCard;
  today: string;
  records: readonly CreditCardPurchaseRecord[];
  scheduledDate: string;
}) {
  const router = useRouter();
  const statement = getCreditCardRecurrenceStatementShortcut(
    card,
    today,
    records,
    scheduledDate,
  );
  const closingMonth = formatDateOnlyMonth(statement.closingDate);

  return (
    <Card>
      {statement.status === "available" ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`View statement for ${closingMonth}`}
          onPress={() =>
            router.push({
              pathname: "/statement/[cardId]",
              params: { cardId: card.id, month: statement.month },
            })
          }
          className="min-h-11 flex-row items-center justify-between gap-3 active:opacity-75"
        >
          <Text className="shrink font-emphasis text-body text-positive">
            View statement
          </Text>
          <View className="shrink flex-row items-center gap-2">
            <Text className="shrink text-right font-body text-body text-muted">
              {closingMonth}
            </Text>
            <Image
              accessible={false}
              source={require("../../shared/ui/assets/chevron-right.png")}
              tintColor={colors.positive}
            />
          </View>
        </Pressable>
      ) : (
        <View className="min-h-11 flex-row items-center justify-between gap-3">
          <Text className="shrink font-body text-body text-muted">
            {statement.status === "future" ? "Future statement" : "Statement"}
          </Text>
          <Text className="shrink text-right font-emphasis text-body text-ink">
            {closingMonth}
          </Text>
        </View>
      )}
    </Card>
  );
}
