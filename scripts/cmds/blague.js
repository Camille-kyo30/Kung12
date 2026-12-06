module.exports = {
  config: {
    name: "blague",
    aliases: ["joke", "rigolo"],
    version: "1.0",
    author: "Camille",
    countDown: 3,
    role: 0,
    category: "fun",
    description: {
      fr: "Affiche une blague française aléatoire",
      vi: "Hiển thị một câu đùa ngẫu nhiên",
      en: "Shows a random French joke"
    },
    guide: {
      fr: "   {pn}",
      vi: "   {pn}",
      en: "   {pn}"
    }
  },

  onStart: async function ({ message }) {
    const blagues = [
      "Pourquoi les plongeurs plongent-ils toujours en arrière ? Parce que sinon ils tombent dans le bateau.",
      "Que dit une imprimante dans une tempête ? J’ai le papier, mais il me manque les tensions.",
      "Pourquoi les fantômes sont-ils mauvais menteurs ? On peut voir à travers eux.",
      "Quel est l’aliment préféré des ordinateurs ? Les micro-chips.",
      "Pourquoi les canards ont-ils toujours autant d’amis ? Parce qu’ils sont tous canard-eux !",
      "Comment appelle-t-on un chat tombé dans un pot de peinture ? Un chat-peint.",
      "Pourquoi les poissons détestent-ils les ordinateurs ? Ils ont peur du net.",
      "Quel est le comble pour un électricien ? Ne pas être au courant.",
      "Que fait une fraise sur un cheval ? Tagada, tagada.",
      "Pourquoi les squelettes n’ont-ils pas peur des gens ? Ils n’ont pas de tripes.",
      "Quel est le sport préféré des insectes ? Le criquet.",
      "Pourquoi le livre de maths était-il triste ? Il avait trop de problèmes.",
      "Comment appelle-t-on un boomerang qui ne revient pas ? Un bâton.",
      "Que dit une abeille quand elle rentre à la ruche ? J’ai fait une butineuse nuit.",
      "Pourquoi les oiseaux restent-ils au chaud en hiver ? Ils ont des doudounes naturelles.",
      "Quel est le plat préféré des astronautes ? La soupe à l’apesanteur."
    ];

    const blague = blagues[Math.floor(Math.random() * blagues.length)];
    return message.reply(`😄 𝗕𝗟𝗔𝗚𝗨𝗘\n\n${blague}`);
  }
};
