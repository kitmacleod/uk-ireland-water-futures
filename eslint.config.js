import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  { ignores: ["site/vendor/", "site/js/", "site/_site/", "site/.quarto/", "raw/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["site/app/**/*.ts"],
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
    },
  },
  { files: ["site/app/dom.ts"], rules: { "no-restricted-syntax": "off" } },
  { files: ["*.js"], languageOptions: { globals: globals.node } },
];
