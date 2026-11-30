import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import colors from "../../shared/ui/colors.json";
import { TextField } from "../../shared/ui/text-field";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { getTransactionCategoryLabel } from "./bank-transaction";
import {
  getSelectedAccount,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      className="font-body text-body text-negative"
    >
      {message}
    </Text>
  );
}

export function BankTransactionForm({
  accounts,
  draft,
  errors,
  onChange,
  onReview,
}: {
  accounts: readonly BankAccount[];
  draft: BankTransactionDraft;
  errors: BankTransactionFieldErrors;
  onChange: (field: keyof BankTransactionDraft, value: string) => void;
  onReview: () => void;
}) {
  const [accountsOpen, setAccountsOpen] = useState(false);
  const selectedAccount = getSelectedAccount(accounts, draft.accountId);
  const allowAccountChoice = accounts.length > 1;
  const accountLabel = selectedAccount
    ? getBankAccountName(selectedAccount, accounts)
    : "Select an account";

  return (
    <View className="gap-4">
      <View className="gap-1.5">
        <TextField
          label="Value (R$)"
          value={draft.amount}
          onChangeText={(value) => onChange("amount", value)}
          placeholder="0,00"
          keyboardType="decimal-pad"
        />
        <FieldError message={errors.amount} />
      </View>
      <View className="gap-1.5">
        <TextField
          label="Description"
          value={draft.description}
          onChangeText={(value) => onChange("description", value)}
          placeholder="Enter a description"
          autoCapitalize="sentences"
        />
        <FieldError message={errors.description} />
      </View>
      <TextField
        label="Category"
        value={getTransactionCategoryLabel("transfers")}
        editable={false}
      />
      <View className="gap-1.5">
        <Text className="font-strong text-caption text-ink">
          Destination account
        </Text>
        <Pressable
          accessibilityRole="combobox"
          accessibilityLabel="Destination account"
          accessibilityValue={{ text: accountLabel }}
          accessibilityState={{
            expanded: accountsOpen,
            disabled: !allowAccountChoice,
          }}
          disabled={!allowAccountChoice}
          onPress={() => setAccountsOpen(!accountsOpen)}
          className="min-h-11 flex-row items-center justify-between gap-2 rounded-field border border-line bg-surface px-3 py-2"
        >
          <Text
            className={`shrink font-body text-body ${selectedAccount ? "text-ink" : "text-muted"}`}
          >
            {accountLabel}
          </Text>
          {allowAccountChoice && (
            <Image
              accessible={false}
              source={require("../../shared/ui/assets/chevron-right.png")}
              tintColor={colors.muted}
              className={accountsOpen ? "-rotate-90" : "rotate-90"}
            />
          )}
        </Pressable>
        {accountsOpen && allowAccountChoice && (
          <View className="rounded-field border border-line bg-surface p-1">
            {accounts.map((account) => (
              <Pressable
                key={account.id}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: selectedAccount?.id === account.id,
                }}
                onPress={() => {
                  onChange("accountId", account.id);
                  setAccountsOpen(false);
                }}
                className={`min-h-11 justify-center rounded-field px-2 py-2 active:opacity-75 ${selectedAccount?.id === account.id ? "bg-mint" : ""}`}
              >
                <Text className="font-body text-body text-ink">
                  {getBankAccountName(account, accounts)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <FieldError message={errors.accountId} />
      </View>
      <View className="gap-1.5">
        <TextField
          label="Receipt date"
          value={draft.date}
          onChangeText={(value) => onChange("date", value)}
          placeholder="DD/MM/YYYY"
          returnKeyType="done"
        />
        <FieldError message={errors.date} />
      </View>
      <Button label="Review" onPress={onReview} />
    </View>
  );
}
