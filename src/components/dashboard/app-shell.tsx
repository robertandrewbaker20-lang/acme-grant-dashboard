import { readAppConfig } from "@/lib/env";
import { AppShellClient } from "./app-shell-client";

export function AppShell({ children }: { children: React.ReactNode }) {
  const config = readAppConfig();

  return (
    <AppShellClient
      demo={config.ok && config.mode === "demo"}
      authRequired={config.ok && config.authRequired}
      configMessage={config.ok ? null : config.message}
    >
      {children}
    </AppShellClient>
  );
}
