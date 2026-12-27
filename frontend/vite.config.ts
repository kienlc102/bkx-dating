import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    proxy: {
      "/api": {
        target: process.env.BKX_API_PROXY_TARGET ?? "http://localhost:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
        configure(proxy) {
          proxy.on("proxyReq", (outgoing, incoming) => {
            outgoing.removeHeader("x-bkx-proxy")
            outgoing.removeHeader("x-bkx-client-ip")
            if (process.env.BKX_PROXY_SECRET && incoming.socket.remoteAddress) {
              outgoing.setHeader("x-bkx-proxy", process.env.BKX_PROXY_SECRET)
              outgoing.setHeader("x-bkx-client-ip", incoming.socket.remoteAddress)
            }
          })
        },
      },
    },
  },
})
