import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { getLocalDateKey } from "../finance/local-date";

const maxDateCheckDelay = 60_000;

export function useLocalToday() {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let observedDay: string | undefined;

    function updateDate(refresh = false) {
      clearTimeout(timer);
      const now = new Date();
      const day = getLocalDateKey(now);
      if (refresh || day !== observedDay) {
        observedDay = day;
        setToday(now);
      }

      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 0);
      timer = setTimeout(
        updateDate,
        Math.min(maxDateCheckDelay, nextMidnight.getTime() - now.getTime()),
      );
    }

    updateDate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") updateDate(true);
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
