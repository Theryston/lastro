import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  Text,
  View,
} from "react-native";

import { createTransactionDraft } from "../../shared/finance/transaction-draft";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  ExpensePaymentMethodField,
  type ExpensePaymentMethod,
} from "../../shared/ui/expense-payment-method";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { AddBankTransaction } from "../bank-transactions/add-bank-transaction";
import { AddCreditCardPurchase } from "../credit-cards/add-credit-card-purchase";
import {
  AddFixedCost,
  type FixedCostDraft,
} from "../fixed-costs/add-fixed-cost";

const transactionChoices = [
  {
    kind: "expense",
    section: "Expenses",
    title: "One-off expense",
    icon: "↗",
    description: "Record a one-off credit card or bank account expense.",
  },
  {
    kind: "fixed-cost",
    section: "Expenses",
    title: "Fixed cost",
    icon: "↻",
    description: "Schedule a recurring credit card or bank account expense.",
  },
  {
    kind: "income",
    section: "Income",
    title: "Received transfer",
    icon: "↙",
    description: "Record money received in a bank account.",
  },
] as const;

type TransactionKind = (typeof transactionChoices)[number]["kind"];
function createEntryDraft(): FixedCostDraft {
  return {
    ...createTransactionDraft(),
    accountId: "",
    cardId: "",
    frequency: "monthly",
  };
}

export default function AddTransactionScreen() {
  const router = useRouter();
  const { registeredCardId } = useLocalSearchParams<{
    registeredCardId?: string;
  }>();
  const [kind, setKind] = useState<TransactionKind>();
  const [draft, setDraft] = useState(createEntryDraft);
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("bank-account");
  const isCreditCardExpense =
    (kind === "expense" || kind === "fixed-cost") &&
    paymentMethod === "credit-card";

  const closeEntry = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  const returnToChoices = useCallback(() => {
    Keyboard.dismiss();
    setKind(undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (registeredCardId) {
        if (isCreditCardExpense) {
          setDraft((previous) => ({ ...previous, cardId: registeredCardId }));
        }
        router.setParams({ registeredCardId: undefined });
      }
      if (kind) return;

      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          closeEntry();
          return true;
        },
      );
      return () => subscription.remove();
    }, [closeEntry, isCreditCardExpense, kind, registeredCardId, router]),
  );

  function startTransaction(nextKind: TransactionKind) {
    setDraft(createEntryDraft());
    setPaymentMethod("bank-account");
    setKind(nextKind);
  }

  function changeField(field: keyof FixedCostDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  if (kind) {
    const paymentMethodField = kind !== "income" && (
      <ExpensePaymentMethodField
        value={paymentMethod}
        onChange={(method) => {
          if (method === paymentMethod) return;
          Keyboard.dismiss();
          setPaymentMethod(method);
        }}
      />
    );

    if (kind === "fixed-cost") {
      return (
        <AddFixedCost
          draft={draft}
          method={paymentMethod}
          paymentMethod={paymentMethodField}
          onChange={changeField}
          onCancel={returnToChoices}
        />
      );
    }

    return isCreditCardExpense ? (
      <AddCreditCardPurchase
        draft={draft}
        onChange={changeField}
        paymentMethod={paymentMethodField}
        onCancel={returnToChoices}
        onDone={closeEntry}
      />
    ) : (
      <AddBankTransaction
        direction={kind === "expense" ? "debit" : "credit"}
        draft={draft}
        onChange={changeField}
        paymentMethod={paymentMethodField}
        onCancel={returnToChoices}
        onDone={closeEntry}
      />
    );
  }

  return (
    <TransactionPage onBack={closeEntry}>
      {transactionChoices.map(
        ({ kind, section, title, icon, description }, index) => (
          <View key={kind} className="gap-2">
            {section !== transactionChoices[index - 1]?.section && (
              <Text
                accessibilityRole="header"
                className="font-emphasis text-section text-ink"
              >
                {section}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityHint={description}
              onPress={() => startTransaction(kind)}
              className="active:opacity-75"
            >
              <Card>
                <View className="flex-row items-center gap-3">
                  <View
                    importantForAccessibility="no-hide-descendants"
                    className={`size-[38px] items-center justify-center rounded-field ${kind === "income" ? "bg-mint" : "bg-rose"}`}
                  >
                    <Text
                      className={`font-emphasis text-section ${kind === "income" ? "text-positive" : "text-negative"}`}
                    >
                      {icon}
                    </Text>
                  </View>
                  <View className="flex-1 gap-1">
                    <Text className="font-emphasis text-body text-ink">
                      {title}
                    </Text>
                    <Text className="font-body text-caption text-muted">
                      {description}
                    </Text>
                  </View>
                  <Image
                    accessible={false}
                    source={require("../../shared/ui/assets/chevron-right.png")}
                    tintColor={colors.positive}
                  />
                </View>
              </Card>
            </Pressable>
          </View>
        ),
      )}
    </TransactionPage>
  );
}
