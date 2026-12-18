// SPDX-License-Identifier: MIT
namespace ScTelemetryVoice.Tests;

/// <summary>Shields by face, tracked mission, where the player is, breathable air (contract 1.20.0).</summary>
public sealed class NewFeaturesTests
{
	private static string Shields(int percent, bool down = false, bool recharging = false, string? weakest = null, params (string Id, int Pct)[] faces)
	{
		var list = string.Join(",", faces.Select(f => $$"""{"id":"{{f.Id}}","label":"x","percent":{{f.Pct}},"level":"ok"}"""));
		var weak = weakest is null ? "null" : $"\"{weakest}\"";
		return $$"""{"percent":{{percent}},"level":"ok","down":{{(down ? "true" : "false")}},"recharging":{{(recharging ? "true" : "false")}},"faces":[{{list}}],"weakest":{{weak}}}""";
	}

	private static GameState With(string? shields = null, string character = "{}", bool? breathable = null, bool inShip = true)
	{
		var s = new GameState();
		s.ApplyStatus(Samples.Status(live: true));
		s.ApplyState(Samples.State(inShip: inShip, shieldDetail: shields, character: character, breathable: breathable));
		return s;
	}

	[Fact]
	public void State_reads_shields_mission_place_and_air()
	{
		var s = With(
			Shields(65, weakest: "back", faces: [("front", 100), ("back", 30)]),
			"""{"location":["Nyx System","Nyx","People's Service Station Delta"],"jurisdiction":"Ungoverned","armistice":false,"mission":{"title":"Entry Lvl. Courier","objective":"Deliver Fluorine","done":0,"total":2}}""",
			breathable: false);
		Assert.Equal([new ShieldFace("front", 100), new ShieldFace("back", 30)], s.Shields!.Faces);
		Assert.Equal("back", s.Shields.Weakest);
		Assert.Equal("Entry Lvl. Courier", s.Mission!.Title);
		Assert.Equal(["Nyx System", "Nyx", "People's Service Station Delta"], s.Where!.Levels);
		Assert.False(s.Breathable);
	}

	[Fact]
	public void No_shield_detail_outside_a_ship() =>
		Assert.Null(With(Shields(80, faces: [("front", 80)]), inShip: false).Shields);

	[Theory]
	[InlineData("fr", "Boucliers : 80 %.")]
	[InlineData("en", "Shields: 80 percent.")]
	public void One_face_says_the_level(string lang, string text) =>
		Assert.Equal(text, Replies.ForShields(lang, new ShieldInfo(80, false, false, [new("front", 80)], "front")));

	[Fact]
	public void Two_faces_front_and_back() =>
		Assert.Equal("Boucliers : avant 100, arrière 30.",
			Replies.ForShields("fr", new ShieldInfo(65, false, false, [new("front", 100), new("back", 30)], "back")));

	[Fact]
	public void Four_faces_name_the_weakest_and_say_recharging() =>
		Assert.Equal("Shields: front 100, back 20, left 90, right 80. Weakest: back. Recharging.",
			Replies.ForShields("en", new ShieldInfo(72, false, true, [new("front", 100), new("back", 20), new("left", 90), new("right", 80)], "back")));

	[Fact]
	public void Down_says_down() =>
		Assert.Equal("Boucliers tombés.", Replies.ForShields("fr", new ShieldInfo(0, true, false, [new("front", 0), new("back", 0)], "front")));

	[Fact]
	public void Say_shields_uses_the_faces_when_sent()
	{
		var s = With(Shields(65, faces: [("front", 100), ("back", 30)]));
		Assert.Equal(new OrderResult(OrderOutcome.Sent, "Boucliers : avant 100, arrière 30."), Replies.Say("fr", s, "shields"));
	}

	[Fact]
	public void Mission_title_objective_progress()
	{
		Assert.Equal("Entry Lvl. Courier. Deliver Fluorine. Objectifs 0 sur 2.",
			Replies.ForMission("fr", new MissionInfo("Entry Lvl. Courier", "Deliver Fluorine", 0, 2)));
		Assert.Equal("No tracked mission.", Replies.ForMission("en", null));
	}

	[Fact]
	public void Where_place_then_system_or_the_system_alone()
	{
		Assert.Equal("People's Service Station Delta, Nyx System. Zone d'armistice.",
			Replies.ForWhere("fr", new WhereInfo(["Nyx System", "Nyx", "People's Service Station Delta"], "Ungoverned", true)));
		Assert.Equal("System: Nyx System.", Replies.ForWhere("en", new WhereInfo(["Nyx System"], null, false)));
		Assert.Equal(new OrderResult(OrderOutcome.Error, "Pas de donnée."), Replies.Say("fr", With(), "where"));
	}

	[Fact]
	public void Helmet_replies()
	{
		Assert.Equal(new OrderResult(OrderOutcome.Sent, "Casque."), Replies.ForHelmet("fr", new ApiResponse(200, """{"ok":true}""")));
		Assert.Equal(OrderOutcome.Refused, Replies.HelmetWarning("en").Outcome);
		Assert.StartsWith("Warning, the air is not breathable.", Replies.HelmetWarning("en").Reply);
	}
}

public sealed class ShieldAlertTests
{
	private DateTime _clock = new(2026, 12, 18, 22, 0, 0);
	private readonly GameState _s = new();
	private readonly AlertEngine _e;

	public ShieldAlertTests()
	{
		_e = new AlertEngine(new AlertThresholds(), () => _clock);
		_s.ApplyStatus(Samples.Status(live: true));
	}

	private void Faces(bool down = false, bool recharging = false, int percent = 60, params int[] faces)
	{
		string[] ids = ["front", "back", "left", "right"];
		var list = string.Join(",", faces.Select((p, i) => $$"""{"id":"{{ids[i]}}","label":"x","percent":{{p}},"level":"ok"}"""));
		var detail = $$"""{"percent":{{percent}},"level":"ok","down":{{(down ? "true" : "false")}},"recharging":{{(recharging ? "true" : "false")}},"faces":[{{list}}],"weakest":null}""";
		_s.ApplyState(Samples.State(shields: percent, hydrogen: 60, shieldDetail: detail));
	}

	[Fact]
	public void A_low_face_fires_its_own_alert_not_the_overall_one()
	{
		Faces(percent: 60, faces: [100, 40]); Assert.Empty(_e.Evaluate(_s));
		Faces(percent: 60, faces: [100, 20]);
		Assert.Equal([AlertEngine.FaceLow("back")], _e.Evaluate(_s));
		Assert.Empty(_e.Evaluate(_s));
	}

	[Fact]
	public void One_face_keeps_the_overall_alert()
	{
		Faces(percent: 20, faces: [20]);
		Assert.Equal(["((SCTD alert shields))"], _e.Evaluate(_s));
	}

	[Fact]
	public void Down_says_down_once_and_no_low_alert_while_coming_back()
	{
		Faces(percent: 60, faces: [60, 60]); _e.Evaluate(_s);
		Faces(down: true, percent: 0, faces: [0, 0]);
		Assert.Equal([AlertEngine.ShieldsDown], _e.Evaluate(_s));
		Assert.Empty(_e.Evaluate(_s));
		_clock += TimeSpan.FromSeconds(40);
		Faces(recharging: true, percent: 10, faces: [10, 10]);
		Assert.Empty(_e.Evaluate(_s));
	}

	[Fact]
	public void Recharged_when_a_recharge_ends_full()
	{
		Faces(recharging: true, percent: 80, faces: [80, 80]); _e.Evaluate(_s);
		Faces(percent: 100, faces: [100, 100]);
		Assert.Equal([AlertEngine.ShieldsRecharged], _e.Evaluate(_s));
		// A recharge that stops halfway says nothing.
		Faces(recharging: true, percent: 50, faces: [50, 50]); _e.Evaluate(_s);
		_clock += TimeSpan.FromSeconds(40);
		Faces(percent: 60, faces: [60, 60]);
		Assert.Empty(_e.Evaluate(_s));
	}
}
