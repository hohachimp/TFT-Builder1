@echo off
cd /d D:\ClaudeAgents\TFT-Builder1

rem CLAUDE_CODE_OAUTH_TOKEN lives in this untracked file as a single line:
rem   CLAUDE_CODE_OAUTH_TOKEN=<token from `claude setup-token`>
rem Never committed, never pasted into chat -- same handling as .env secrets.
if not exist ".claude-agent\token.env" (
    echo ERROR: .claude-agent\token.env is missing. Run "claude setup-token" and save its output there. >> agent_run.log
    exit /b 1
)
for /f "usebackq tokens=1,* delims==" %%A in (".claude-agent\token.env") do set "%%A=%%B"

claude -p "Run today's TFT Builder bug-check cycle." ^
    --permission-mode dontAsk ^
    --allowedTools "Bash,Read,Write,Edit" ^
    --output-format json ^
    --append-system-prompt-file ".claude-agent\AGENT_INSTRUCTIONS.md" ^
    >> agent_run.log 2>&1
