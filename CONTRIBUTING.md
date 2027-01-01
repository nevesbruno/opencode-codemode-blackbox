# Contributing

Thank you for contributing to `opencode-codemode-blackbox`.

## Code of conduct

Respect and technical collaboration are expected. Offenses, harassment, discrimination or
exposure of personal data are grounds for removing the contribution. This
project follows the [Contributor Covenant v2.1](https://www.contributor-covenant.org/version/2/1/code_of_conduct/).

## Process

1. Open an issue describing the problem or proposal before new code.
2. Create a branch from `main` with a short prefix (`feat/`, `fix/`, `docs/`, `chore/`).
3. Write commits in Conventional Commits format (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`), in English.
4. Run the gates before opening the PR:

```bash
bun test
bun run typecheck
bun run validate:gui
```

5. Every behavior, contract or API change updates documentation in the same PR: `README.md`, `docs/` and `CHANGELOG.md`.
6. The PR is opened as draft or with a description explaining motivation, change, gate evidence and risks.
7. Every contribution is reviewed by an agent other than the author before merge.

## License

By contributing, you agree that your contribution will be licensed under the [MIT license](LICENSE).
