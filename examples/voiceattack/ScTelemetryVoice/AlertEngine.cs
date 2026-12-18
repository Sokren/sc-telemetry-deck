// SPDX-License-Identifier: MIT
namespace ScTelemetryVoice;

/// <summary>
/// Décide quelles commandes d'alerte du profil lancer. Une alerte part quand la valeur passe sous son seuil,
/// puis se tait jusqu'à remonter de 10 points au-dessus (réarmement) ; jamais deux fois en moins de 30 s.
/// Rien quand le jeu n'envoie pas de données ; les alertes vaisseau se taisent hors vaisseau.
/// Boucliers : une face (bulle) = l'alerte « boucliers » ; deux ou quatre faces = une alerte par face. « Boucliers
/// tombés » au passage à 0 (les alertes de niveau se taisent alors jusqu'au réarmement), « boucliers rechargés » à la
/// fin d'une recharge.
/// </summary>
public sealed class AlertEngine
{
	public const string Connected = "((SCTD connected))";
	public const string Lost = "((SCTD game lost))";
	public const string ShieldsDown = "((SCTD alert shields down))";
	public const string ShieldsRecharged = "((SCTD alert shields recharged))";
	/// <summary>Alert command of one face (front, back, left, right).</summary>
	public static string FaceLow(string face) => $"((SCTD alert shield {face}))";
	private static readonly string[] FaceIds = ["front", "back", "left", "right"];
	private const int Rearm = 10;
	/// <summary>A recharge ends « recharged » from this level on (below: it stopped, nothing to say).</summary>
	private const int RechargedFrom = 95;
	private static readonly TimeSpan Cooldown = TimeSpan.FromSeconds(30);

	private sealed class Rule(string command, Func<GameState, int?> value, bool shipOnly, int threshold, bool shield = false)
	{
		public string Command { get; } = command;
		public Func<GameState, int?> Value { get; } = value;
		public bool ShipOnly { get; } = shipOnly;
		public int Threshold { get; } = threshold;
		public bool Shield { get; } = shield;
		public bool Armed { get; set; } = true;
		public DateTime? LastFired { get; set; }
	}

	private readonly Func<DateTime> _now;
	private readonly Rule[] _rules;
	private bool? _wasLive;
	private bool _wasDown;
	private bool _wasRecharging;
	private DateTime? _downFired;
	private DateTime? _rechargedFired;

	public AlertEngine(AlertThresholds t, Func<DateTime> now)
	{
		_now = now;
		static int? Face(GameState s, string id) =>
			s.Shields is { Faces.Count: >= 2 } sh ? sh.Faces.FirstOrDefault(f => f.Id == id)?.Percent : null;
		_rules =
		[
			// Overall level: ships with one face (a bubble) or none; with several faces, one alert per face.
			new("((SCTD alert shields))", s => s.Shields is { Faces.Count: >= 2 } ? null : s.Percent("shields"), true, t.Shields, shield: true),
			.. FaceIds.Select(id => new Rule(FaceLow(id), s => Face(s, id), true, t.Shields, shield: true)),
			new("((SCTD alert hull))", s => s.Percent("hull"), true, t.Hull),
			new("((SCTD alert fuel))", s => s.Percent("hydrogen"), true, t.Hydrogen),
			new("((SCTD alert oxygen))", s => s.Percent("oxygen"), false, t.Oxygen),
			new("((SCTD alert health))", s => s.Percent("health"), false, t.Health),
			new("((SCTD alert thirst))", s => s.Percent("thirst"), false, t.Thirst),
		];
	}

	/// <summary>Noms des commandes VoiceAttack à lancer maintenant, dans un ordre fixe.</summary>
	public IReadOnlyList<string> Evaluate(GameState s)
	{
		var fire = new List<string>();
		var live = s.Live;
		if (_wasLive is { } was && was != live) fire.Add(live ? Connected : Lost);
		_wasLive = live;
		if (!live) return fire;

		var inShip = s.InShip;
		var now = _now();
		var shields = inShip ? s.Shields : null;
		var down = shields?.Down == true;
		var recharging = shields?.Recharging == true;

		if (down && !_wasDown && Ready(_downFired, now))
		{
			_downFired = now;
			fire.Add(ShieldsDown);
		}
		if (!recharging && _wasRecharging && !down && shields is { Percent: >= RechargedFrom } && Ready(_rechargedFired, now))
		{
			_rechargedFired = now;
			fire.Add(ShieldsRecharged);
		}
		_wasDown = down;
		_wasRecharging = recharging;

		foreach (var r in _rules)
		{
			if (r.ShipOnly && !inShip) continue;
			// Shields down: already said; the level alerts wait for their rearm (no « low » while they come back).
			if (r.Shield && down) { r.Armed = false; continue; }
			if (r.Value(s) is not { } value) continue;
			if (value >= r.Threshold + Rearm) { r.Armed = true; continue; }
			if (value >= r.Threshold || !r.Armed) continue;
			if (!Ready(r.LastFired, now)) continue;
			r.Armed = false;
			r.LastFired = now;
			fire.Add(r.Command);
		}
		return fire;
	}

	private static bool Ready(DateTime? last, DateTime now) => last is not { } l || now - l >= Cooldown;
}
