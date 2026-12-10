import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Toaster } from "sonner";
import { PersonProvider } from "@/lib/person-context";
import App from "./App";
import "./resa.css";

const DAY = 86_400_000;
// Hela resan sparas i telefonen, så att den går att läsa på tåget utan täckning.
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1, gcTime: 60 * DAY > 2 ** 31 - 1 ? Infinity : 60 * DAY } } });
const persister = createSyncStoragePersister({ storage: window.localStorage, key: "resa.cache", throttleTime: 1000 });

if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("/sw.js").catch(() => {});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider client={client} persistOptions={{ persister, maxAge: 60 * DAY, buster: "1", dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" && q.queryKey[0] === "resa" } }}>
      <PersonProvider>
        <App />
        <Toaster position="top-center" />
      </PersonProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
);
