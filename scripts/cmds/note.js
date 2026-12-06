module.exports = {
  config: {
    name: "note",
    version: "1.0",
    author: "Camille",
    countDown: 10,
    role: 2,
    category: "owner",
    description: {
      fr: "Modifie la pensée (bio) du compte Facebook du bot",
      en: "Updates the bot's Facebook account thought (bio)"
    },
    guide: {
      fr: "{pn} <texte> — {pn} off pour effacer la pensée",
      en: "{pn} <text> — {pn} off to clear the thought"
    }
  },

  onStart: async function ({ api, args, message }) {
    const thought = args.join(" ").trim();

    if (!thought) {
      return message.reply("Écris le texte à mettre en pensée. Exemple : note Je suis en ligne !");
    }

    try {
      await new Promise((resolve, reject) => {
        api.changeBio(thought.toLowerCase() === "off" ? "" : thought, (error) => {
          if (error) return reject(error);
          resolve();
        });
      });

      return message.reply(
        thought.toLowerCase() === "off"
          ? "✅ La pensée du compte Facebook du bot a été effacée."
          : "✅ La pensée du compte Facebook du bot a été mise à jour."
      );
    } catch (error) {
      console.error("[note] Erreur lors de la mise à jour de la pensée :", error);
      return message.reply("❌ Impossible de modifier la pensée du compte Facebook du bot. Vérifie que cette fonction est prise en charge par l’API.");
    }
  }
};
