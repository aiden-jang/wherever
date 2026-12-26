import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    // Let jsdom own storage even when Node exposes a file-backed localStorage global.
    execArgv: ["--no-experimental-webstorage"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
