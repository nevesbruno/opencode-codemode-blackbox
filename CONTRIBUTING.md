# Colaboração

Obrigado por contribuir com o `opencode-codemode-blackbox`.

## Código de conduta

Espera-se respeito e colaboração técnica. Ofensas, assédio, discriminação ou
exposição de dados pessoais são motivos para remoção da contribuição. Este
projeto segue o [Contributor Covenant v2.1](https://www.contributor-covenant.org/pt-br/version/2/1/code_of_conduct/).

## Processo

1. Abra uma issue descrevendo o problema ou a proposta antes de código novo.
2. Crie uma branch a partir de `main` com prefixo curto (`feat/`, `fix/`, `docs/`, `chore/`).
3. Escreva commits no formato Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`), em PT-BR quando o restante do histórico estiver em PT-BR.
4. Rode os gates antes de abrir o PR:

```bash
bun test
bun run typecheck
bun run validate:gui
```

5. Toda mudança de comportamento, contrato ou API atualiza a documentação no mesmo PR: `README.md`, `docs/` e `CHANGELOG.md`.
6. O PR sai como draft ou com descrição explicando motivação, mudança, evidências dos gates e riscos.
7. Toda contribuição passa por revisão de um agente diferente do autor antes do merge.

## Licença

Ao contribuir, você concorda que sua contribuição será licenciada sob a [licença MIT](LICENSE).
