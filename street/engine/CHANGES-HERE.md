Copy of https://github.com/b-inary/postflop-solver at commit 9d1509f (AGPL-3.0-or-later, Copyright (C) 2022 Wataru Inariba).

Changed on 2026-12-26: added `PostFlopGame::keep_alive` in `src/game/interpreter.rs`. Three implicit references in `src/action_tree.rs` were made explicit, as current Rust requires. Nothing else.
