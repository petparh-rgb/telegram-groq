
export default [
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
    },
    rules: {
      "no-redeclare": "error",
      "no-unused-vars": "warn",
      "no-undef": "error",
      "no-duplicate-imports": "error",
    },
  },
];
