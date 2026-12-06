const DEFAULT_THRESHOLD = 5;
const DEFAULT_WINDOW_MS = 10_000;
const CONTINUED_THRESHOLD = 3;
const activityByUser = new Map();

module.exports = {
	config: {
		name: "spam",
		version: "1.0",
		author: "Camille-kyo30",
		countDown: 5,
		role: 1,
		description: {
			fr: "Active ou désactive la protection contre le spam de commandes",
			en: "Enable or disable command-spam protection"
		},
		category: "protection",
		guide: {
			fr: "{pn} on | off",
			en: "{pn} on | off"
		}
	},

	onStart: async function ({ args, event, message, threadsData }) {
		const setting = args[0]?.toLowerCase();
		if (!["on", "off"].includes(setting))
			return message.reply("Utilisation : spam on | off (réservé aux administrateurs du groupe).");

		await threadsData.set(event.threadID, setting === "on", "data.commandSpamProtection.enabled");
		return message.reply(setting === "on"
			? "✅ Protection anti-spam activée : 5 commandes en 10 secondes déclenchent un avertissement. En cas de récidive, le bot quittera le groupe."
			: "✅ Protection anti-spam désactivée.");
	},

	// onChat is called for every new message; only prefixed, recognized commands are counted.
	onChat: async function ({ api, event, prefix, role, threadsData }) {
		const { threadID, senderID, body, isGroup } = event;
		if (!isGroup || !threadID || !senderID || !body || role > 0)
			return;

		const threadData = global.db?.allThreadData?.find(thread => String(thread.threadID) === String(threadID));
		if (threadData?.data?.commandSpamProtection?.enabled !== true)
			return;

		const trimmedBody = body.trim();
		if (!trimmedBody.startsWith(prefix))
			return;

		const commandName = trimmedBody.slice(prefix.length).trim().split(/\s+/)[0]?.toLowerCase();
		if (!commandName || commandName === this.config.name)
			return;

		const command = global.GoatBot?.commands?.get(commandName)
			|| global.GoatBot?.commands?.get(global.GoatBot?.aliases?.get(commandName));
		if (!command)
			return;

		const key = `${threadID}:${senderID}`;
		const now = Date.now();
		let record = activityByUser.get(key);
		if (!record || now - record.lastActivity > DEFAULT_WINDOW_MS * 2) {
			record = { timestamps: [], warned: false, lastActivity: now };
			activityByUser.set(key, record);
		}

		record.lastActivity = now;
		record.timestamps = record.timestamps.filter(timestamp => now - timestamp < DEFAULT_WINDOW_MS);
		record.timestamps.push(now);

		const threshold = record.warned ? CONTINUED_THRESHOLD : DEFAULT_THRESHOLD;
		if (record.timestamps.length < threshold)
			return;

		// Clear this user's window before taking action so concurrent messages cannot trigger duplicate actions.
		record.timestamps = [];
		if (!record.warned) {
			record.warned = true;
			await api.sendMessage(
				`⚠️ Arrête le spam de commandes : ${DEFAULT_THRESHOLD} commandes en 10 secondes. Si tu continues, le bot quittera ce groupe.`,
				threadID
			);
			return;
		}

		activityByUser.delete(key);
		try {
			await api.sendMessage("⛔ Le spam de commandes continue malgré l'avertissement. Le bot quitte maintenant ce groupe.", threadID);
		} finally {
			api.removeUserFromGroup(api.getCurrentUserID(), threadID, error => {
				if (error)
					global.utils?.log?.warn?.("COMMAND_SPAM", `Impossible de faire quitter le bot du groupe ${threadID}: ${error.message || error}`);
			});
		}
	}
};
