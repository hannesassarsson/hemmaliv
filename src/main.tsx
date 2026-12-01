import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Toaster } from "sonner";
import App from "./App";
import { PersonProvider } from "./lib/person-context";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    // gcTime måste vara minst lika lång som maxAge nedan för att sparad data ska användas.
    queries: { staleTime: 10_000, retry: 1, gcTime: 1000 * 60 * 60 * 24 },
  },
});

// Listorna sparas i telefonen så att appen visar dem direkt, även utan täckning.
const OFFLINE_KEYS = new Set(["shopping", "todos", "mealPlan", "mealIdeas", "shoppingHistory"]);
const persister = createSyncStoragePersister({
  storage: typeof window !== "undefined" ? window.localStorage : undefined,
  key: "hemma.cache",
  throttleTime: 1000,
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 24 * 7,
        buster: "1",
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" && OFFLINE_KEYS.has(String(query.queryKey[0])),
        },
      }}
    >
      <PersonProvider>
        <App />
        <Toaster position="top-center" />
      </PersonProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
);
