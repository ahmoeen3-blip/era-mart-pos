export {};

declare global {
  interface Window {
    eraMartDesktop?: {
      platform: string;
      version: string;
      offline: {
        queueSale: (apiBase: string, authToken: string, payload: unknown) => Promise<{ id: string }>;
        countPending: () => Promise<number>;
        listPending: () => Promise<
          {
            id: string;
            api_base: string;
            payload: string;
            created_at: string;
            status: "PENDING" | "SYNCED";
            last_error?: string | null;
            synced_invoice_no?: string | null;
          }[]
        >;
        sync: () => Promise<{ synced: number; failed: number; errors: string[] }>;
        clearSynced: () => Promise<void>;
      };
    };
  }
}
