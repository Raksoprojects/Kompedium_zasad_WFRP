import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serwuje repo projektowe pod /Kompedium_zasad_WFRP/.
export default defineConfig({
  base: "/Kompedium_zasad_WFRP/",
  plugins: [
    svelte(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icon-192.png", "icon-512.png"],
      manifest: {
        name: "Kompendium WFRP",
        short_name: "Kompendium",
        description: "Kompendium zasad i wiedzy Warhammer Fantasy Roleplay 4ed",
        theme_color: "#7f1d1d",
        background_color: "#15130f",
        display: "standalone",
        orientation: "any",
        lang: "pl",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}", "data/index.json"],
        // index.json (wszystkie wpisy) przekracza domyślne 2 MiB – musi być w precache, by działać offline.
        maximumFileSizeToCacheInBytes: 32 * 1024 * 1024,
        // Zaszyfrowane oryginały: pobierane na żądanie, potem dostępne offline.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes("/data/orig/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "oryginaly", expiration: { maxEntries: 400 } }
          },
          {
            urlPattern: ({ url }) => url.pathname.includes("/data/quotes/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "cytaty", expiration: { maxEntries: 100 } }
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith("/data/index.json"),
            handler: "NetworkFirst",
            options: { cacheName: "indeks", networkTimeoutSeconds: 3 }
          }
        ]
      }
    })
  ],
  build: { target: "es2020", sourcemap: false }
});
