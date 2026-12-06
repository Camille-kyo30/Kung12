const { createCanvas } = require("canvas");

const QUEST_COOLDOWN = 10 * 60 * 1000;
const TRAIN_COOLDOWN = 30 * 60 * 1000;

const DEFAULT_PROFILE = {
	level: 1,
	exp: 0,
	hp: 100,
	maxHp: 100,
	strength: 10,
	agility: 5,
	intelligence: 5,
	gold: 0,
	lastQuestAt: 0,
	lastTrainingAt: 0,
	activeDungeon: null
};

const MONSTERS = [
	{ name: "Loup des ombres", hp: 34, attack: 7 },
	{ name: "Fangeux de pierre", hp: 43, attack: 9 },
	{ name: "Chevalier spectral", hp: 54, attack: 11 }
];

module.exports = {
	config: {
		name: "sololeveling",
		aliases: ["solo", "systeme"],
		version: "1.0",
		author: "Camille-kyo30",
		countDown: 3,
		role: 0,
		description: {
			fr: "Jeu solo RPG inspiré de Solo Leveling, avec interface canvas",
			en: "Solo Leveling-inspired RPG with a canvas interface"
		},
		category: "game",
		guide: {
			fr: "{pn} : affiche ton statut\n{pn} quête : accomplir une quête (10 min)\n{pn} donjon : entrer dans un donjon\n{pn} attaque : combattre le monstre\n{pn} entraînement : gagner de l'EXP (30 min)\n{pn} soin : récupérer des PV contre de l'or\n{pn} aide : afficher les commandes",
			en: "{pn}: show your status\n{pn} quest: complete a quest (10 min)\n{pn} dungeon: enter a dungeon\n{pn} attack: fight the monster\n{pn} train: gain EXP (30 min)\n{pn} heal: restore HP for gold\n{pn} help: show commands"
		}
	},

	onStart: async function ({ args, event, message, usersData }) {
		const userID = event.senderID;
		const userData = await usersData.get(userID);
		const profile = normalizeProfile(userData.data?.soloLeveling);
		const action = (args[0] || "status").toLowerCase();
		let result = "";

		switch (action) {
			case "aide":
			case "help":
				return message.reply(
					"╔══════〔 SYSTÈME 〕══════╗\n" +
					"• solo / solo stats — statut et statistiques\n" +
					"• solo quête — quête répétable toutes les 10 min\n" +
					"• solo donjon — entrer dans un donjon de 3 salles\n" +
					"• solo attaque — attaquer le monstre (à répéter)\n" +
					"• solo entraînement — gagner de l'EXP toutes les 30 min\n" +
					"• solo soin — acheter une potion avec de l'or\n" +
					"╚══════════════════════════╝\nLes progrès sont sauvegardés séparément pour chaque joueur."
				);

			case "quête":
			case "quete":
			case "quest": {
				const remaining = QUEST_COOLDOWN - (Date.now() - profile.lastQuestAt);
				if (remaining > 0)
					return message.reply(`⏳ Ta prochaine quête sera disponible dans ${formatDuration(remaining)}.`);

				profile.lastQuestAt = Date.now();
				const expReward = 25 + profile.level * 5;
				const goldReward = 20 + profile.level * 5;
				profile.exp += expReward;
				profile.gold += goldReward;
				result = `✅ Quête terminée ! +${expReward} EXP et +${goldReward} or.`;
				result += levelUp(profile);
				break;
			}

			case "donjon":
			case "dungeon": {
				if (profile.activeDungeon)
					return message.reply(`⚔️ Tu es déjà dans la salle ${profile.activeDungeon.floor}/3. Utilise « solo attaque » pour combattre.`);

				profile.activeDungeon = { floor: 1, monster: makeMonster(profile.level, 1) };
				result = `🚪 Donjon ouvert ! Tu entres dans la salle 1/3 : ${profile.activeDungeon.monster.name}.`;
				break;
			}

			case "attaque":
			case "attack": {
				const dungeon = profile.activeDungeon;
				if (!dungeon)
					return message.reply("Aucun donjon en cours. Utilise « solo donjon » pour commencer.");

				const monster = dungeon.monster;
				const playerDamage = Math.max(1, profile.strength + randomInt(0, 6));
				monster.hp = Math.max(0, monster.hp - playerDamage);
				result = `⚔️ Tu infliges ${playerDamage} dégâts à ${monster.name}.`;

				if (monster.hp <= 0) {
					const expReward = 20 + profile.level * 8 + dungeon.floor * 10;
					const goldReward = 15 + profile.level * 5 + dungeon.floor * 5;
					profile.exp += expReward;
					profile.gold += goldReward;
					result += `\n🏆 Monstre vaincu ! +${expReward} EXP, +${goldReward} or.`;
					result += levelUp(profile);

					if (dungeon.floor >= 3) {
						const bonus = 50 + profile.level * 10;
						profile.gold += bonus;
						profile.activeDungeon = null;
						result += `\n👑 Donjon terminé ! Bonus de victoire : +${bonus} or.`;
					} else {
						dungeon.floor++;
						dungeon.monster = makeMonster(profile.level, dungeon.floor);
						result += `\n➡️ Salle ${dungeon.floor}/3 : ${dungeon.monster.name} apparaît.`;
					}
				} else {
					const dodged = Math.random() < Math.min(0.25, profile.agility * 0.01);
				if (dodged) {
					result += "\n💨 Tu esquives l'attaque du monstre !";
				} else {
					const damage = Math.max(1, monster.attack + randomInt(0, 4) - Math.floor(profile.agility / 3));
					profile.hp = Math.max(0, profile.hp - damage);
					result += `\n💥 ${monster.name} te fait ${damage} dégâts.`;
				}

					if (profile.hp <= 0) {
						profile.activeDungeon = null;
						profile.hp = Math.max(1, Math.floor(profile.maxHp * 0.3));
						result += `\n🌀 Tu as été téléporté hors du donjon. Tu récupères ${profile.hp} PV.`;
					}
				}
				break;
			}

			case "entraînement":
			case "entrainement":
			case "train": {
				const remaining = TRAIN_COOLDOWN - (Date.now() - profile.lastTrainingAt);
				if (remaining > 0)
					return message.reply(`⏳ Repos nécessaire : entraînement disponible dans ${formatDuration(remaining)}.`);

				profile.lastTrainingAt = Date.now();
				const expReward = 15 + profile.level * 3;
				profile.exp += expReward;
				profile.strength += 1;
				result = `💪 Entraînement terminé ! +1 Force et +${expReward} EXP.`;
				result += levelUp(profile);
				break;
			}

			case "soin":
			case "heal": {
				const cost = 30 + profile.level * 10;
				if (profile.hp >= profile.maxHp)
					return message.reply("💚 Tes PV sont déjà au maximum.");
				if (profile.gold < cost)
					return message.reply(`💰 Il te faut ${cost} or pour acheter une potion. Tu en as ${profile.gold}.`);

				profile.gold -= cost;
				const healed = Math.min(profile.maxHp - profile.hp, Math.ceil(profile.maxHp * 0.5));
				profile.hp += healed;
				result = `🧪 Potion utilisée : +${healed} PV. (${profile.hp}/${profile.maxHp} PV, coût : ${cost} or)`;
				break;
			}

			case "stat":
			case "stats":
			case "status":
			default:
				break;
		}

		await usersData.set(userID, profile, "data.soloLeveling");
		const buffer = renderStatus(profile, result);
		return message.reply({
			body: result ? `${result}\n\n📜 Tableau du Système` : "📜 Tableau du Système — Solo Leveling",
			attachment: buffer
		});
	}
};

function normalizeProfile(saved = {}) {
	return {
		...DEFAULT_PROFILE,
		...(saved && typeof saved === "object" ? saved : {}),
		activeDungeon: saved?.activeDungeon || null
	};
}

function levelUp(profile) {
	let message = "";
	while (profile.exp >= profile.level * 100) {
		profile.exp -= profile.level * 100;
		profile.level++;
		profile.maxHp += 15;
		profile.hp = profile.maxHp;
		profile.strength += 2;
		profile.agility += 1;
		profile.intelligence += 1;
		message += `\n✨ NIVEAU SUPÉRIEUR ! Tu es maintenant niveau ${profile.level}. PV restaurés et statistiques augmentées.`;
	}
	return message;
}

function makeMonster(level, floor) {
	const base = MONSTERS[floor - 1];
	return {
		name: base.name,
		hp: base.hp + Math.max(0, level - 1) * 8,
		maxHp: base.hp + Math.max(0, level - 1) * 8,
		attack: base.attack + Math.max(0, level - 1) * 2
	};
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
	ctx.fillStyle = "#17243c";
	ctx.fill();
	const filled = Math.max(0, Math.min(width, width * ratio));
	if (filled > 0) {
		roundedRect(ctx, x, y, filled, height, height / 2);
		ctx.fillStyle = color;
		ctx.fill();
	}
}

function renderStatus(profile, notice = "") {
	const width = 900;
	const height = 560;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	const background = ctx.createLinearGradient(0, 0, width, height);
	background.addColorStop(0, "#07101f");
	background.addColorStop(1, "#111b35");
	ctx.fillStyle = background;
	ctx.fillRect(0, 0, width, height);

	// Original dark-fantasy system panel; no anime artwork or logos are used.
	ctx.strokeStyle = "#48d7ff";
	ctx.lineWidth = 3;
	roundedRect(ctx, 22, 22, width - 44, height - 44, 18);
	ctx.stroke();
	ctx.fillStyle = "#48d7ff";
	ctx.font = "bold 18px Arial";
	ctx.textAlign = "left";
	ctx.fillText("SYSTEM  /  PLAYER PROFILE", 52, 62);
	ctx.textAlign = "right";
	ctx.fillText("SOLO MODE", width - 52, 62);

	ctx.textAlign = "left";
	ctx.fillStyle = "#f3f7ff";
	ctx.font = "bold 43px Arial";
	ctx.fillText(`HUNTER  •  LV.${profile.level}`, 52, 125);
	ctx.fillStyle = "#8ea6c8";
	ctx.font = "20px Arial";
	ctx.fillText("PROGRESSION", 54, 166);
	drawBar(ctx, 54, 182, 792, 20, profile.exp / (profile.level * 100), "#4bd9ff");
	ctx.fillStyle = "#c5d5ec";
	ctx.font = "16px Arial";
	ctx.fillText(`${profile.exp} / ${profile.level * 100} EXP`, 54, 226);

	const cardY = 260;
	const cards = [
		{ label: "VITALITÉ", value: `${profile.hp} / ${profile.maxHp}`, ratio: profile.hp / profile.maxHp, color: "#45e39a" },
		{ label: "FORCE", value: String(profile.strength), ratio: Math.min(profile.strength / 100, 1), color: "#ffbd4a" },
		{ label: "AGILITÉ", value: String(profile.agility), ratio: Math.min(profile.agility / 100, 1), color: "#b989ff" },
		{ label: "INTELLIGENCE", value: String(profile.intelligence), ratio: Math.min(profile.intelligence / 100, 1), color: "#54caff" }
	];

	cards.forEach((card, index) => {
		const x = 54 + index * 202;
		roundedRect(ctx, x, cardY, 184, 105, 12);
		ctx.fillStyle = "rgba(255,255,255,0.045)";
		ctx.fill();
		ctx.strokeStyle = "rgba(111,190,255,0.25)";
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.fillStyle = "#8ea6c8";
		ctx.font = "bold 13px Arial";
		ctx.fillText(card.label, x + 14, cardY + 27);
		ctx.fillStyle = "#f3f7ff";
		ctx.font = "bold 23px Arial";
		ctx.fillText(card.value, x + 14, cardY + 61);
		drawBar(ctx, x + 14, cardY + 77, 156, 8, card.ratio, card.color);
	});

	ctx.fillStyle = "#f3f7ff";
	ctx.font = "bold 21px Arial";
	ctx.fillText(`OR  ${profile.gold}`, 56, 410);

	if (profile.activeDungeon) {
		const { floor, monster } = profile.activeDungeon;
		ctx.fillStyle = "#ff6f91";
		ctx.font = "bold 18px Arial";
		ctx.fillText(`DONJON  •  SALLE ${floor}/3  •  ${monster.name}`, 56, 452);
		drawBar(ctx, 56, 468, 790, 14, monster.hp / monster.maxHp, "#ff5277");
		ctx.fillStyle = "#c5d5ec";
		ctx.font = "15px Arial";
		ctx.fillText(`PV DU MONSTRE : ${monster.hp} / ${monster.maxHp}`, 56, 508);
	} else {
		ctx.fillStyle = "#8ea6c8";
		ctx.font = "18px Arial";
		ctx.fillText("AUCUN DONJON ACTIF  •  Utilise « solo donjon » pour commencer", 56, 466);
	}

	if (notice) {
		ctx.fillStyle = "#b8eaff";
		ctx.font = "bold 16px Arial";
		ctx.fillText(notice.replace(/\n/g, "  ").slice(0, 100), 56, 535);
	}

	return canvas.toBuffer("image/png");
}
