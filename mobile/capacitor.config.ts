import type { CapacitorConfig } from "@capacitor/cli";

// الصفحات داخل التطبيق (يبنيها build.mjs في dist)، والخادم للغرف والحسابات والشات.
// للاختبار فقط: NAWA_URL خادم محلي بلا تشفير مثل http://10.0.2.2:3000
const TEST = !!process.env.NAWA_URL;

const config: CapacitorConfig = {
  appId: "com.nawagames.app",
  appName: "ألعاب نوى",
  webDir: "dist",
  backgroundColor: "#08302e",
  server: { errorPath: "update.html", ...(TEST && { cleartext: true, androidScheme: "http" }) },
  android: { minWebViewVersion: 111, minHuaweiWebViewVersion: 12 },
  ios: { contentInset: "never" },
  plugins: { SystemBars: { insetsHandling: "native", initialViewportFitValueHint: "cover", style: "DARK" } },
};

export default config;
