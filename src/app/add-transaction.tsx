import { useRouter } from "expo-router";
import { Text } from "react-native";

import { Button } from "../shared/ui/button";
import { Card } from "../shared/ui/card";
import { Page } from "../shared/ui/page";

export default function AddTransactionScreen() {
  const router = useRouter();

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  return (
    <Page title="Add transaction" includeBottomInset>
      <Card>
        <Text className="font-body text-body text-muted">
          Transaction entry is unavailable.
        </Text>
      </Card>
      <Button label="Back" variant="secondary" onPress={goBack} />
    </Page>
  );
}
