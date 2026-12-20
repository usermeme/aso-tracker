/** Conventional Commits, without line limits in the body and footer: Dependabot puts release notes and long links there. */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
