// SPDX-License-Identifier: MPL-2.0
import { action } from "@elgato/streamdeck";
import { GameConnection } from "./game-connection.js";

@action({ UUID: "com.sokren.sc-telemetry.game-connection" })
export class GameConnectionAction extends GameConnection {}
