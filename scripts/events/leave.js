const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const axios = require("axios");
const path = require("path");

module.exports = {
	config: {
		name: "leave",
		version: "1.1.0",
		author: "Camille uchiha 🎀",
		countDown: 5,
		role: 0,
		description: "Envoie une carte Canvas lorsqu'un membre quitte ou est retiré du groupe",
		category: "events",
		guide: {
			en: "S'active automatiquement lorsqu'un membre quitte le groupe.",
			fr: "S'active automatiquement lorsqu'un membre quitte le groupe."
		}
	},

	// GoatBot appelle cette fonction pour les événements du groupe
	onEvent: async function ({ api, event, threadsData, usersData }) {
		const type = event.logMessageType;
		if (!["log:unsubscribe", "log:remove_user", "log:participant-left"].includes(type)) return;

		const logData = event.logMessageData || {};

		// nkx-fca peut utiliser plusieurs noms selon la version
		const leftUserID = String(
			logData.leftParticipantFbId
			|| logData.leftParticipantId
			|| logData.participant_id
			|| logData.userId
			|| logData.targetId
			|| event.leftParticipantFbId
			|| event.participantID
			|| ""
		);

		if (!leftUserID) {
			console.error("[leave] ID du membre quitté introuvable:", logData);
			return;
		}

		const botID = String(api.getCurrentUserID());
		if (leftUserID === botID) return;

		const { threadID, author } = event;
		if (!threadID) return;

		const threadInfo = await threadsData.get(threadID) || {};
		const threadName = threadInfo.threadName || "ce groupe";

		let groupAvatarImg = null;
		if (threadInfo.imageSrc) {
			try {
				const response = await axios.get(threadInfo.imageSrc, {
					responseType: "arraybuffer",
					maxRedirects: 5,
					timeout: 15000
				});
				groupAvatarImg = await loadImage(Buffer.from(response.data));
			} catch (error) {
				console.error("[leave] Impossible de charger l'avatar du groupe:", error.message);
			}
		}

		let leftUserName = "Un membre";
		try {
			const leftUserInfo = await usersData.get(leftUserID);
			leftUserName = leftUserInfo?.name || logData.leftParticipantName || leftUserName;
		} catch (error) {
			console.error("[leave] Impossible de récupérer le nom du membre:", error.message);
		}

		const wasKicked = Boolean(author && String(author) !== leftUserID);
		let actorName = "elle-même";
		let actorAvatarImg = null;

		if (wasKicked) {
			try {
				const actorInfo = await usersData.get(author);
				actorName = actorInfo?.name || "quelqu'un";

				const actorAvatarUrl = `https://graph.facebook.com/${author}/picture?width=200&height=200`;
				const response = await axios.get(actorAvatarUrl, {
					responseType: "arraybuffer",
					maxRedirects: 5,
					timeout: 15000
				});
				actorAvatarImg = await loadImage(Buffer.from(response.data));
			} catch (error) {
				console.error("[leave] Impossible de charger l'auteur du retrait:", error.message);
			}
		}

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

		try {
			const avatarUrl = `https://graph.facebook.com/${leftUserID}/picture?width=500&height=500`;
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
			let drawWidth;
			let drawHeight;
			let drawX;
			let drawY;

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
			ctx.fillStyle = "rgba(10, 8, 20, 0.65)";
			ctx.fillRect(0, 0, canvas.width, canvas.height);

			ctx.fillStyle = "rgba(240, 79, 79, 0.15)";
			ctx.beginPath();
			ctx.arc(900, 100, 200, 0, Math.PI * 2);
			ctx.fill();

			ctx.fillStyle = "rgba(254, 128, 0, 0.1)";
			ctx.beginPath();
			ctx.arc(100, 400, 150, 0, Math.PI * 2);
			ctx.fill();

			if (groupAvatarImg) {
				const grpX = 70;
				const grpY = 60;
				const grpRadius = 32;

				ctx.save();
				ctx.beginPath();
				ctx.arc(grpX, grpY, grpRadius, 0, Math.PI * 2);
				ctx.closePath();
				ctx.clip();
				ctx.drawImage(groupAvatarImg, grpX - grpRadius, grpY - grpRadius, grpRadius * 2, grpRadius * 2);
				ctx.restore();

				ctx.strokeStyle = "#ff4f4f";
				ctx.lineWidth = 3;
				ctx.beginPath();
				ctx.arc(grpX, grpY, grpRadius, 0, Math.PI * 2);
				ctx.stroke();
			}

			ctx.textAlign = "left";
			ctx.fillStyle = "#ffffff";
			ctx.font = "bold 20px Arial";
			ctx.fillText(threadName, groupAvatarImg ? 115 : 40, 55);
			ctx.fillStyle = "#a0a0c0";
			ctx.font = "14px Arial";
			ctx.fillText("Groupe", groupAvatarImg ? 115 : 40, 75);

			const avatarX = 512;
			const avatarY = 180;
			const avatarRadius = 100;

			ctx.save();
			ctx.beginPath();
			ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
			ctx.closePath();
			ctx.clip();
			ctx.filter = "grayscale(70%)";
			ctx.drawImage(avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
			ctx.filter = "none";
			ctx.restore();

			ctx.strokeStyle = "#ff4f4f";
			ctx.lineWidth = 6;
			ctx.beginPath();
			ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
			ctx.stroke();

			ctx.textAlign = "center";
			ctx.fillStyle = "#ffffff";
			ctx.font = "bold 36px Arial";
			ctx.fillText("AU REVOIR !", 512, 330);

			ctx.fillStyle = "#ff4f4f";
			ctx.font = "bold 42px Arial";
			ctx.fillText(leftUserName, 512, 390);

			ctx.fillStyle = "#a0a0c0";
			ctx.font = "italic 24px Arial";
			ctx.fillText(`A quitté : ${threadName}`, 512, 440);

			if (wasKicked && actorAvatarImg) {
				const actX = 90;
				const actY = 460;
				const actRadius = 35;

				ctx.save();
				ctx.beginPath();
				ctx.arc(actX, actY, actRadius, 0, Math.PI * 2);
				ctx.closePath();
				ctx.clip();
				ctx.drawImage(actorAvatarImg, actX - actRadius, actY - actRadius, actRadius * 2, actRadius * 2);
				ctx.restore();

				ctx.strokeStyle = "#ff4f4f";
				ctx.lineWidth = 3;
				ctx.beginPath();
				ctx.arc(actX, actY, actRadius, 0, Math.PI * 2);
				ctx.stroke();
			}

			ctx.textAlign = "left";
			ctx.fillStyle = "#ffffff";
			ctx.font = "18px Arial";
			ctx.fillText(
				wasKicked ? `Retiré par : ${actorName}` : "Parti de lui-même / elle-même",
				wasKicked ? 140 : 90,
				455
			);

			ctx.textAlign = "right";
			ctx.fillStyle = "#a0a0c0";
			ctx.font = "16px Arial";
			ctx.fillText(dateStr, 934, 450);
			ctx.fillText(timeStr, 934, 470);

			const cachePath = path.join(__dirname, "cache", `leave_${threadID}_${leftUserID}_${Date.now()}.png`);
			await fs.ensureDir(path.dirname(cachePath));
			await fs.writeFile(cachePath, canvas.toBuffer("image/png"));

			await new Promise(resolve => {
				api.sendMessage({
					body: wasKicked
						? `${leftUserName} a été retiré(e) du groupe par ${actorName}.`
						: `${leftUserName} a quitté le groupe.`,
					attachment: fs.createReadStream(cachePath)
				}, threadID, error => {
					if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
					if (error) console.error("[leave] Erreur d'envoi:", error);
					resolve();
				});
			});
		} catch (error) {
			console.error("[leave] Erreur lors de la génération de la carte:", error);
			api.sendMessage(
				wasKicked
					? `${leftUserName} a été retiré(e) du groupe par ${actorName}.`
					: `${leftUserName} a quitté le groupe.`,
				threadID
			);
		}
	}
};
