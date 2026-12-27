// Catches names that do not exist, which the build lets through and only show up as a crash on someone's phone
import globals from 'globals'
import react from 'eslint-plugin-react'
import hooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist', 'dist-demo', 'public', 'landing'] },
  {
    files: ['**/*.{js,jsx,mjs}'],
    plugins: { react, 'react-hooks': hooks },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-undef': 'error', 'no-const-assign': 'error', 'no-dupe-keys': 'error', 'react/jsx-no-undef': 'error', 'react/jsx-uses-vars': 'error', 'react-hooks/rules-of-hooks': 'error' },
  },
]
