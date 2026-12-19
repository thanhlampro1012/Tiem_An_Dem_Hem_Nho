const config = {
  appId: 'com.midnightalley.bistro',
  appName: 'Tiệm Ăn Đêm Hẻm Nhỏ',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#120d0a'
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#120d0a',
      showSpinner: false
    }
  }
};

export default config;
