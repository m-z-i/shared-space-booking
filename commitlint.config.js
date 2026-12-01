export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      1,
      'always',
      [
        'auth',
        'booking',
        'checkin',
        'notifications',
        'admin',
        'profile',
        'pwa',
        'i18n',
        'db',
        'ci',
        'docs',
        'harness',
        'deps',
      ],
    ],
    'body-max-line-length': [0],
  },
};
