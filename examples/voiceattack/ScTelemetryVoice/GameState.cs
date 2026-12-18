// SPDX-License-Identifier: MIT
using System.Text.Json;

namespace ScTelemetryVoice;

/// <summary>
/// Une fonction vaisseau telle que la décrit le flux : état lu (on, off, moving-on, moving-off, unavailable,
/// unknown), mot affiché, mots des deux états et nom lisible.
/// </summary>
public sealed record FunctionWords(string State, string Word, string On, string Off, string Label);

/// <summary>One shield face: <c>front</c>, <c>back</c>, <c>left</c> or <c>right</c>, and its percentage.</summary>
public sealed record ShieldFace(string Id, int Percent);

/// <summary>
/// Shields in detail (<c>shipStatus.shields</c>): overall level, down, recharging (deduced by the app), faces in the
/// order front, back, left, right (one = a bubble around the ship) and the weakest face.
/// </summary>
public sealed record ShieldInfo(int Percent, bool Down, bool Recharging, IReadOnlyList<ShieldFace> Faces, string? Weakest);

/// <summary>Tracked mission (<c>character.mission</c>).</summary>
public sealed record MissionInfo(string Title, string? Objective, int Done, int Total);

/// <summary>
/// Where the player is (<c>character.location</c>): the game's levels from the widest (system) to the most precise
/// place. Seated in a ship, the game sends the system alone.
/// </summary>
public sealed record WhereInfo(IReadOnlyList<string> Levels, string? Jurisdiction, bool Armistice);

/// <summary>
/// Dernier état connu, rempli par le flux <c>/api/v1/events</c> (thread de fond) et lu par les commandes.
/// </summary>
public sealed class GameState
{
	// Instruments (shipStatus.instruments) et constantes (vitals) dont on garde le pourcentage.
	private static readonly string[] InstrumentKeys = ["shields", "hull", "hydrogen", "quantum"];
	private static readonly string[] VitalKeys = ["health", "oxygen", "thirst"];

	private readonly object _lock = new();
	private bool _live;
	private bool _inShip;
	private string? _shipName;
	private Dictionary<string, (int? Percent, string Label)> _values = [];
	private Dictionary<string, FunctionWords> _functions = [];
	private ShieldInfo? _shields;
	private MissionInfo? _mission;
	private WhereInfo? _where;
	private bool? _breathable;

	public bool Live { get { lock (_lock) return _live; } }
	public bool InShip { get { lock (_lock) return _inShip; } }
	public string? ShipName { get { lock (_lock) return _shipName; } }

	public int? Percent(string key) { lock (_lock) return _values.TryGetValue(key, out var v) ? v.Percent : null; }
	public string? Label(string key) { lock (_lock) return _values.TryGetValue(key, out var v) ? v.Label : null; }
	public FunctionWords? Function(string id) { lock (_lock) return _functions.GetValueOrDefault(id); }
	/// <summary>Shields in detail; <c>null</c> outside a ship or without shields.</summary>
	public ShieldInfo? Shields { get { lock (_lock) return _shields; } }
	public MissionInfo? Mission { get { lock (_lock) return _mission; } }
	public WhereInfo? Where { get { lock (_lock) return _where; } }
	/// <summary>Breathable air without a helmet; <c>null</c> when unknown.</summary>
	public bool? Breathable { get { lock (_lock) return _breathable; } }

	/// <summary>Oublie tout (flux coupé, appli fermée) : plus « live », plus de valeurs.</summary>
	public void Reset()
	{
		lock (_lock)
		{
			_live = false;
			_inShip = false;
			_shipName = null;
			_values = [];
			_functions = [];
			_shields = null;
			_mission = null;
			_where = null;
			_breathable = null;
		}
	}

	/// <summary>Événement <c>status</c> : <c>telemetry</c> vaut <c>live</c> ou <c>no_data</c>.</summary>
	public void ApplyStatus(string json)
	{
		if (Parse(json) is not { } root) return;
		if (root.TryGetProperty("telemetry", out var t) && t.ValueKind == JsonValueKind.String)
			lock (_lock) _live = t.GetString() == "live";
	}

	/// <summary>Événement <c>state</c> : vitals, ship (fonctions) et shipStatus.</summary>
	public void ApplyState(string json)
	{
		if (Parse(json) is not { } root) return;
		var values = new Dictionary<string, (int?, string)>();
		var functions = new Dictionary<string, FunctionWords>();
		bool inShip = false;
		string? name = null;
		ShieldInfo? shields = null;
		MissionInfo? mission = null;
		WhereInfo? where = null;
		bool? breathable = null;

		if (root.TryGetProperty("shipStatus", out var ss) && ss.ValueKind == JsonValueKind.Object)
		{
			inShip = ss.TryGetProperty("available", out var a) && a.ValueKind == JsonValueKind.True;
			name = Str(ss, "name");
			if (ss.TryGetProperty("instruments", out var ins)) ReadPercents(ins, InstrumentKeys, values);
			if (inShip && ss.TryGetProperty("shields", out var sh)) shields = ReadShields(sh);
		}
		if (root.TryGetProperty("vitals", out var vit))
		{
			ReadPercents(vit, VitalKeys, values);
			breathable = ReadBool(vit, "breathable");
		}
		if (root.TryGetProperty("character", out var ch) && ch.ValueKind == JsonValueKind.Object)
		{
			mission = ReadMission(ch);
			where = ReadWhere(ch);
		}
		if (root.TryGetProperty("ship", out var ship) && ship.ValueKind == JsonValueKind.Array)
		{
			foreach (var f in ship.EnumerateArray())
			{
				if (f.ValueKind != JsonValueKind.Object || Str(f, "id") is not { } id) continue;
				var words = f.TryGetProperty("words", out var w) && w.ValueKind == JsonValueKind.Object ? w : default;
				functions[id] = new FunctionWords(
					Str(f, "state") ?? "unknown",
					Str(f, "word") ?? "",
					words.ValueKind == JsonValueKind.Object ? Str(words, "on") ?? "" : "",
					words.ValueKind == JsonValueKind.Object ? Str(words, "off") ?? "" : "",
					Str(f, "name") ?? Str(f, "label") ?? id);
			}
		}
		if (!root.TryGetProperty("shipStatus", out _) && !root.TryGetProperty("vitals", out _) && functions.Count == 0) return;

		lock (_lock)
		{
			_inShip = inShip;
			_shipName = inShip ? name : null;
			_values = values;
			_functions = functions;
			_shields = shields;
			_mission = mission;
			_where = where;
			_breathable = breathable;
		}
	}

	private static ShieldInfo? ReadShields(JsonElement s)
	{
		if (s.ValueKind != JsonValueKind.Object) return null;
		var faces = new List<ShieldFace>();
		if (s.TryGetProperty("faces", out var fs) && fs.ValueKind == JsonValueKind.Array)
		{
			foreach (var f in fs.EnumerateArray())
			{
				if (f.ValueKind == JsonValueKind.Object && Str(f, "id") is { } id && Num(f, "percent") is { } p)
					faces.Add(new ShieldFace(id, (int)Math.Round(p)));
			}
		}
		return new ShieldInfo(
			(int)Math.Round(Num(s, "percent") ?? 0),
			s.TryGetProperty("down", out var d) && d.ValueKind == JsonValueKind.True,
			s.TryGetProperty("recharging", out var r) && r.ValueKind == JsonValueKind.True,
			faces,
			Str(s, "weakest"));
	}

	private static MissionInfo? ReadMission(JsonElement ch)
	{
		if (!ch.TryGetProperty("mission", out var m) || m.ValueKind != JsonValueKind.Object || Str(m, "title") is not { Length: > 0 } title) return null;
		return new MissionInfo(title, Str(m, "objective"), (int)(Num(m, "done") ?? 0), (int)(Num(m, "total") ?? 0));
	}

	private static WhereInfo? ReadWhere(JsonElement ch)
	{
		var levels = new List<string>();
		if (ch.TryGetProperty("location", out var loc) && loc.ValueKind == JsonValueKind.Array)
		{
			foreach (var l in loc.EnumerateArray())
				if (l.ValueKind == JsonValueKind.String && l.GetString() is { Length: > 0 } name) levels.Add(name);
		}
		if (levels.Count == 0) return null;
		var armistice = ch.TryGetProperty("armistice", out var a) && a.ValueKind == JsonValueKind.True;
		return new WhereInfo(levels, Str(ch, "jurisdiction"), armistice);
	}

	private static bool? ReadBool(JsonElement array, string key)
	{
		if (array.ValueKind != JsonValueKind.Array) return null;
		foreach (var item in array.EnumerateArray())
		{
			if (item.ValueKind != JsonValueKind.Object || Str(item, "id") != key) continue;
			if (item.TryGetProperty("available", out var av) && av.ValueKind == JsonValueKind.False) return null;
			return item.TryGetProperty("value", out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False ? v.GetBoolean() : null;
		}
		return null;
	}

	private static double? Num(JsonElement o, string name) =>
		o.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;

	private static void ReadPercents(JsonElement array, string[] keys, Dictionary<string, (int?, string)> into)
	{
		if (array.ValueKind != JsonValueKind.Array) return;
		foreach (var item in array.EnumerateArray())
		{
			if (item.ValueKind != JsonValueKind.Object || Str(item, "id") is not { } id || !keys.Contains(id)) continue;
			if (item.TryGetProperty("available", out var av) && av.ValueKind == JsonValueKind.False) { into[id] = (null, Str(item, "label") ?? id); continue; }
			int? pct = item.TryGetProperty("percent", out var p) && p.ValueKind == JsonValueKind.Number ? (int)Math.Round(p.GetDouble()) : null;
			into[id] = (pct, Str(item, "label") ?? id);
		}
	}

	private static JsonElement? Parse(string json)
	{
		try
		{
			using var doc = JsonDocument.Parse(json);
			return doc.RootElement.ValueKind == JsonValueKind.Object ? doc.RootElement.Clone() : null;
		}
		catch (JsonException)
		{
			return null;
		}
	}

	private static string? Str(JsonElement o, string name) =>
		o.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
