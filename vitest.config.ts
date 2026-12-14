import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

const alias = {
  "@": path.resolve(import.meta.dirname, "client/src"),
  "@shared": path.resolve(import.meta.dirname, "shared"),
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "server",
          environment: "node",
          globals: true,
          include: ["shared/**/*.test.ts", "server/**/*.test.ts", "importer/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "client",
          environment: "jsdom",
          globals: true,
          include: ["client/src/**/*.test.{ts,tsx}"],
          setupFiles: ["client/src/test-setup.ts"],
        },
      },
    ],
  },
});
