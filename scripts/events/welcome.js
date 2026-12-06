const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const axios = require("axios");
const path = require("path");

module.exports = {
	config: {
		name: "welcome",
		version: "1.5.0",
		author: "Camille Uchiha 🎀",
		countDown: 5,
		role: 0,
		description: "Bienvenue automatique avec carte Canvas lorsqu'un membre rejoint le groupe",
		category: "events"
	},

	// GoatBot charge automatiquement les événements définis via onEvent
	onEvent: async function ({ api, event, threadsData, usersData }) {
		const eventType = event.logMessageType;
		if (!["log:subscribe", "log:add_user", "log:participant-added"].includes(eventType)) return;

		const logData = event.logMessageData || {};
		const addedParticipants =
			logData.addedParticipants
			|| logData.participantsAdded
			|| logData.participants
			|| event.addedParticipants
			|| [];

		if (!Array.isArray(addedParticipants) || addedParticipants.length === 0) {
			console.error("[welcome] Aucun participant trouvé dans l'événement:", logData);
			return;
		}

		const threadID = event.threadID;
		if (!threadID) return;

		const threadInfo = await threadsData.get(threadID) || {};
		const threadName = threadInfo.threadName || "ce groupe";
		const botID = String(api.getCurrentUserID());
		const author = event.author || event.senderID || logData.author;

		let inviterName = "quelqu'un";
		if (author) {
			try {
				const inviterInfo = await usersData.get(author);
				inviterName = inviterInfo?.name || inviterName;
			} catch (error) {
				console.error("[welcome] Impossible de récupérer l'auteur:", error.message);
			}
		}

		for (const participant of addedParticipants) {
			const userID = String(
				participant?.userFbId
				|| participant?.userID
				|| participant?.participant_id
				|| participant?.id
				|| ""
			);
			if (!userID) continue;

			const fullName = participant?.fullName || participant?.name || "Nouveau membre";

			// Ne pas envoyer la carte de bienvenue normale pour le bot
			if (userID === botID) {
				const botImageURL = "https://i.ibb.co/cX8mbg6f/8e13a5dca805.jpg";
				const cachePath = path.join(__dirname, "cache", `bot_join_${threadID}.jpg`);

				try {
					await fs.ensureDir(path.dirname(cachePath));
					const response = await axios.get(botImageURL, {
						responseType: "arraybuffer",
						maxRedirects: 5,
						timeout: 15000
					});
					await fs.outputFile(cachePath, Buffer.from(response.data));

					await new Promise(resolve => {
						api.sendMessage({
							body:
								`╭───────────────╮\n` +
								`      💤  N A G I\n` +
								`╰───────────────╯\n\n` +
								`Bon... me voilà.\n\n` +
								`Merci à ${inviterName} de m'avoir ajouté dans le groupe.\n\n` +
								`Je vais rester tranquille ici. Évitez juste de me donner trop de travail... 😴\n\n` +
								`📂 Groupe : ${threadName}\n\n` +
								`⚡ Système activé.\n🤖 Bot connecté avec succès.`,
							attachment: fs.createReadStream(cachePath)
						}, threadID, error => {
							if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
							if (error) console.error("[welcome] Erreur d'envoi du bot:", error);
							resolve();
						});
					});
				} catch (error) {
					console.error("[welcome] Erreur lors de l'accueil du bot:", error);
					api.sendMessage(
						`💤 Bon... me voilà dans ${threadName}.\n\nMerci de m'avoir ajouté, ${inviterName}. 😴`,
						threadID
					);
				}
				continue;
			}

			try {
				const avatarUrl = `https://graph.facebook.com/${userID}/picture?width=500&height=500`;
				const responseAvatar = await axios.get(avatarUrl, {
					responseType: "arraybuffer",
					maxRedirects: 5,
					timeout: 15000
				});
				const avatarImg = await loadImage(Buffer.from(responseAvatar.data));

				const canvas = createCanvas(1024, 500);
				const ctx = canvas.getContext("2d");

				const backgroundUrl = "https://i.ibb.co/jkgq4Nzt/a8364c99e94a.jpg";
				const responseBg = await axios.get(backgroundUrl, {
					responseType: "arraybuffer",
					maxRedirects: 5,
					timeout: 15000
				});
				const bgImg = await loadImage(Buffer.from(responseBg.data));

				const canvasRatio = canvas.width / canvas.height;
				const imgRatio = bgImg.width / bgImg.height;
				let drawWidth, drawHeight, drawX, drawY;

				if (imgRatio > canvasRatio) {
					drawHeight = canvas.height;
					drawWidth = bgImg.width * (canvas.height / bgImg.height);
					drawX = (canvas.width - drawWidth) / 2;
					drawY = 0;
				} else {
					drawWidth = canvas.width;
					drawHeight = bgImg.height * (canvas.width / bgImg.width);
					drawX = 0;
					drawY = (canvas.height - drawHeight) / 2;
				}

				ctx.drawImage(bgImg, drawX, drawY, drawWidth, drawHeight);
				ctx.fillStyle = "rgba(10, 8, 20, 0.55)";
				ctx.fillRect(0, 0, canvas.width, canvas.height);

				ctx.fillStyle = "rgba(122, 79, 240, 0.15)";
				ctx.beginPath();
				ctx.arc(900, 100, 200, 0, Math.PI * 2);
				ctx.fill();

				ctx.fillStyle = "rgba(0, 242, 254, 0.1)";
				ctx.beginPath();
				ctx.arc(100, 400, 150, 0, Math.PI * 2);
				ctx.fill();

				const avatarX = 512;
				const avatarY = 180;
				const avatarRadius = 100;

				ctx.save();
				ctx.beginPath();
				ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
				ctx.closePath();
				ctx.clip();
				ctx.drawImage(avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
				ctx.restore();

				ctx.strokeStyle = "#00f2fe";
				ctx.lineWidth = 6;
				ctx.beginPath();
				ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
				ctx.stroke();

				ctx.textAlign = "center";
				ctx.fillStyle = "#ffffff";
				ctx.font = "bold 36px Arial";
				ctx.fillText("BIENVENUE !", 512, 330);

				ctx.fillStyle = "#00f2fe";
				ctx.font = "bold 42px Arial";
				ctx.fillText(fullName, 512, 390);

				ctx.fillStyle = "#a0a0c0";
				ctx.font = "italic 24px Arial";
				ctx.fillText(`Bienvenue dans : ${threadName}`, 512, 440);

				const now = new Date();
				const dateStr = now.toLocaleDateString("fr-FR", {
					day: "2-digit",
					month: "long",
					year: "numeric"
				});
				const timeStr = now.toLocaleTimeString("fr-FR", {
					hour: "2-digit",
					minute: "2-digit"
				});

				ctx.textAlign = "right";
				ctx.fillStyle = "#a0a0c0";
				ctx.font = "16px Arial";
				ctx.fillText(dateStr, 934, 450);
				ctx.fillText(timeStr, 934, 470);

				const cachePath = path.join(__dirname, "cache", `welcome_${threadID}_${userID}_${Date.now()}.png`);
				await fs.ensureDir(path.dirname(cachePath));
				await fs.writeFile(cachePath, canvas.toBuffer("image/png"));

				await new Promise(resolve => {
					api.sendMessage({
						body:
							`╭───〔 💤 BIENVENUE 〕───╮\n` +
							`│ ${fullName}\n│\n` +
							`│ Prends le temps de découvrir\n` +
							`│ le groupe et de lire le règlement.\n` +
							`╰────────��───────────╯`,
						attachment: fs.createReadStream(cachePath)
					}, threadID, error => {
						if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
						if (error) console.error("[welcome] Erreur d'envoi:", error);
						resolve();
					});
				});
			} catch (error) {
				console.error("[welcome] Erreur lors de la génération de la carte:", error);
				api.sendMessage(`💤 Bienvenue ${fullName} dans le groupe !`, threadID);
			}
		}
	}
};
