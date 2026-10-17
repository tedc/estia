# Agenti AI (MCP)

> **Previsto (fase 7).** Niente di questo esiste ancora: qui c'è il progetto, per non costruire
> nel frattempo qualcosa che lo renda difficile.

- Un server MCP che espone **gli stessi casi d'uso dell'API**, con gli stessi permessi: un agente
  agisce sempre per conto di una persona e non vede più di lei.
- Ambiti ristretti per strumento (lettura del registro di una classe, bozza di un verbale…).
- Le azioni che modificano atti (voti, assenze, documenti) producono **bozze** che una persona
  conferma; ogni azione va in `audit_log` con `actorKind: 'agent'`.
- Vincoli su dati personali e fornitori: `docs/rules/privacy-ai.md`.
