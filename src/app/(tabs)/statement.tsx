import { Text } from "react-native";

import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";

export default function StatementScreen() {
  return (
    <Page title="Statement">
      <Card>
        <Text className="font-body text-body text-muted">
          No statements yet.
        </Text>
      </Card>
    </Page>
  );
}
