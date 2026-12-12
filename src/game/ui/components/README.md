# Game UI Component Structure

Organize game UI by feature/resource, then by the component's role:

- `common/` contains components shared across game screens. Use the `Game`
  prefix and a specific resource name, such as `GameScreenShell` or
  `GameMessagingPanel`. Reuse shared UI primitives such as `Card` for generic
  visual surfaces rather than adding another generic wrapper.
- `lobby/screens/` contains complete lobby screen compositions. Name them
  `Lobby<Resource>Screen`, such as `LobbyPasswordScreen` or
  `LobbyPlayerDetailsScreen`.
- `lobby/dialogs/` contains one modal interaction per component/file. Use the
  `Lobby<Action>Dialog` form, such as `LobbyCreateTeamDialog`.
- `lobby/components/` contains smaller lobby-specific pieces. Name them for
  their domain resource or purpose, such as `LobbyTeamCard` or
  `LobbyPlayerSlot`.
- Keep one exported React component per file. Avoid generic suffixes such as
  `View` when the component's role can be named precisely.

Keep orchestration separate from presentation. A route/experience container
may select the screen for the current state and connect callbacks, but state,
derived lobby data, and action workflows belong in a controller hook. Screen
and resource components should receive the data and callbacks they need rather
than reading or mutating lobby state themselves.

Keep components mobile-first and accessible: preserve the global large-text
toggle and persistence, use explicit labels in addition to color, provide
keyboard-operable controls and dialogs, and maintain the project's high
contrast requirements.
