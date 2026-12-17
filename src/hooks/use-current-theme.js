import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";

const emptySubscribe = () => () => {};

export const useCurrentTheme = () => {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const { resolvedTheme } = useTheme();

  if (!mounted) {
    return "light";
  }

  return resolvedTheme === "dark" ? "dark" : "light";
};
