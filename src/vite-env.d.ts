/// <reference types="vite/client" />

interface Window {
  google: {
    accounts: {
      oauth2: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          include_granted_scopes?: boolean;
          callback: (response: { access_token?: string; expires_in?: number | string; scope?: string; error?: string }) => void;
          error_callback?: (error: { type?: string }) => void;
        }) => {
          requestAccessToken: (options?: { prompt?: string }) => void;
        };
      };
    };
  };
}
declare const __DINER_BUILD__: string;
