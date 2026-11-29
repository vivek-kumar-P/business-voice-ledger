# Agent Rules

- Build one step at a time. Stop after each step and tell me how to test it.
- Do not start the next step or phase until I confirm.
- Do not change the DB schema without asking me.
- Don't re-read or rewrite PROGRESS.md, ERROR_LOG.md or CHECKLIST.md unless you are updating them per the rules above. Use small edits, never full rewrites.
- Keep code simple. No extra libraries beyond the spec.
- Create a .gitignore (venv, node_modules, __pycache__, *.db, .env).
- Store any secrets/API keys in .env only, never in code.
