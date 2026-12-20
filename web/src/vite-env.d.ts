/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** GoatCounter site code for cookieless page counts. Unset means no counting. */
  readonly VITE_GOATCOUNTER_CODE?: string;
}
