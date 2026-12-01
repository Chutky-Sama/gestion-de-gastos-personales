import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.neonkakeibo.app',
  appName: 'Neon Kakeibo',
  webDir: 'dist',
  android: {
    backgroundColor: '#0b1220',
    allowMixedContent: false,
  },
};

export default config;
