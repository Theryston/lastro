import { useRouter } from "expo-router";
import type { PropsWithChildren } from "react";
import { Image, Text, View } from "react-native";

import {
  getRecurrenceFrequencyLabel,
  type RecurrenceFrequency,
} from "../../shared/finance/recurrence-calendar";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionRow,
  transactionIconColors,
} from "../../shared/ui/transaction-row";
import { CategoryIcon } from "../categories/category-icon";
import { useCategoryResolver } from "../categories/category-storage";
import type { CreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence";
import { getCreditCardRecurrenceChargeHref } from "../credit-card-recurrences/credit-card-recurrence-routes";
import { formatCreditCardAmount } from "./credit-card";
import type { CreditCardStatement } from "./credit-card-statement";

const purchaseIcon = (
  <Image
    accessible={false}
    source={require("../../shared/ui/assets/statement.png")}
    tintColor={colors.negative}
    className="size-5"
  />
);

const recurrenceIcon = (
  <Image
    accessible={false}
    source={require("../../shared/ui/assets/fixed-costs.png")}
    tintColor={colors.negative}
    className="size-5"
  />
);

function formatChargeDetail(date: string, frequency?: RecurrenceFrequency) {
  const dateLabel = formatDateOnly(date);
  return frequency
    ? `${dateLabel} · ${getRecurrenceFrequencyLabel(frequency)}`
    : dateLabel;
}

function TransactionGroup({
  title,
  totalInCents,
  emptyMessage,
  children,
}: PropsWithChildren<{
  title: string;
  totalInCents: bigint;
  emptyMessage: string;
}>) {
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-3">
        <Text
          accessibilityRole="header"
          className="shrink font-emphasis text-section text-ink"
        >
          {title}
        </Text>
        <Text className="max-w-[45%] text-right font-emphasis text-body text-ink">
          {formatCreditCardAmount(totalInCents)}
        </Text>
      </View>
      <Card>
        {children ?? (
          <Text className="font-body text-body text-muted">{emptyMessage}</Text>
        )}
      </Card>
    </View>
  );
}

export function CreditCardStatementTransactions({
  statement,
  recurrences,
}: {
  statement: CreditCardStatement;
  recurrences: readonly CreditCardRecurrence[];
}) {
  const router = useRouter();
  const resolveCategory = useCategoryResolver();
  const frequencies = new Map(
    recurrences.map(({ id, frequency }) => [id, frequency]),
  );
  const { paymentHistory, purchases } = statement;

  return (
    <>
      {paymentHistory.length > 0 && (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-emphasis text-section text-ink"
          >
            Payment history
          </Text>
          <Card>
            {paymentHistory.map((payment, index) => (
              <TransactionRow
                key={payment.id}
                title={payment.description}
                detail={formatDateOnly(payment.movementDate)}
                amount={formatCreditCardAmount(payment.amountInCents)}
                showSeparator={index < paymentHistory.length - 1}
                tone="positive"
                icon={
                  <Text className="font-emphasis text-section text-positive">
                    ↙
                  </Text>
                }
                onPress={() =>
                  router.push({
                    pathname: "/statement-payment-details/[paymentId]",
                    params: { paymentId: payment.id },
                  })
                }
              />
            ))}
          </Card>
        </View>
      )}
      <TransactionGroup
        title="Posted transactions"
        totalInCents={statement.totalInCents}
        emptyMessage="No purchases in this statement yet."
      >
        {purchases.length > 0
          ? purchases.map((purchase, index) => {
              const { recurrenceCharge } = purchase;
              const href = recurrenceCharge
                ? getCreditCardRecurrenceChargeHref(recurrenceCharge)
                : {
                    pathname: "/credit-card-purchases/[purchaseId]" as const,
                    params: { purchaseId: purchase.id },
                  };
              const frequency = recurrenceCharge
                ? frequencies.get(recurrenceCharge.recurrenceId)
                : undefined;
              const category = resolveCategory(purchase.category);

              return (
                <TransactionRow
                  key={purchase.id}
                  title={purchase.description}
                  detail={[
                    formatChargeDetail(purchase.purchaseDate, frequency),
                    category?.name,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  amount={formatCreditCardAmount(purchase.amountInCents)}
                  showSeparator={index < purchases.length - 1}
                  tone="negative"
                  icon={
                    category ? (
                      <CategoryIcon
                        icon={category.icon}
                        color={transactionIconColors.negative}
                      />
                    ) : recurrenceCharge ? (
                      recurrenceIcon
                    ) : (
                      purchaseIcon
                    )
                  }
                  onPress={() => router.push(href)}
                />
              );
            })
          : null}
      </TransactionGroup>
      {statement.status === "Open" && (
        <TransactionGroup
          title={`Expected before ${formatDateOnly(statement.closingDate)}`}
          totalInCents={statement.forecast.totalInCents}
          emptyMessage="No charges expected before closing."
        >
          {statement.forecast.charges.length > 0
            ? statement.forecast.charges.map((charge, index, charges) => (
                <TransactionRow
                  key={`${charge.recurrenceId}/${charge.scheduledDate}`}
                  title={charge.description}
                  detail={formatChargeDetail(
                    charge.scheduledDate,
                    charge.frequency,
                  )}
                  amount={formatCreditCardAmount(charge.amountInCents)}
                  showSeparator={index < charges.length - 1}
                  tone="negative"
                  icon={recurrenceIcon}
                  onPress={() =>
                    router.push(getCreditCardRecurrenceChargeHref(charge))
                  }
                />
              ))
            : null}
        </TransactionGroup>
      )}
    </>
  );
}
