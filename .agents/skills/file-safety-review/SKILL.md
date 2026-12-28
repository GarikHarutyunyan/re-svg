---
name: file-safety-review
description: Review Re Svg changes to project writes, locks, publication, rollback or recovery for races and data loss. Use before completing these changes or reviewing them.
---

# File Safety Review

Trace the changed write from its caller through commit, rollback and cleanup. Challenge each assumption with a competing writer.

- **Locks.** Can two writers enter during acquisition? Swap the lock before publication and release. The old owner must leave the new lock intact.
- **Files.** Replace a destination with identical bytes or edit a partial write in place. Check file identity and expected bytes before undoing or removing anything. Preserve uncertain files and report their paths.
- **Failures.** Interrupt a write between replacements. Check mappings, SVGs, generated assets and edited wrappers on disk. If cleanup also fails, retain both errors.

Use focused Node tests in disposable projects. Inject failures at the affected boundaries. Check aliases, long paths and Windows/Linux differences where relevant. Report remaining race windows and untested cases.
