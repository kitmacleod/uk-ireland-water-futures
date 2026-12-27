import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import globals from "globals";

export default [
  { ignores: ["site/vendor/", "site/_site/", "site/.quarto/", "raw/"] },
  js.configs.recommended,
  {
    files: ["site/app/**/*.js"],
    ...jsdoc.configs["flat/recommended-typescript-flavor-error"],
  },
  {
    files: ["site/app/**/*.js"],
    languageOptions: { globals: { ...globals.browser, L: "readonly" } },
    rules: {
      complexity: ["error", 12],
      eqeqeq: "error",
      "max-depth": ["error", 3],
      "no-var": "error",
      "prefer-const": "error",
      // The html tag escapes values. Only setHtml may write markup to the page.
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]",
          message: "Use setHtml() with an html`…` template, which escapes its values.",
        },
      ],
      // Types carry most of the meaning, so descriptions are asked for only where they add to it.
      "jsdoc/reject-any-type": "off", // JSON files are typed where they are used.
      "jsdoc/require-jsdoc": "off",
      "jsdoc/require-param-description": "off",
      "jsdoc/require-returns": "off",
      "jsdoc/require-returns-description": "off",
      "jsdoc/require-throws-type": "off",
      "jsdoc/tag-lines": "off",
    },
  },
  { files: ["site/app/dom.js"], rules: { "no-restricted-syntax": "off" } },
  {
    files: ["tests/**/*.mjs", "*.js"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
