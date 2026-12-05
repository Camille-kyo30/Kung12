module.exports = {
  config: {
    name: "callad",
    version: "1.0.0",
    author: "Camille Uchiha",
    countDown: 5,
    role: 0,
    description: {
      fr: "Envoie un message privé aux administrateurs du bot.",
      en: "Privately sends a message to the bot administrators."
    },
    category: "utility",
    guide: {
      fr: "{pn} <message> — envoie votre message aux administrateurs en privé.",
      en: "{pn} <message> — privately sends your message to the administrators."
    }
  },

  onStart: async function ({ api, event, args }) {
    const text = args.join(" ").trim();
    if (!text) return;

    const configuredAdmins = global.GoatBot?.config?.adminBot;
    const adminIDs = [...new Set((Array.isArray(configuredAdmins) ? configuredAdmins : [])
      .map(id => String(id).trim())
      .filter(Boolean))];

    // Never fall back to replying in the originating group or to the sender.
    if (!adminIDs.length) {
      console.error("[callad] Aucun administrateur n'est configuré dans adminBot.");
      return;
    }

    const senderID = String(event.senderID || "Inconnu");
    let senderName = event.senderName || "Utilisateur";
    if (senderID !== "Inconnu") {
      try {
        const info = await api.getUserInfo(senderID);
        senderName = info?.[senderID]?.name || senderName;
      } catch {}
    }

    let threadName = "Conversation privée";
    if (event.isGroup && event.threadID) {
      try {
        const info = await api.getThreadInfo(event.threadID);
        threadName = info?.threadName || "Groupe";
      } catch {
        threadName = "Groupe";
      }
    }

    const body = [
      "📩 Nouveau message via callad",
      `👤 De : ${senderName} (ID: ${senderID})`,
      event.isGroup ? `👥 Groupe : ${threadName} (ID: ${event.threadID})` : "📍 Reçu en conversation privée",
      "",
      "💬 Message :",
      text
    ].join("\n");

    const results = await Promise.allSettled(
      adminIDs.map(adminID => api.sendMessage(body, adminID))
    );
    const failures = results.filter(result => result.status === "rejected");
    if (failures.length) {
      console.error(`[callad] Échec d'envoi à ${failures.length} administrateur(s).`);
    }
  }
};
