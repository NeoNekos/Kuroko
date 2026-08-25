import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";

export default defineConfig({
    plugins: [solidPlugin(), tailwindcss()],
    server: {
        port: 12701,
        proxy: {
            "/health": "http://127.0.0.1:12700",
            "/api": "http://127.0.0.1:12700",
            "/v1": "http://127.0.0.1:12700",
        },
    },
    build: {
        target: "esnext",
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
});
