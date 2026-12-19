# Verificações automáticas

Rode tudo com `npm run verificar`. A CI do GitHub roda o mesmo comando em todo push e pull request.

| Verificação                                       | Comando                    | O que pega                                                                                                                                                                            |
| ------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipagem estrita (TypeScript)                      | `npm run tipos`            | Dados do tipo errado, como guardar texto onde se espera número, ou usar algo que pode estar vazio sem checar antes (ex.: pegar o primeiro item de uma lista que pode não ter nenhum). |
| Linter (ESLint + typescript-eslint, modo estrito) | `npm run lint`             | Descuidos comuns: promessa esquecida sem `await`, conta com valor que pode ser `undefined`, variável não usada, comparação suspeita.                                                  |
| Formatador (Prettier)                             | `npm run formatacao`       | Código fora do padrão de formatação. Corrija com `npm run formatar`. Deixa as mudanças fáceis de revisar.                                                                             |
| Testes (Vitest)                                   | `npm run testes`           | Confirmam que cada caso do `CASOS.md` dá o resultado esperado. O nome de cada teste começa com o id do caso (ex.: `C08`).                                                             |
| CI (GitHub Actions)                               | `.github/workflows/ci.yml` | Roda tudo acima sozinha no GitHub. Com a proteção da branch `main` ligada, impede juntar código que quebra alguma verificação.                                                        |
