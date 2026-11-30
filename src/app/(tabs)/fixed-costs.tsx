import { Text } from "react-native";

import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";

export default function FixedCostsScreen() {
  return (
    <Page title="Fixed costs">
      <Card>
        <Text className="font-body text-body text-muted">
          No fixed costs yet.
        </Text>
      </Card>
    </Page>
  );
}
