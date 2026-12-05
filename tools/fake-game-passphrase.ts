// SPDX-License-Identifier: MPL-2.0
// Fake game for manual checks of the game passphrase (no real game needed).
//   node tools/fake-game-passphrase.ts <passphrase> [port]
// Then start the web app with SCTD_GAME_ADDRESS=127.0.0.1:<port> (default 2950).
// Sends a few frames every second (in game, PTU server name) while the right passphrase is sent.
import { startFakeGame } from "../tests/game/fake-server.ts";

const passphrase = process.argv[2];
const port = Number(process.argv[3] ?? 2950);
if (!passphrase) {
	console.error("Usage: node tools/fake-game-passphrase.ts <passphrase> [port]");
	process.exit(1);
}

const frame = {
	game: { state: "GAME_STATE_IN_GAME", debug: { fps: 60, frame_time_ms: 16.6, shard_id: "ptu_use1b_13359551_010", shard_name: "US East 1B" } },
	actor: { vitals: { health: { current: 100, max: 100 } }, state: { locomotion: "ACTOR_LOCOMOTION_STATE_ON_FOOT" } },
};
const game = await startFakeGame({ passphrase, frames: [frame], holdOpen: true, repeatMs: 250, actions: [{ action_name: "toggle_flashlight", category: "player" }], port });
console.log(`Fake game on 127.0.0.1:${game.port}, passphrase required. Ctrl+C to stop.`);
