# LATEST SAFE CODE BASE TO ROLL BACK TO

**Version: Nosara 8.7**

**Date: November 5, 2025**

## IMPORTANT

This commit represents the **LATEST SAFE CODE BASE TO ROLL BACK TO**. 

Until further instructions, if you are asked to pull a stable codebase, **this is it**.

## What's Included

- Developer Debug Settings modal with granular preference controls
- Improved "+New Entry" and "+New Task" input behavior (stays focused after Enter)
- Consistent DEVMODE usage across the codebase
- All debugging aids properly controlled by individual preferences

## Key Features

- Developer Settings modal allows individual control of 11 debug preferences
- Fluid entry creation: input fields stay focused and expanded after Enter key
- ESC key or click outside to collapse input fields
- Complete DEVMODE standardization

## Rollback Instructions

The commit is `5875b23` — *"SAFE ROLLBACK POINT: Nosara 8.7"*. There is no `nosara-8.7` tag; the
hash is the only handle.

```bash
git checkout 5875b23
```

Deploying a rollback is the same as deploying anything else — the app directory is bind-mounted, so
checking out the commit on the server is the deploy. See [DEPLOYMENT.md](DEPLOYMENT.md).

---

## ⚠️ This point is out of date

Nosara 8.7 predates two things:

- **Samara 8.8**, which added the Storyboards module (`sb_*` tables, `/sb/` guest shell). Rolling
  back this far removes it. The tables would remain in the database, unused.
- **The move off shared hosting.** 8.7 was the "localhost and Breveasy mirroring" era; the app now
  runs on a private Ubuntu server at signal.labjag.com.

Rolling back is still safe in the sense that the code ran — but it is a long way back. A newer
rollback point should be nominated.

**Note:** This document should be updated whenever a new stable rollback point is established.

