const config = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {
      // The defaults no longer cover iPhones that can't run the latest iOS.
      overrideBrowserslist: ["defaults", "safari >= 15", "ios_saf >= 15"],
    },
  },
};

module.exports = config;
