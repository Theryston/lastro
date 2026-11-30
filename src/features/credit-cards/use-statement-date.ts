import { useEffect, useState } from "react";
import { AppState } from "react-native";

export function useStatementDate() {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    function updateDate() {
      clearTimeout(timer);
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 0);
      setToday(now);
      timer = setTimeout(updateDate, nextMidnight.getTime() - now.getTime());
    }

    updateDate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") updateDate();
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
