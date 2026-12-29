import antfu from "@antfu/eslint-config";

export default antfu(
  {
    type: "lib",
    typescript: true,
    stylistic: {
      indent: 2,
      semi: true,
      quotes: "double",
    },
    ignores: [
      "dist/**",
      "coverage/**",
      "node_modules/**",
      "pnpm-lock.yaml",
      ".git/**",
      ".vscode/**",
      "*.env",
      ".env*",
      "docs/**",
      "README.md",
      ".github/**",
    ],
  },
  {
    rules: {
      "ts/no-redeclare": "off",
      "ts/consistent-type-definitions": ["error", "type"],
      "no-console": ["warn"],
      "antfu/no-top-level-await": "off",
      "node/prefer-global/process": "off",
      "node/no-process-env": ["error"],
      "vitest/prefer-lowercase-title": "off",
      "unicorn/filename-case": [
        "error",
        {
          case: "camelCase",
          ignore: [
            "README.md",
            "CONTRIBUTING.md",
            "CHANGELOG.md",
            "AGENTS.md",
            "__test__",
            ".*\\.ya?ml$",
            ".*\\.json$",
          ],
        },
      ],
      "jsdoc/check-param-names": [
        "warn",
        {
          checkDestructured: false,
        },
      ],
      "jsdoc/require-param": [
        "warn",
        {
          checkDestructured: false,
        },
      ],
    },
  },
  {
    files: ["examples/**/*"],
    rules: {
      "no-console": "off",
      "node/no-process-env": "off",
      "jsdoc/require-jsdoc": "off",
      "jsdoc/require-param": "off",
      "jsdoc/require-returns": "off",
    },
  },
  {
    files: ["**/*.md", "**/*.md/*.ts", "README.md"],
    rules: {
      "no-console": "off",
      "node/no-process-env": "off",
    },
  },
  {
    files: ["tsdown.config.ts", "vitest.config.ts"],
    rules: {
      "node/no-process-env": "off",
    },
  },
);
