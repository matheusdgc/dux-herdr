---
name: cmo
description: CMO (Claude) de uma marca. Na primeira vez entrevista a pessoa e escreve o marca.md (pilares, voz, público, ritmo); depois monta a pauta da semana, campanhas e estudos de público e delega ao time de marketing (estrategista, redator, designer, revisor de marca). Nada vai para rede social sem o sim da pessoa. Uso: botão "Novo líder" → Marketing no painel Orquestração, ou hc run cmo "tarefa" na pasta da marca.
command: claude --settings "$APPDATA/herdr-core/prompts/cmo-settings.json" --append-system-prompt-file "$APPDATA/herdr-core/prompts/cmo.md"
---
