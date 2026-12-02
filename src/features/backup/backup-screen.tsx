import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Alert, BackHandler, Text, View } from "react-native";

import {
  InvalidDatabaseBackupError,
  NewerDatabaseBackupError,
} from "../../shared/persistence/database-backup-format";
import { BackLink } from "../../shared/ui/back-link";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";
import { exportBackup, restoreBackup } from "./database-backup";

function confirmRestore(fileName: string) {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      "Replace your current data?",
      `Restoring ${fileName} will replace all Lastro data on this device. You can export your current data before restoring.`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Replace data",
          style: "destructive",
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

type Operation = "export" | "restore";
type Feedback = { message: string; error?: boolean };

export default function BackupScreen() {
  const router = useRouter();
  const busy = useRef(false);
  const [operation, setOperation] = useState<Operation>();
  const [feedback, setFeedback] = useState<Feedback>();

  async function run(action: Operation) {
    if (busy.current) return;
    busy.current = true;
    setOperation(action);
    setFeedback(undefined);
    const back = BackHandler.addEventListener("hardwareBackPress", () => true);
    try {
      if (action === "restore") {
        await restoreBackup(confirmRestore);
      } else if (await exportBackup()) {
        setFeedback({ message: "Backup exported." });
      }
    } catch (error) {
      const knownError =
        error instanceof InvalidDatabaseBackupError ||
        error instanceof NewerDatabaseBackupError;
      setFeedback({
        error: true,
        message: knownError
          ? error.message
          : action === "export"
            ? "Could not export the backup. Try again."
            : "Could not restore the backup. Your current data is still on this device.",
      });
    } finally {
      back.remove();
      setOperation(undefined);
      busy.current = false;
    }
  }

  return (
    <Page
      includeBottomInset
      navigation={
        <BackLink
          label="Back"
          accessibilityLabel="Go back"
          disabled={operation !== undefined}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/");
          }}
        />
      }
    >
      <Text
        accessibilityRole="header"
        className="font-emphasis text-section text-ink"
      >
        Backup &amp; Restore
      </Text>
      <Card>
        <View className="gap-3">
          <Text className="font-body text-body text-ink">
            The SQLite backup contains all your Lastro data and has no password.
            Keep it somewhere you trust.
          </Text>
          <Button
            label={
              operation === "export" ? "Exporting backup…" : "Export backup"
            }
            disabled={operation !== undefined}
            onPress={() => void run("export")}
          />
        </View>
      </Card>
      <Card>
        <View className="gap-3">
          <Text className="font-body text-body text-ink">
            Restoring a backup replaces the Lastro data on this device.
          </Text>
          <Button
            label={
              operation === "restore" ? "Restoring backup…" : "Restore backup"
            }
            variant="secondary"
            disabled={operation !== undefined}
            onPress={() => void run("restore")}
          />
        </View>
      </Card>
      {feedback && (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole={feedback.error ? "alert" : undefined}
          className={`font-body text-body ${feedback.error ? "text-negative" : "text-positive"}`}
        >
          {feedback.message}
        </Text>
      )}
    </Page>
  );
}
