import type { CapacitorConfig } from "@capacitor/cli";

// التطبيق يعرض الموقع الحي، فكل نشر على الخادم يصل لاعبي التطبيق بدون نسخة جديدة في المتاجر.
// عند تغيير النطاق: غيّر HOST هنا وفي www/offline.html و android/app/build.gradle و ios/App/App/App.entitlements
const HOST = "barq-alhuruf-cvst5j.cranl.net";
// للاختبار فقط: خادم محلي بدل الموقع الحي، مثل http://10.0.2.2:3000
const TEST = process.env.NAWA_URL;

const config: CapacitorConfig = {
  appId: "com.nawagames.app",
  appName: "ألعاب نوى",
  webDir: "www",
  backgroundColor: "#08302e",
  server: { url: TEST || `https://${HOST}`, cleartext: !!TEST, errorPath: "offline.html" },
  android: { minWebViewVersion: 111, minHuaweiWebViewVersion: 12 },
  ios: { contentInset: "never" },
  plugins: { SystemBars: { insetsHandling: "native", initialViewportFitValueHint: "cover", style: "DARK" } },
};

export default config;
