import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useContext, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, View } from "react-native";

import {
  formatBrlAmount,
  formatBrlAmountInput,
} from "../../shared/finance/format-brl-amount";
import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import {
  recurrenceFrequencyOptions,
  type RecurrenceFrequency,
} from "../../shared/finance/recurrence-calendar";
import {
  getCurrentSchedule,
  type RecurrenceSchedule,
} from "../../shared/finance/recurrence-schedule";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { CurrencyField } from "../../shared/ui/currency-field";
import { formatDateOnly } from "../../shared/ui/local-date";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { getBankRecurrenceHref } from "../bank-recurrences/bank-recurrence-routes";
import { useBankRecurrenceDetail } from "../bank-recurrences/use-bank-recurrence-detail";
import { getCreditCardRecurrenceHref } from "../credit-card-recurrences/credit-card-recurrence-routes";
import { useCreditCardRecurrenceDetail } from "../credit-card-recurrences/use-credit-card-recurrence-detail";
import {
  getRecurrenceEditCandidates,
  getRecurrenceRule,
  previewRecurrenceEdit,
  type RecurrenceEdit,
  type RecurrenceEditPreview,
  type RecurrenceEditScope,
  type RecurrenceOutcome,
} from "./recurrence-edit";
import {
  getBankRecurrenceOutcomes,
  getCreditCardRecurrenceOutcomes,
  saveRecurrenceEdit,
} from "./recurrence-edit-storage";

import { RecurrenceReviewContext } from "./recurrence-edit-review-context";

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const dayOptions = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));
const scopeOptions = [
  { value: "all", label: "All charges" },
  { value: "current", label: "Current cycle only" },
  { value: "past", label: "Posted charges only" },
  { value: "future", label: "Future charges only" },
] as const;

function daysInMonth(month: number) {
  return new Date(Date.UTC(2000, month, 0)).getUTCDate();
}

export function EditBankRecurrenceScreen() {
  const { recurrenceId } = useLocalSearchParams<{ recurrenceId: string }>();
  return <BankRecurrenceEdit recurrenceId={recurrenceId} />;
}

export function EditCardRecurrenceScreen() {
  const { recurrenceId } = useLocalSearchParams<{ recurrenceId: string }>();
  return <CardRecurrenceEdit recurrenceId={recurrenceId} />;
}

export function RecurrenceEditReviewScreen() {
  const router = useRouter();
  const { reviewId } = useLocalSearchParams<{ reviewId: string }>();
  const draft = useContext(RecurrenceReviewContext)?.draft;
  if (!draft || !reviewId || draft.id !== reviewId) {
    return (
      <View className="gap-3 px-screen pt-section">
        <Text className="font-body text-body text-ink">
          Open a recurrence to review an edit.
        </Text>
        <Button label="Close" onPress={() => router.dismissTo("/")} />
      </View>
    );
  }

  const Edit = draft.kind === "bank" ? BankRecurrenceEdit : CardRecurrenceEdit;
  return <Edit recurrenceId={draft.recurrenceId} review={draft.edit} />;
}

type RecurrenceEditRouteProps = {
  recurrenceId: string;
  review?: RecurrenceEdit;
};

function BankRecurrenceEdit({
  recurrenceId,
  review,
}: RecurrenceEditRouteProps) {
  const router = useRouter();
  const state = useBankRecurrenceDetail(recurrenceId);
  const back = () => router.dismissTo(getBankRecurrenceHref(recurrenceId));
  return state.status === "ready" ? (
    <RecurrenceEditContent
      key={recurrenceId}
      kind="bank"
      review={review}
      recurrence={state.recurrence}
      today={state.today}
      outcomes={getBankRecurrenceOutcomes(
        state.recurrence,
        state.transactions,
        state.skips,
      )}
      onDone={back}
    />
  ) : (
    <Unavailable message={state.message} onBack={back} />
  );
}

function CardRecurrenceEdit({
  recurrenceId,
  review,
}: RecurrenceEditRouteProps) {
  const router = useRouter();
  const state = useCreditCardRecurrenceDetail(recurrenceId);
  const back = () =>
    router.dismissTo(getCreditCardRecurrenceHref(recurrenceId));
  return state.status === "ready" ? (
    <RecurrenceEditContent
      key={recurrenceId}
      kind="card"
      review={review}
      recurrence={state.recurrence}
      today={state.today}
      outcomes={getCreditCardRecurrenceOutcomes(
        state.recurrence,
        state.records,
      )}
      onDone={back}
    />
  ) : (
    <Unavailable message={state.message} onBack={back} />
  );
}

function Unavailable({
  message,
  onBack,
}: {
  message: string;
  onBack: () => void;
}) {
  return (
    <TransactionPage onBack={onBack}>
      <Text
        accessibilityLiveRegion="polite"
        className="font-body text-body text-muted"
      >
        {message}
      </Text>
    </TransactionPage>
  );
}

type RecurrenceEditProps = {
  kind: "bank" | "card";
  recurrence: RecurrenceSchedule;
  today: string;
  outcomes: readonly RecurrenceOutcome[];
  onDone: () => void;
};

function RecurrenceEditContent({
  review,
  ...props
}: RecurrenceEditProps & { review?: RecurrenceEdit }) {
  return review ? (
    <RecurrenceEditReview {...props} review={review} />
  ) : (
    <EditRecurrenceForm
      kind={props.kind}
      recurrence={props.recurrence}
      onDone={props.onDone}
    />
  );
}

function EditRecurrenceForm({
  kind,
  recurrence,
  onDone,
}: Pick<RecurrenceEditProps, "kind" | "recurrence" | "onDone">) {
  const router = useRouter();
  const reviewContext = useContext(RecurrenceReviewContext);
  const [initial] = useState(() => getCurrentSchedule(recurrence));
  const [description, setDescription] = useState(initial.description);
  const [amount, setAmount] = useState(() =>
    formatBrlAmountInput(initial.amountInCents),
  );
  const [rule, setRule] = useState(() =>
    getRecurrenceRule(initial.frequency, initial.anchor),
  );
  const [descriptionEdited, setDescriptionEdited] = useState(false);
  const [amountEdited, setAmountEdited] = useState(false);
  const [openField, setOpenField] = useState<string>();
  const [errors, setErrors] = useState<{
    description?: string;
    amount?: string;
  }>({});
  const { apply, saveError, saving } = useApplyRecurrenceEdit(kind, onDone);

  function selectFrequency(frequency: RecurrenceFrequency) {
    if (frequency === rule.frequency) return;
    setRule(getRecurrenceRule(frequency, initial.anchor));
  }

  function showReview() {
    const trimmed = description.trim();
    const amountInCents = parsePositiveBrlAmountInCents(amount);
    setErrors({
      description: trimmed ? undefined : "Enter a description.",
      amount: amountInCents ? undefined : "Enter an amount greater than zero.",
    });
    if (!trimmed || !amountInCents || !reviewContext) return;
    Keyboard.dismiss();
    const id = randomUUID();
    const editedFields: NonNullable<RecurrenceEdit["editedFields"]> = [];
    if (descriptionEdited) editedFields.push("description");
    if (amountEdited) editedFields.push("amountInCents");
    reviewContext.setDraft({
      id,
      kind,
      recurrenceId: recurrence.id,
      edit: { description: trimmed, amountInCents, rule, editedFields },
    });
    router.push({
      pathname: "/recurrence-edit-review",
      params: { reviewId: id },
    });
  }

  function field<Value extends string>(
    label: string,
    value: string,
    options: readonly { value: Value; label: string }[],
    select: (value: Value) => void,
  ) {
    return (
      <SelectField
        label={label}
        placeholder="Select an option"
        options={options}
        value={value}
        open={openField === label}
        onToggle={() => setOpenField(openField === label ? undefined : label)}
        onSelect={(value) => {
          select(value);
          setOpenField(undefined);
        }}
      />
    );
  }

  function changeDay(day: string) {
    if (rule.frequency !== "weekly") setRule({ ...rule, day: Number(day) });
  }

  if (recurrence.pendingEdit || saving) {
    return (
      <TransactionPage onBack={onDone} backDisabled={saving}>
        <Text className="font-body text-body text-ink">
          Finish applying the pending recurrence edit.
        </Text>
        <FieldError message={saveError} />
        <Button
          label={saving ? "Applying changes…" : "Finish edit"}
          disabled={saving}
          onPress={() => void apply({ id: recurrence.id })}
        />
      </TransactionPage>
    );
  }

  return (
    <TransactionPage onBack={onDone}>
      <Text
        accessibilityRole="header"
        className="font-emphasis text-section text-ink"
      >
        Edit recurrence
      </Text>
      <View className="gap-1.5">
        <TextField
          label="Description"
          value={description}
          onChangeText={(value) => {
            setDescriptionEdited(true);
            setDescription(value);
          }}
        />
        <FieldError message={errors.description} />
      </View>
      <CurrencyField
        label="Amount per charge (R$)"
        value={amount}
        error={errors.amount}
        onChangeText={(value) => {
          setAmountEdited(true);
          setAmount(value);
        }}
      />
      {!recurrence.endedOn && (
        <>
          {field(
            "Frequency",
            rule.frequency,
            recurrenceFrequencyOptions,
            selectFrequency,
          )}
          {rule.frequency === "weekly" &&
            field(
              "Day of the week",
              String(rule.weekday),
              weekdays.map((label, index) => ({
                label,
                value: String(index),
              })),
              (weekday) =>
                setRule({ frequency: "weekly", weekday: Number(weekday) }),
            )}
          {rule.frequency === "annual" &&
            field(
              "Month",
              String(rule.month),
              months.map((label, index) => ({
                label,
                value: String(index + 1),
              })),
              (month) =>
                setRule({
                  frequency: "annual",
                  month: Number(month),
                  day: Math.min(rule.day, daysInMonth(Number(month))),
                }),
            )}
          {rule.frequency !== "weekly" &&
            field(
              "Day of the month",
              String(rule.day),
              rule.frequency === "annual"
                ? dayOptions.slice(0, daysInMonth(rule.month))
                : dayOptions,
              changeDay,
            )}
        </>
      )}
      <Button label="Save" disabled={saving} onPress={showReview} />
    </TransactionPage>
  );
}

function RecurrenceEditReview({
  kind,
  recurrence,
  today,
  outcomes,
  onDone,
  review,
}: RecurrenceEditProps & { review: RecurrenceEdit }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [scope, setScope] = useState<RecurrenceEditScope | undefined>(
    recurrence.endedOn ? "past" : undefined,
  );
  const [selectedDate, setSelectedDate] = useState<string>();
  const { apply, saveError, saving } = useApplyRecurrenceEdit(kind, onDone);
  const currentCharges = getRecurrenceEditCandidates(
    recurrence,
    outcomes,
    today,
  );
  const currentDate =
    currentCharges.length === 1 ? currentCharges[0].date : selectedDate;
  const preview = scope
    ? previewRecurrenceEdit(
        recurrence,
        outcomes,
        today,
        review,
        scope,
        currentDate,
      )
    : undefined;

  return (
    <View className="flex-1 bg-paper">
      <ScrollView nestedScrollEnabled style={{ flex: 1 }}>
        <View className="gap-4 px-screen pb-4 pt-screen">
          <Text
            accessibilityRole="header"
            className="font-strong text-section text-ink"
          >
            Apply changes to
          </Text>
          <View
            accessibilityRole="radiogroup"
            className="overflow-hidden rounded-card border border-line bg-surface"
          >
            {scopeOptions
              .filter(({ value }) => !recurrence.endedOn || value === "past")
              .map(({ value, label }, index) => {
                const available =
                  value === "current"
                    ? currentCharges.some(({ date }) =>
                        previewRecurrenceEdit(
                          recurrence,
                          outcomes,
                          today,
                          review,
                          value,
                          date,
                        ),
                      )
                    : Boolean(
                        previewRecurrenceEdit(
                          recurrence,
                          outcomes,
                          today,
                          review,
                          value,
                        ),
                      );
                return (
                  <RadioOption
                    key={value}
                    label={label}
                    selected={scope === value}
                    disabled={saving || !available}
                    divided={index > 0}
                    onPress={() => setScope(value)}
                  />
                );
              })}
          </View>

          {scope === "current" && currentCharges.length > 1 && (
            <View className="gap-2">
              <Text
                accessibilityRole="header"
                className="font-emphasis text-body text-ink"
              >
                Choose a charge
              </Text>
              <View
                accessibilityRole="radiogroup"
                className="overflow-hidden rounded-card border border-line bg-surface"
              >
                {currentCharges.map(({ date }, index) => (
                  <RadioOption
                    key={date}
                    label={formatDateOnly(date)}
                    selected={currentDate === date}
                    divided={index > 0}
                    disabled={
                      saving ||
                      !previewRecurrenceEdit(
                        recurrence,
                        outcomes,
                        today,
                        review,
                        "current",
                        date,
                      )
                    }
                    onPress={() => setSelectedDate(date)}
                  />
                ))}
              </View>
            </View>
          )}

          {preview && (
            <ChargePreview
              preview={preview}
              currentCycle={scope === "current"}
              showFrequencyNote={
                (scope === "past" || scope === "current") &&
                review.rule.frequency !==
                  getCurrentSchedule(recurrence).frequency
              }
            />
          )}
        </View>
      </ScrollView>
      <View
        className="gap-2 border-t border-line bg-paper px-screen pt-3"
        style={{ paddingBottom: Math.max(bottom, 12) }}
      >
        <FieldError message={saveError} />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Button
              label="Cancel"
              variant="secondary"
              disabled={saving}
              onPress={() => router.back()}
            />
          </View>
          <View className="flex-[1.6]">
            <Button
              label={saving ? "Applying changes…" : "Apply changes"}
              disabled={saving || (!preview && !recurrence.pendingEdit)}
              onPress={() => {
                if (recurrence.pendingEdit) void apply({ id: recurrence.id });
                else if (scope && preview) {
                  void apply({
                    id: recurrence.id,
                    edit: review,
                    scope,
                    currentDate,
                    preview,
                  });
                }
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function useApplyRecurrenceEdit(kind: "bank" | "card", onDone: () => void) {
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  async function apply(request: Parameters<typeof saveRecurrenceEdit>[1]) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      const result = await saveRecurrenceEdit(kind, request);
      if (result === "saved") onDone();
      else
        setSaveError(
          "The charges changed. Review the updated preview before applying.",
        );
    } catch (error: unknown) {
      console.error("Lastro could not apply the recurrence edit.", error);
      setSaveError("Could not finish the edit. Try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return { apply, saveError, saving };
}

function RadioOption({
  label,
  selected,
  disabled,
  divided,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  divided: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-11 flex-row items-center gap-3 px-control py-2.5 active:opacity-75 ${divided ? "border-t border-line" : ""} ${selected ? "bg-mint" : ""}`}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        className={`size-5 items-center justify-center rounded-full border-2 ${disabled ? "border-line" : selected ? "border-forest" : "border-muted"}`}
      >
        {selected && (
          <View
            className={`size-2.5 rounded-full ${disabled ? "bg-line" : "bg-forest"}`}
          />
        )}
      </View>
      <Text
        className={`min-w-0 flex-1 text-body ${disabled ? "font-body text-muted" : "font-emphasis text-ink"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ChargePreview({
  preview,
  currentCycle,
  showFrequencyNote,
}: {
  preview: RecurrenceEditPreview;
  currentCycle: boolean;
  showFrequencyNote: boolean;
}) {
  const groups = [
    { label: "Posted charges", charges: preview.posted },
    { label: "Overdue charges", charges: preview.overdue },
    {
      label: currentCycle ? "Current charge" : "Upcoming charges",
      charges: preview.future,
      continues: preview.continues,
    },
    {
      label: "Replaced schedule",
      charges: preview.replaced,
      continues: preview.replaced.length === 3,
    },
  ].filter(({ charges }) => charges.length > 0);

  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-emphasis text-body text-ink"
      >
        Charge preview
      </Text>
      <Card>
        {groups.map(({ label, charges, continues }, index) => (
          <View
            key={label}
            className={index > 0 ? "mt-3 border-t border-line pt-3" : ""}
          >
            <Text
              accessibilityRole="header"
              className="font-emphasis text-caption text-muted"
            >
              {label}
            </Text>
            {charges.slice(0, 3).map(({ date, newDate, amountInCents }) => (
              <View key={date} className="flex-row items-center gap-3 pt-2">
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="font-emphasis text-body text-ink">
                    {formatDateOnly(newDate ?? date)}
                  </Text>
                  {newDate && newDate !== date && (
                    <Text className="font-body text-caption text-muted">
                      {`Moved from ${formatDateOnly(date)}`}
                    </Text>
                  )}
                </View>
                <Text className="max-w-[48%] text-right font-emphasis text-body text-forest">
                  {formatBrlAmount(amountInCents)}
                </Text>
              </View>
            ))}
            {(charges.length > 3 || continues) && (
              <Text className="pt-2 font-body text-caption text-muted">
                {continues
                  ? "And subsequent charges"
                  : `And ${charges.length - 3} more charges`}
              </Text>
            )}
          </View>
        ))}
      </Card>
      {showFrequencyNote && (
        <Text className="font-body text-caption text-muted">
          Frequency changes apply to all charges or future charges only.
        </Text>
      )}
    </View>
  );
}
