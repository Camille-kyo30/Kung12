const ADMIN_LOG_MESSAGE = "🎀 Mini bot 🎀\n━━━━━━━━━━━━━━\nLe système de log automatique est activé. Les alertes seront envoyées uniquement en message privé aux administrateurs configurés.";

function getAdminIDs() {
  const configuredAdmins = global.GoatBot?.config?.adminBot;
  return [...new Set((Array.isArray(configuredAdmins) ? configuredAdmins : [])
    .map(id => String(id).trim())
    .filter(Boolean))];
}

module.exports = {
  config: {
    name: "logc",
    version: "1.0.0",
    author: "Camille Uchiha",
    countDown: 5,
    role: 2,
    description: {
      fr: "Notifie les administrateurs en privé lorsque le bot rejoint un nouveau groupe.",
      en: "Privately notifies administrators when the bot joins a new group."
    },
    category: "admin",
    guide: {
      fr: "Cette commande fonctionne automatiquement en arrière-plan.",
      en: "This command runs automatically in the background."
    }
  },

  onStart: async function ({ api }) {
    const adminIDs = getAdminIDs();
    if (!adminIDs.length) {
      console.error("[logc] Aucun administrateur n'est configuré dans adminBot.");
      return;
    }

    const results = await Promise.allSettled(
      adminIDs.map(adminID => api.sendMessage(ADMIN_LOG_MESSAGE, adminID))
    );
    if (results.some(result => result.status === "rejected")) {
      console.error("[logc] Impossible d'envoyer la confirmation de démarrage à un administrateur.");
    }
  },

  onEvent: async function ({ api, event, threadsData }) {
    try {
      if (event.logMessageType !== "log:subscribe") return;

      const botID = String(api.getCurrentUserID());
      const addedParticipants = event.logMessageData?.addedParticipants || [];
      if (!addedParticipants.some(participant => String(participant.userFbId) === botID)) return;

      const adminIDs = getAdminIDs();
      if (!adminIDs.length) {
        console.error("[logc] Aucun administrateur n'est configuré dans adminBot.");
        return;
      }

      const threadID = event.threadID;
      const threadInfo = await threadsData.get(threadID).catch(() => null);
      const threadName = threadInfo?.threadName || "Groupe sans nom";
      const body = [
        "🎀 Mini bot 🎀",
        "━━━━━━━━━━━━━━",
        "🔔 ALERTE : Nouveau groupe",
        "Le bot vient d'être ajouté dans un groupe.",
        `Nom du groupe : ${threadName}`,
        `ID du groupe : ${threadID}`
      ].join("\n");

      const results = await Promise.allSettled(
        adminIDs.map(adminID => api.sendMessage(body, adminID))
      );
      if (results.some(result => result.status === "rejected")) {
        console.error("[logc] Impossible d'envoyer une alerte à un administrateur.");
      }
    } catch (error) {
      console.error("Erreur dans le logger d'ajout :", error);
    }
  }
};
