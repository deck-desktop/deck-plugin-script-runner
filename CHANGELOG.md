# Changelog

## 1.4.0 (2026-12-12)

- Its MCP tools lost the `deck_` prefix: `add_script`, `remove_script`, `set_script_enabled` (was
  `deck_add_script`, `deck_remove_script`, `deck_set_script_enabled`). An "always allow" rule saved
  for an old name needs adding again. Needs Deck 1.24.0.

## 1.3.0 (2026-11-01)

- Runs on Linux, where a job runs a script or a program rather than an .exe. Needs Deck 1.15.0.

## 1.2.1 (2026-10-30)

- A licence, this changelog, a README rewritten with a screenshot, and the permissions it uses
  declared. Built from its own lockfile.
- The steps for running jobs on a server, in the plugin's settings, start from a clone of this
  repository rather than a Deck checkout, which no longer holds the plugin.

## 1.2.0 (2026-10-18)

- The first version in Deck's plugin registry.
