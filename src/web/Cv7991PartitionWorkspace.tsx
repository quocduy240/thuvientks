import React, { useCallback, useEffect, useState } from "react";
import type { Cv7991HealthStats } from "../shared/types";
import { fetchCv7991Health } from "./cv7991ApiClient";
import { AppLayout, type Cv7991Screen } from "./components/AppLayout";
import { BankPage } from "./pages/BankPage";
import { BuilderPage } from "./pages/BuilderPage";
import { AdminPage } from "./pages/AdminPage";

interface Cv7991PartitionWorkspaceProps {
  initialScreen?: Cv7991Screen;
}

export const Cv7991PartitionWorkspace: React.FC<Cv7991PartitionWorkspaceProps> = ({
  initialScreen = "bank",
}) => {
  const [activeScreen, setActiveScreen] = useState<Cv7991Screen>(initialScreen);
  const [stats, setStats] = useState<Cv7991HealthStats | null>(null);

  const refreshStats = useCallback(() => {
    fetchCv7991Health()
      .then((res) => setStats(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  return (
    <AppLayout
      activeScreen={activeScreen}
      onChangeScreen={setActiveScreen}
      stats={stats}
    >
      {activeScreen === "bank" && <BankPage />}
      {activeScreen === "builder" && <BuilderPage />}
      {activeScreen === "admin" && <AdminPage onDataUpdated={refreshStats} />}
    </AppLayout>
  );
};
