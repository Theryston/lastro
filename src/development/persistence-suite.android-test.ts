const cases = [
  {
    name: "recurrence edit scope test",
    run: async () =>
      (
        await import("../features/fixed-costs/recurrence-edit.android-test")
      ).testRecurrenceEditScopes(),
  },
  {
    name: "recurrence edit recovery test",
    run: async () =>
      (
        await import("../features/fixed-costs/recurrence-edit.android-test")
      ).testRecurrenceEditReopen(),
  },
  {
    name: "SQLite backup and restore test",
    run: async () =>
      (
        await import("../features/backup/database-backup.android-test")
      ).testDatabaseBackupAndRestore(),
  },
  {
    name: "credit card first charge date statement boundary test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence-entry.android-test")
      ).testCreditCardRecurrenceFirstChargeDate(),
  },
  {
    name: "bank account onboarding persistence test",
    run: async () =>
      (
        await import("../features/onboarding/onboarding.android-test")
      ).testBankAccountOnboardingReopen(),
  },
  {
    name: "credit card onboarding persistence test",
    run: async () =>
      (
        await import("../features/onboarding/onboarding.android-test")
      ).testCreditCardOnboardingReopen(),
  },
  {
    name: "starter category catalog test",
    run: async () =>
      (
        await import("../features/categories/category-catalog.android-test")
      ).testStarterCategoryCatalogReopen(),
  },
  {
    name: "custom category catalog test",
    run: async () =>
      (
        await import("../features/categories/category-catalog.android-test")
      ).testCustomCategoryCatalogReopen(),
  },
  {
    name: "bank transaction categories test",
    run: async () =>
      (
        await import("../features/bank-transactions/bank-transaction-category.android-test")
      ).testBankTransactionCategoriesReopen(),
  },
  {
    name: "category edits on saved bank transactions test",
    run: async () =>
      (
        await import("../features/bank-transactions/bank-transaction-category.android-test")
      ).testCategoryEditsOnSavedBankTransactionsReopen(),
  },
  {
    name: "category catalog upgrade test",
    run: async () =>
      (
        await import("../features/categories/category-upgrade.android-test")
      ).testCategoryCatalogUpgradeReopen(),
  },
  {
    name: "unused category deletion test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testUnusedCategoryDeletionReopen(),
  },
  {
    name: "historical category deletion test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testHistoricalCategoryDeletionReopen(),
  },
  {
    name: "active recurrence category deletion guard test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testActiveRecurrencesBlockCategoryDeletionReopen(),
  },
  {
    name: "category replacement confirmation test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testCategoryReplacementConfirmationReopen(),
  },
  {
    name: "bank and card category replacement test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testCategoryReplacementReopen(),
  },
  {
    name: "interrupted category replacement test",
    run: async () =>
      (
        await import("../features/categories/category-deletion.android-test")
      ).testInterruptedCategoryReplacementReopen(),
  },
  {
    name: "bank recurrence archive test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-management.android-test")
      ).testBankRecurrenceArchiveReopen(),
  },
  {
    name: "bank recurrence ending test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-management.android-test")
      ).testBankRecurrenceEndingReopen(),
  },
  {
    name: "bank recurrence category test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-management.android-test")
      ).testBankRecurrenceCategoryReopen(),
  },
  {
    name: "optional bank recurrence category test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-management.android-test")
      ).testOptionalBankRecurrenceCategoryReopen(),
  },
  {
    name: "bank recurrence skip test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-skip.android-test")
      ).testBankRecurrenceSkipReopen(),
  },
  {
    name: "monthly bank fixed costs test",
    run: async () =>
      (
        await import("../features/bank-recurrences/monthly-fixed-costs.android-test")
      ).testMonthlyFixedCosts(),
  },
  {
    name: "monthly card and bank fixed costs test",
    run: async () =>
      (
        await import("../features/fixed-costs/monthly-fixed-costs.android-test")
      ).testMonthlyCardAndBankFixedCosts(),
  },
  {
    name: "bank statement recurrence test",
    run: async () =>
      (
        await import("../features/bank-accounts/bank-statement.android-test")
      ).testBankStatementRecurrencesReopen(),
  },
  {
    name: "bank transaction update test",
    run: async () =>
      (
        await import("../features/bank-transactions/bank-transaction-update.android-test")
      ).testBankTransactionUpdateReopen(),
  },
  {
    name: "persistence test",
    run: async () =>
      (
        await import("../shared/persistence/local-database.android-test")
      ).testLocalDatabaseReopen(),
  },
  {
    name: "bank account persistence test",
    run: async () =>
      (
        await import("../features/bank-accounts/bank-account-collection.android-test")
      ).testBankAccountDatabaseReopen(),
  },
  {
    name: "credit card persistence test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-collection.android-test")
      ).testCreditCardDatabaseReopen(),
  },
  {
    name: "credit card recurrence save test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceSaveReopen(),
  },
  {
    name: "credit card recurrence interrupted posting test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceSaveAfterInterruptedPosting(),
  },
  {
    name: "future credit card recurrence save test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testFutureCreditCardRecurrenceSaveReopen(),
  },
  {
    name: "credit card purchase persistence test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-purchase-collection.android-test")
      ).testCreditCardPurchaseDatabaseReopen(),
  },
  {
    name: "credit card purchase edit and delete test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-purchase-collection.android-test")
      ).testCreditCardPurchaseEditAndDeleteReopen(),
  },
  {
    name: "one-off credit card purchase categories test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-purchase-collection.android-test")
      ).testOneOffCreditCardPurchaseCategoriesReopen(),
  },
  {
    name: "credit card statement payment test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment.android-test")
      ).testCreditCardStatementBalance(),
  },
  {
    name: "credit card statement payment save and reopen test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementPaymentSaveReopen(),
  },
  {
    name: "credit card statement interrupted payment test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementPaymentInterruptedSaveReopen(),
  },
  {
    name: "credit card statement excess allocation test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment.android-test")
      ).testCreditCardStatementExcessAllocation(),
  },
  {
    name: "credit card statement held credit test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment.android-test")
      ).testCreditCardStatementHeldCredit(),
  },
  {
    name: "credit card statement excess payment and reopen test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementExcessReopen(),
  },
  {
    name: "credit card statement payment corrections and reopen test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementPaymentCorrectionsReopen(),
  },
  {
    name: "credit card statement payment edit date and account test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementPaymentEditDateAndAccountReopen(),
  },
  {
    name: "credit card statement advance and reopen test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-save.android-test")
      ).testCreditCardStatementAdvanceReopen(),
  },
  {
    name: "credit card statement payment first account test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement-payment-first-account.android-test")
      ).testCreditCardStatementPaymentFirstAccountReopen(),
  },
  {
    name: "credit card statement forecast test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement.android-test")
      ).testCreditCardStatementForecastReopen(),
  },
  {
    name: "credit card statement closing test",
    run: async () =>
      (
        await import("../features/credit-cards/credit-card-statement.android-test")
      ).testCreditCardStatementClosingReopen(),
  },
  {
    name: "bank transaction deletion test",
    run: async () =>
      (
        await import("../features/bank-transactions/bank-transaction-deletion.android-test")
      ).testBankTransactionDeletionReopen(),
  },
  {
    name: "bank transaction persistence test",
    run: async () =>
      (
        await import("../features/bank-transactions/bank-transaction-collection.android-test")
      ).testBankTransactionDatabaseReopen(),
  },
  {
    name: "bank recurrence persistence test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-collection.android-test")
      ).testBankRecurrenceDatabaseReopen(),
  },
  {
    name: "bank recurrence confirmation test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-confirmation.android-test")
      ).testBankRecurrenceConfirmationReopen(),
  },
  {
    name: "bank recurrence correction and undo test",
    run: async () =>
      (
        await import("../features/bank-recurrences/bank-recurrence-correction.android-test")
      ).testBankRecurrenceCorrectionReopen(),
  },
  {
    name: "credit card recurrence catch-up test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceCatchUpReopen(),
  },
  {
    name: "credit card recurrence category change test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceCategoryChangeReopen(),
  },
  {
    name: "uncategorized credit card recurrence save test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testUncategorizedCreditCardRecurrenceSaveReopen(),
  },
  {
    name: "optional credit card recurrence category change test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testOptionalCreditCardRecurrenceCategoryChangeReopen(),
  },
  {
    name: "credit card recurrence end test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceEndReopen(),
  },
  {
    name: "credit card recurrence skip test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceSkipReopen(),
  },
  {
    name: "credit card recurrence removal test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testCreditCardRecurrenceRemovalReopen(),
  },
  {
    name: "future credit card recurrence restore test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testFutureCreditCardRecurrenceRestoreReopen(),
  },
  {
    name: "due credit card recurrence restore test",
    run: async () =>
      (
        await import("../features/credit-card-recurrences/credit-card-recurrence.android-test")
      ).testDueCreditCardRecurrenceRestoreReopen(),
  },
];

export async function runPersistenceSuite() {
  for (const { name, run } of cases) {
    try {
      await run();
      console.info(`Lastro ${name} passed.`);
    } catch (error: unknown) {
      console.error(`Lastro ${name} failed.`, error);
    }
  }
}
