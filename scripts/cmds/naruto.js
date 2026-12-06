const { createCanvas } = require("canvas");

const MISSION_COOLDOWN = 8 * 60 * 1000;
const TRAINING_COOLDOWN = 20 * 60 * 1000;
const DEFAULT_PROFILE = {
	level: 1,
	exp: 0,
	hp: 100,
	maxHp: 100,
	chakra: 60,
	maxChakra: 60,
	attack: 12,
	defense: 5,
	ryo: 0,
	missions: 0,
	lastMissionAt: 0,
	lastTrainingAt: 0,
	battle: null
};

const ENEMIES = [
	{ name: "Ninja renégat", hp: 38, attack: 8, reward: 25 },
	{ name: "Éclaireur masqué", hp: 50, attack: 10, reward: 35 },
	{ name: "Chûnin rival", hp: 62, attack: 12, reward: 45 }
];

const MISSIONS = [
	{ title: "Retrouver un rouleau volé", exp: 22, ryo: 28 },
	{ title: "Protéger un messager", exp: 28, ryo: 35 },
	{ title: "Repérer un camp ennemi", exp: 32, ryo: 42 },
	{ title: "Aider le village", exp: 18, ryo: 24 }
];

module.exports = {
	config: {
		name: "naruto",
		aliases: ["ninja", "shinobi"],
		version: "1.0",
		author: "Camille-kyo30",
		countDown: 3,
		role: 0,
		description: {
			fr: "Jeu solo ninja avec missions, combats et interface canvas",
			en: "Solo ninja RPG with missions, battles and a canvas status card"
		},
		category: "game",
		guide: {
			fr: "{pn} : afficher ton profil\n{pn} mission : partir en mission (8 min)\n{pn} combat : affronter un adversaire\n{pn} attaque : attaquer pendant un combat\n{pn} jutsu : utiliser une technique (chakra)\n{pn} entraînement : gagner de l'EXP et de l'attaque (20 min)\n{pn} repos : récupérer PV et chakra\n{pn} aide : afficher l'aide",
			en: "{pn}: show your profile\n{pn} mission: start a mission (8 min)\n{pn} combat: challenge an opponent\n{pn} attaque: attack during battle\n{pn} jutsu: use a chakra technique\n{pn} entraînement: gain EXP and attack (20 min)\n{pn} repos: restore HP and chakra\n{pn} aide: show help"
		}
	},

	onStart: async function ({ args, event, message, usersData }) {
		const userID = event.senderID;
		const user = await usersData.get(userID);
		const profile = normalizeProfile(user.data?.narutoRPG);
		const action = (args[0] || "profil").toLowerCase();
		let result = "";

		switch (action) {
			case "aide":
			case "help":
				return message.reply(
					"🥷 ═══ DOJO DES SHINOBI ═══\n" +
					"• naruto / naruto profil — fiche ninja\n" +
					"• naruto mission — mission répétable toutes les 8 min\n" +
					"• naruto combat — lancer un duel contre un adversaire\n" +
					"• naruto attaque — attaque normale\n" +
					"• naruto jutsu — technique spéciale, coûte du chakra\n" +
					"• naruto entraînement — progression toutes les 20 min\n" +
					"• naruto repos — restaurer PV et chakra\n" +
					"Les récompenses et statistiques sont sauvegardées par joueur."
				);

			case "mission":
			case "missions": {
				const remaining = MISSION_COOLDOWN - (Date.now() - profile.lastMissionAt);
				if (remaining > 0)
					return message.reply(`⏳ Une nouvelle mission sera disponible dans ${formatDuration(remaining)}.`);

				const mission = MISSIONS[randomInt(0, MISSIONS.length - 1)];
				const expReward = mission.exp + profile.level * 4;
				const ryoReward = mission.ryo + profile.level * 5;
				profile.lastMissionAt = Date.now();
				profile.missions++;
				profile.exp += expReward;
				profile.ryo += ryoReward;
				result = `📜 Mission accomplie : « ${mission.title} »\n✅ +${expReward} EXP et +${ryoReward} ryō.`;
				result += levelUp(profile);
				break;
			}

			case "combat":
			case "duel":
				if (profile.battle)
					return message.reply(`⚔️ Le combat contre ${profile.battle.enemy} est déjà en cours. Utilise « naruto attaque » ou « naruto jutsu ».`);
				profile.battle = createBattle(profile.level);
				result = `⚔️ Un ${profile.battle.enemy} te défie ! Le duel commence. Choisis « naruto attaque » ou « naruto jutsu ».`;
				break;

			case "attaque":
			case "attack":
				if (!profile.battle)
					return message.reply("Tu n'es pas en combat. Lance un duel avec « naruto combat ».");
				result = resolvePlayerTurn(profile, false);
				break;

			case "jutsu":
			case "technique":
				if (!profile.battle)
					return message.reply("Tu n'es pas en combat. Lance un duel avec « naruto combat ».");
				if (profile.chakra < 20)
					return message.reply("💧 Chakra insuffisant : il faut 20 points pour lancer un jutsu. Utilise « naruto repos » hors combat.");
				result = resolvePlayerTurn(profile, true);
				break;

			case "entraînement":
			case "entrainement":
			case "train": {
				const remaining = TRAINING_COOLDOWN - (Date.now() - profile.lastTrainingAt);
				if (remaining > 0)
					return message.reply(`⏳ Tu dois récupérer : entraînement disponible dans ${formatDuration(remaining)}.`);
				profile.lastTrainingAt = Date.now();
				const expReward = 16 + profile.level * 4;
				profile.exp += expReward;
				profile.attack += 1;
				profile.defense += 1;
				result = `💪 Entraînement terminé : +1 Attaque, +1 Défense et +${expReward} EXP.`;
				result += levelUp(profile);
				break;
			}

			case "repos":
			case "soin":
			case "heal":
				if (profile.battle)
					return message.reply("Tu ne peux pas te reposer au milieu d'un combat ! Termine le duel d'abord.");
				if (profile.hp === profile.maxHp && profile.chakra === profile.maxChakra)
					return message.reply("🌿 Tes PV et ton chakra sont déjà au maximum.");
				profile.hp = profile.maxHp;
				profile.chakra = profile.maxChakra;
				result = "🌿 Tu as pris le temps de récupérer : PV et chakra restaurés.";
				break;

			case "profil":
			case "stats":
			case "statut":
			default:
				break;
		}

		await usersData.set(userID, profile, "data.narutoRPG");
		const card = renderProfile(profile);
		return message.reply({
			body: result ? `${result}\n\n📋 Fiche du shinobi` : "📋 Fiche du shinobi — Voie du Ninja",
			attachment: card
		});
	}
};

function normalizeProfile(saved = {}) {
	return {
		...DEFAULT_PROFILE,
		...(saved && typeof saved === "object" ? saved : {}),
		battle: saved?.battle || null
	};
}

function createBattle(level) {
	const template = ENEMIES[randomInt(0, ENEMIES.length - 1)];
	const scale = Math.max(0, level - 1);
	return {
		enemy: template.name,
		hp: template.hp + scale * 9,
		maxHp: template.hp + scale * 9,
		attack: template.attack + scale * 2,
		reward: template.reward + scale * 8
	};
}

function resolvePlayerTurn(profile, useJutsu) {
	const battle = profile.battle;
	const enemy = battle.enemy;
	const damage = useJutsu
		? profile.attack * 2 + randomInt(7, 14)
		: profile.attack + randomInt(0, 7);
	if (useJutsu) profile.chakra -= 20;
	battle.hp = Math.max(0, battle.hp - damage);
	let result = useJutsu
		? `🌀 Tu lances un jutsu et infliges ${damage} dégâts à ${enemy} (-20 chakra).`
		: `🥊 Tu frappes ${enemy} et infliges ${damage} dégâts.`;

	if (battle.hp <= 0) {
		const expReward = 24 + profile.level * 7;
		const ryoReward = battle.reward;
		profile.exp += expReward;
		profile.ryo += ryoReward;
		profile.battle = null;
		result += `\n🏆 Victoire ! +${expReward} EXP et +${ryoReward} ryō.`;
		result += levelUp(profile);
		return result;
	}

	const incoming = Math.max(1, battle.attack + randomInt(0, 4) - Math.floor(profile.defense / 2));
	profile.hp = Math.max(0, profile.hp - incoming);
	result += `\n💥 ${enemy} riposte : -${incoming} PV.`;
	if (profile.hp <= 0) {
		profile.hp = Math.ceil(profile.maxHp * 0.35);
		profile.chakra = Math.max(profile.chakra, Math.ceil(profile.maxChakra * 0.25));
		profile.battle = null;
		result += `\n🌀 Défaite… Tu as été ramené au village et récupères ${profile.hp} PV.`;
	}
	return result;
}

function levelUp(profile) {
	let notice = "";
	while (profile.exp >= profile.level * 100) {
		profile.exp -= profile.level * 100;
		profile.level++;
		profile.maxHp += 12;
		profile.maxChakra += 8;
		profile.hp = profile.maxHp;
		profile.chakra = profile.maxChakra;
		profile.attack += 2;
		profile.defense += 1;
		notice += `\n✨ NIVEAU SUPÉRIEUR ! Tu passes niveau ${profile.level} : tes PV et ton chakra sont restaurés.`;
	}
	return notice;
}

function randomInt(min, max) {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatDuration(ms) {
	const minutes = Math.ceil(ms / 60000);
	return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function roundedRect(ctx, x, y, width, height, radius) {
	ctx.beginPath();
	ctx.moveTo(x + radius, y);
	ctx.arcTo(x + width, y, x + width, y + height, radius);
	ctx.arcTo(x + width, y + height, x, y + height, radius);
	ctx.arcTo(x, y + height, x, y, radius);
	ctx.arcTo(x, y, x + width, y, radius);
	ctx.closePath();
}

function drawBar(ctx, x, y, width, height, ratio, color) {
	roundedRect(ctx, x, y, width, height, height / 2);
	ctx.fillStyle = "#182238";
	ctx.fill();
	const filled = Math.max(0, Math.min(width, width * ratio));
	if (filled > 0) {
		roundedRect(ctx, x, y, filled, height, height / 2);
		ctx.fillStyle = color;
		ctx.fill();
	}
}

function renderProfile(profile) {
	const width = 900;
	const height = 540;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	const bg = ctx.createLinearGradient(0, 0, width, height);
	bg.addColorStop(0, "#10182b");
	bg.addColorStop(1, "#2c1722");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, width, height);

	// Original shinobi-themed HUD, drawn from simple shapes and text.
	ctx.strokeStyle = "#d2a75a";
	ctx.lineWidth = 3;
	roundedRect(ctx, 22, 22, width - 44, height - 44, 18);
	ctx.stroke();

	// A simple original headband emblem, not a copied character or official logo.
	ctx.fillStyle = "#b94b4b";
	roundedRect(ctx, 52, 48, 76, 52, 10);
	ctx.fill();
	ctx.strokeStyle = "#e6c477";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.arc(90, 74, 15, 0.4, Math.PI * 1.8);
	ctx.stroke();

	ctx.fillStyle = "#e6c477";
	ctx.font = "bold 17px Arial";
	ctx.textAlign = "left";
	ctx.fillText("SHINOBI  •  DOSSIER DU NINJA", 150, 72);
	ctx.textAlign = "right";
	ctx.fillText("RANG GENIN", width - 54, 72);

	ctx.textAlign = "left";
	ctx.fillStyle = "#fff4e5";
	ctx.font = "bold 42px Arial";
	ctx.fillText(`NIVEAU ${profile.level}`, 54, 154);
	ctx.fillStyle = "#cbbba9";
	ctx.font = "18px Arial";
	ctx.fillText("EXPÉRIENCE", 56, 188);
	drawBar(ctx, 56, 202, 788, 18, profile.exp / (profile.level * 100), "#e6b85c");
	ctx.fillStyle = "#e8dccb";
	ctx.font = "15px Arial";
	ctx.fillText(`${profile.exp} / ${profile.level * 100} EXP`, 56, 238);

	const stats = [
		{ label: "VITALITÉ", value: `${profile.hp}/${profile.maxHp}`, ratio: profile.hp / profile.maxHp, color: "#e75e67" },
		{ label: "CHAKRA", value: `${profile.chakra}/${profile.maxChakra}`, ratio: profile.chakra / profile.maxChakra, color: "#5baeff" },
		{ label: "ATTAQUE", value: profile.attack, ratio: Math.min(profile.attack / 100, 1), color: "#f6a64a" },
		{ label: "DÉFENSE", value: profile.defense, ratio: Math.min(profile.defense / 100, 1), color: "#72cf91" }
	];

	stats.forEach((stat, index) => {
		const x = 56 + index * 202;
		const y = 274;
		roundedRect(ctx, x, y, 184, 104, 12);
		ctx.fillStyle = "rgba(255,255,255,0.055)";
		ctx.fill();
		ctx.strokeStyle = "rgba(230,184,92,0.24)";
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.fillStyle = "#cbbba9";
		ctx.font = "bold 13px Arial";
		ctx.fillText(stat.label, x + 14, y + 26);
		ctx.fillStyle = "#fff4e5";
		ctx.font = "bold 23px Arial";
		ctx.fillText(String(stat.value), x + 14, y + 59);
		drawBar(ctx, x + 14, y + 77, 156, 8, stat.ratio, stat.color);
	});

	ctx.fillStyle = "#f6d48f";
	ctx.font = "bold 20px Arial";
	ctx.fillText(`RYŌ  ${profile.ryo}`, 56, 428);
	ctx.fillStyle = "#cbbba9";
	ctx.font = "17px Arial";
	ctx.fillText(`MISSIONS ACCOMPLIES  ${profile.missions}`, 250, 428);

	if (profile.battle) {
		ctx.fillStyle = "#ff8585";
		ctx.font = "bold 17px Arial";
		ctx.fillText(`DUEL EN COURS  •  ${profile.battle.enemy}`, 56, 465);
		drawBar(ctx, 56, 477, 788, 13, profile.battle.hp / profile.battle.maxHp, "#e75e67");
		ctx.fillStyle = "#e8dccb";
		ctx.font = "14px Arial";
		ctx.fillText(`PV ADVERSAIRE  ${profile.battle.hp}/${profile.battle.maxHp}`, 56, 510);
	} else {
		ctx.fillStyle = "#cbbba9";
		ctx.font = "16px Arial";
		ctx.fillText("AUCUN DUEL EN COURS  •  Lance « naruto combat » pour combattre", 56, 480);
	}

	return canvas.toBuffer("image/png");
}
