// SPDX-License-Identifier: MIT
using System.Text.Json;

namespace ScTelemetryVoice;

public enum OrderOutcome { Sent, Noop, Refused, Protected, Error }

/// <summary>Résultat d'un ordre : ce qui s'est passé et la phrase que VoiceAttack peut dire.</summary>
public sealed record OrderResult(OrderOutcome Outcome, string Reply);

/// <summary>
/// Phrases courtes FR / EN. Elles disent « commande envoyée » (l'état visé), pas l'état confirmé : attendre
/// l'état réel bloquerait la commande plusieurs secondes (train d'atterrissage).
/// </summary>
public static class Replies
{
	private static readonly Dictionary<string, (string Fr, string En)> Texts = new()
	{
		["sent"] = ("Commande envoyée.", "Command sent."),
		["already"] = ("déjà", "already"),
		["unavailable"] = ("Ce vaisseau n'en a pas.", "This ship doesn't have it."),
		["no_command"] = ("Pas de commande pour ça.", "No command for that."),
		["protected"] = ("Action protégée.", "Protected action."),
		["token"] = ("Jeton refusé.", "Token refused."),
		["unreachable"] = ("Jeu injoignable.", "Game unreachable."),
		["game_refused"] = ("Le jeu a refusé.", "The game refused."),
		["app_closed"] = ("Appli fermée.", "App closed."),
		["error"] = ("Erreur.", "Error."),
		["no_data"] = ("Pas de donnée.", "No data."),
		["unknown"] = ("Commande inconnue.", "Unknown command."),
		["shields"] = ("Boucliers", "Shields"),
		["shields_down"] = ("Boucliers tombés.", "Shields down."),
		["recharging"] = ("En recharge.", "Recharging."),
		["weakest"] = ("Le plus faible", "Weakest"),
		["no_mission"] = ("Aucune mission suivie.", "No tracked mission."),
		["objectives"] = ("Objectifs {0} sur {1}.", "Objectives {0} of {1}."),
		["system"] = ("Système", "System"),
		["armistice"] = ("Zone d'armistice.", "Armistice zone."),
		["helmet"] = ("Casque.", "Helmet."),
		["not_breathable"] = ("Attention, l'air n'est pas respirable. Dis « enlève le casque, confirme » pour l'enlever quand même.",
			"Warning, the air is not breathable. Say \"take off helmet, confirm\" to remove it anyway."),
	};

	private static readonly Dictionary<string, (string Fr, string En)> Faces = new()
	{
		["front"] = ("avant", "front"),
		["back"] = ("arrière", "back"),
		["left"] = ("gauche", "left"),
		["right"] = ("droite", "right"),
	};

	// Codes gRPC qui veulent dire « le jeu ne répond pas » (cf. src/game/client.ts) ; tout autre motif d'un
	// 502 est un refus du jeu (ex. TRIGGER_GAME_ACTION_STATUS_FAILED pour les portes en 5.0 PTU).
	private static readonly string[] UnreachableCodes = ["UNAVAILABLE", "DEADLINE_EXCEEDED"];

	public static OrderResult ForFunction(string lang, ApiResponse r, FunctionWords? words, string mode)
	{
		if (Failure(lang, r) is { } failure) return failure;
		var body = Parse(r.Body);
		var decision = Str(body, "decision");
		if (decision == "noop" && words is { Word.Length: > 0 })
			return new(OrderOutcome.Noop, Sentence(lang, words.Label, $"{T(lang, "already")} {words.Word.ToLowerInvariant()}"));
		if (decision == "noop") return new(OrderOutcome.Noop, T(lang, "sent"));
		var target = mode switch
		{
			"on" => words?.On,
			"off" => words?.Off,
			_ => words?.State switch
			{
				"on" or "moving-on" => words.Off,
				"off" or "moving-off" => words.On,
				_ => null,
			},
		};
		return new(OrderOutcome.Sent, words is not null && !string.IsNullOrEmpty(target)
			? Sentence(lang, words.Label, target.ToLowerInvariant())
			: T(lang, "sent"));
	}

	public static OrderResult ForAction(string lang, ApiResponse r, string name) =>
		Failure(lang, r) ?? new(OrderOutcome.Sent, T(lang, "sent"));

	/// <summary>« Hydrogène : 18 %. » / « Hydrogen: 18 percent. » ; « Pas de donnée. » si inconnu.</summary>
	public static string ForSay(string lang, GameState s, string key)
	{
		var pct = s.Percent(key);
		if (pct is null) return T(lang, "no_data");
		var label = s.Label(key) ?? key;
		return lang == "en" ? $"{label}: {pct} percent." : $"{label} : {pct} %.";
	}

	/// <summary>
	/// Answer to a <c>say:</c> order: shields in detail (faces), tracked mission, where the player is, otherwise a
	/// percentage (<see cref="ForSay"/>). <c>Sent</c> when there is something to say, <c>Error</c> otherwise.
	/// </summary>
	public static OrderResult Say(string lang, GameState s, string key)
	{
		var text = key switch
		{
			"shields" when s.Shields is { } sh => ForShields(lang, sh),
			"mission" => ForMission(lang, s.Mission),
			"where" => s.Where is { } w ? ForWhere(lang, w) : null,
			_ => s.Percent(key) is null ? null : ForSay(lang, s, key),
		};
		return text is null ? new(OrderOutcome.Error, T(lang, "no_data")) : new(OrderOutcome.Sent, text);
	}

	/// <summary>
	/// « Boucliers : 80 %. » for one face (a bubble), « Boucliers : avant 100, arrière 30. » for two, the four values
	/// and the weakest face for four; « Boucliers tombés. » when every face is at 0.
	/// </summary>
	public static string ForShields(string lang, ShieldInfo sh)
	{
		if (sh.Down) return T(lang, "shields_down");
		var recharging = sh.Recharging ? $" {T(lang, "recharging")}" : "";
		if (sh.Faces.Count < 2)
		{
			var pct = sh.Faces.Count == 1 ? sh.Faces[0].Percent : sh.Percent;
			return (lang == "en" ? $"{T(lang, "shields")}: {pct} percent." : $"{T(lang, "shields")} : {pct} %.") + recharging;
		}
		var list = string.Join(", ", sh.Faces.Select(f => $"{FaceName(lang, f.Id)} {f.Percent}"));
		var text = lang == "en" ? $"{T(lang, "shields")}: {list}." : $"{T(lang, "shields")} : {list}.";
		if (sh.Faces.Count > 2 && sh.Weakest is { } weak && sh.Faces.Any(f => f.Percent != sh.Faces[0].Percent))
			text += lang == "en" ? $" {T(lang, "weakest")}: {FaceName(lang, weak)}." : $" {T(lang, "weakest")} : {FaceName(lang, weak)}.";
		return text + recharging;
	}

	/// <summary>« Titre. Objectif. Objectifs 0 sur 2. » ; « Aucune mission suivie. » without one.</summary>
	public static string ForMission(string lang, MissionInfo? m)
	{
		if (m is null) return T(lang, "no_mission");
		var parts = new List<string> { End(m.Title) };
		if (m.Objective is { Length: > 0 } o) parts.Add(End(o));
		if (m.Total > 0) parts.Add(string.Format(T(lang, "objectives"), m.Done, m.Total));
		return string.Join(" ", parts);
	}

	/// <summary>
	/// « People's Service Station Delta, Nyx System. » (the place, then the system); the system alone when the game
	/// sends only that (seated in a ship): « Système : Nyx System. »; then « Zone d'armistice. » if so.
	/// </summary>
	public static string ForWhere(string lang, WhereInfo w)
	{
		var text = w.Levels.Count == 1
			? Sentence(lang, T(lang, "system"), w.Levels[0])
			: $"{w.Levels[^1]}, {w.Levels[0]}.";
		return w.Armistice ? $"{text} {T(lang, "armistice")}" : text;
	}

	/// <summary>Helmet order: « Casque. » (the game does not say whether it is on), or the warning about the air.</summary>
	public static OrderResult ForHelmet(string lang, ApiResponse r) =>
		Failure(lang, r) ?? new(OrderOutcome.Sent, T(lang, "helmet"));

	/// <summary>Taking the helmet off where the air is not breathable: nothing sent, a warning.</summary>
	public static OrderResult HelmetWarning(string lang) => new(OrderOutcome.Refused, T(lang, "not_breathable"));

	public static string Unknown(string lang) => T(lang, "unknown");

	private static string FaceName(string lang, string id) =>
		Faces.TryGetValue(id, out var n) ? (lang == "en" ? n.En : n.Fr) : id;

	private static string End(string s) => s.TrimEnd().EndsWith('.') ? s.TrimEnd() : $"{s.TrimEnd()}.";

	private static OrderResult? Failure(string lang, ApiResponse r)
	{
		var body = Parse(r.Body);
		switch (r.Status)
		{
			case 0:
				return new(OrderOutcome.Error, T(lang, "app_closed"));
			case 401:
				return new(OrderOutcome.Error, T(lang, "token"));
			case 403:
				return Str(body, "reason") == "dangerous_action"
					? new(OrderOutcome.Protected, T(lang, "protected"))
					: new(OrderOutcome.Error, T(lang, "token"));
			case 409:
				return Str(body, "code") == "unavailable"
					? new(OrderOutcome.Refused, T(lang, "unavailable"))
					: new(OrderOutcome.Refused, Str(body, "reason") is { Length: > 0 } reason ? reason : T(lang, "no_command"));
			case 502:
				return UnreachableCodes.Contains(Str(body, "reason"))
					? new(OrderOutcome.Error, T(lang, "unreachable"))
					: new(OrderOutcome.Error, T(lang, "game_refused"));
			case >= 200 and < 300:
				return null;
			default:
				return new(OrderOutcome.Error, T(lang, "error"));
		}
	}

	private static string Sentence(string lang, string label, string rest) =>
		lang == "en" ? $"{label}: {rest}." : $"{label} : {rest}.";

	private static string T(string lang, string key) => lang == "en" ? Texts[key].En : Texts[key].Fr;

	private static JsonElement Parse(string body)
	{
		try
		{
			using var doc = JsonDocument.Parse(body);
			return doc.RootElement.Clone();
		}
		catch (JsonException)
		{
			return default;
		}
	}

	private static string? Str(JsonElement o, string name) =>
		o.ValueKind == JsonValueKind.Object && o.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
