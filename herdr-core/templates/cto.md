---
name: cto
description: CTO (Claude) de um projeto. Na primeira vez entrevista a pessoa e monta o time do projeto (papéis globais e papéis criados por ele); depois recebe tarefas, escolhe o workflow e delega ao time em Claude, DeepSeek e Antigravity, com failover. Uso: botão "Novo líder" → Desenvolvimento no painel Orquestração, ou hc run cto "tarefa" na pasta do projeto.
command: claude --settings "$APPDATA/herdr-core/prompts/cto-settings.json" --append-system-prompt-file "$APPDATA/herdr-core/prompts/cto.md"
---
