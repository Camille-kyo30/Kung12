const fs = require("fs-extra");
const SpamTracker = require("../../func/spamTracker.js");
const CooldownManager = require("../../func/cooldownManager.js");
const analyticsBatcher = require("../../func/analyticsBatcher.js");
const nullAndUndefined = [undefined, null];

function getAdminPrivateResponseConfig(command) {
        const config = command?.config || {};
        const role = typeof config.role === "number"
                ? config.role
                : config.role?.onStart;

        return {
                isAdminCommand: role === 2,
                replyInGroup: config.replyInGroup === true
        };
}

async function sendAdminCommandResponse(api, senderID, form, options = {}) {
        const adminBot = global.GoatBot?.config?.adminBot || [];
        const ids = [...new Set([String(senderID), ...adminBot.map(String)])]
                .filter(Boolean);

        for (const id of ids) {
                try {
                        await api.sendMessage(form, id, options.callback);
                } catch (error) {
                        console.error(`[ADMIN_PRIVATE_REPLY] Échec d'envoi à ${id}:`, error?.message || error);
                }
        }
}

// Initialize optimized spam tracker on module load
const spamTracker = new SpamTracker({
	commandThreshold: 8,
	timeWindow: 10000,
	banDuration: 24 * 60 * 60 * 1000,
	maxEntries: 1000,
	cleanupInterval: 60000
});

const cooldownManager = require("../../func/cooldownManager.js");

function getType(obj) {
	return Object.prototype.toString.call(obj).slice(8, -1);
}

async function checkSpamBannedThread(threadID, globalData) {
	if (spamTracker.isBanned(threadID)) return true;
	const spamBannedThreads = await globalData.get("spamBannedThreads", "data", {});
	if (spamBannedThreads[threadID]) {
		if (spamBannedThreads[threadID].expireTime > Date.now()) {
			spamTracker.banThread(threadID, spamBannedThreads[threadID].reason, spamBannedThreads[threadID].expireTime - Date.now());
			return true;
		} else {
			delete spamBannedThreads[threadID];
			await globalData.set("spamBannedThreads", spamBannedThreads, "data");
		}
	}
	return false;
}

async function trackCommandSpam(threadID, threadName, globalData, message) {
	const config = global.GoatBot.config;
	const spamConfig = config.spamProtection || {
		commandThreshold: 8,
		timeWindow: 10,
		banDuration: 24
	};
	spamTracker.options.commandThreshold = spamConfig.commandThreshold;
	spamTracker.options.timeWindow = spamConfig.timeWindow * 1000;
	spamTracker.options.banDuration = spamConfig.banDuration * 60 * 60 * 1000;
	const result = spamTracker.trackCommand(threadID, message.body?.split(' ')[0] || 'unknown');
	if (result.shouldBan) {
		const spamBannedThreads = await globalData.get("spamBannedThreads", "data", {});
		const banDuration = spamConfig.banDuration * 60 * 60 * 1000;
		const now = Date.now();
		spamBannedThreads[threadID] = {
			bannedAt: now,
			expireTime: now + banDuration,
			threadName: threadName || "Unknown",
			reason: "Command spam flood detected"
		};
		await globalData.set("spamBannedThreads", spamBannedThreads, "data");
		const hours = spamConfig.banDuration;
		message.reply(`⛔ | This group has been temporarily banned for ${hours} hours due to command spam.\n\nPlease wait or contact an admin to unban.`);
		global.utils.log.warn("SPAM_BAN", `Thread ${threadID} (${threadName}) banned for command spam`);
		return true;
	}
	return false;
}

function getRole(threadData, senderID) {
        const config = global.GoatBot.config;
        const adminBot = config.adminBot || [];
        const devUsers = config.devUsers || [];
        const premiumUsers = config.premiumUsers || [];
        if (!senderID) return 0;
        const adminBox = threadData ? threadData.adminIDs || [] : [];
        if (devUsers.includes(senderID.toString())) return 4;
        if (adminBot.includes(senderID.toString())) return 2;
        if (premiumUsers.includes(senderID.toString())) {
                const userData = global.db.allUserData.find(u => u.userID == senderID);
                if (userData && userData.data && userData.data.premiumExpireTime) {
                        if (userData.data.premiumExpireTime < Date.now()) {
                                global.temp.expiredPremiumUsers = global.temp.expiredPremiumUsers || [];
                                if (!global.temp.expiredPremiumUsers.includes(senderID))
                                        global.temp.expiredPremiumUsers.push(senderID);
                                return adminBox.map(String).includes(senderID.toString()) ? 1 : 0;
                        }
                }
                return 3;
        }
        if (adminBox.map(String).includes(senderID.toString())) return 1;
        return 0;
}

function canUseCommand(userRole, needRole) {
        if (userRole === 4 || userRole === 2) return true;
        if (userRole === 3) return needRole === 0 || needRole === 3;
        return needRole <= userRole;
}

async function checkMoneyRequirement(userData, requiredMoney) {
        if (!requiredMoney || requiredMoney <= 0) return true;
        const userMoney = userData.money || 0;
        return userMoney >= requiredMoney;
}

function getText(type, reason, time, targetID, lang) {
        const utils = global.utils;
        if (type == "userBanned") return utils.getText({ lang, head: "handlerEvents" }, "userBanned", reason, time, targetID);
        else if (type == "threadBanned") return utils.getText({ lang, head: "handlerEvents" }, "threadBanned", reason, time, targetID);
        else if (type == "onlyAdminBox") return utils.getText({ lang, head: "handlerEvents" }, "onlyAdminBox");
        else if (type == "onlyAdminBot") return utils.getText({ lang, head: "handlerEvents" }, "onlyAdminBot");
}

function replaceShortcutInLang(text, prefix, commandName) {
        return text
                .replace(/\{(?:p|prefix)\}/g, prefix)
                .replace(/\{(?:n|name)\}/g, commandName)
                .replace(/\{pn\}/g, `${prefix}${commandName}`);
}

function getRoleConfig(utils, command, isGroup, threadData, commandName) {
        let roleConfig;
        if (utils.isNumber(command.config.role)) {
                roleConfig = { onStart: command.config.role };
        } else if (typeof command.config.role == "object" && !Array.isArray(command.config.role)) {
                if (!command.config.role.onStart) command.config.role.onStart = 0;
                roleConfig = command.config.role;
        } else {
                roleConfig = { onStart: 0 };
        }
        if (isGroup) roleConfig.onStart = threadData.data.setRole?.[commandName] ?? roleConfig.onStart;
        for (const key of ["onChat", "onStart", "onReaction", "onReply"])
                if (roleConfig[key] == undefined) roleConfig[key] = roleConfig.onStart;
        return roleConfig;
}

function isBannedOrOnlyAdmin(userData, threadData, senderID, threadID, isGroup, commandName, message, lang) {
        const config = global.GoatBot.config;
        const { adminBot, hideNotiMessage } = config;
        const infoBannedUser = userData.banned;
        if (infoBannedUser.status == true) {
                const { reason, date } = infoBannedUser;
                if (hideNotiMessage.userBanned == false) message.reply(getText("userBanned", reason, date, senderID, lang));
                return true;
        }
        if (config.adminOnly.enable == true && !adminBot.includes(senderID) && !config.adminOnly.ignoreCommand.includes(commandName)) {
                if (hideNotiMessage.adminOnly == false) message.reply(getText("onlyAdminBot", null, null, null, lang));
                return true;
        }
        if (isGroup == true) {
                if (threadData.data.onlyAdminBox === true && !threadData.adminIDs.includes(senderID) && !(threadData.data.ignoreCommanToOnlyAdminBox || []).includes(commandName)) {
                        if (!threadData.data.hideNotiMessageOnlyAdminBox) message.reply(getText("onlyAdminBox", null, null, null, lang));
                        return true;
                }
                const infoBannedThread = threadData.banned;
                if (infoBannedThread.status == true) {
                        const { reason, date } = infoBannedThread;
                        if (hideNotiMessage.threadBanned == false) message.reply(getText("threadBanned", reason, date, threadID, lang));
                        return true;
                }
        }
        return false;
}

function createGetText2(langCode, pathCustomLang, prefix, command) {
        const commandType = command.config.countDown ? "command" : "command event";
        const commandName = command.config.name;
        let customLang = {};
        let getText2 = () => { };
        if (fs.existsSync(pathCustomLang)) customLang = require(pathCustomLang)[commandName]?.text || {};
        if (command.langs || customLang || {}) {
                getText2 = function (key, ...args) {
                        let lang = command.langs?.[langCode]?.[key] || customLang[key] || "";
                        lang = replaceShortcutInLang(lang, prefix, commandName);
                        for (let i = args.length - 1; i >= 0; i--) lang = lang.replace(new RegExp(`%${i + 1}`, "g"), args[i]);
                        return lang || `❌ Can't find text on language "${langCode}" for ${commandType} "${commandName}" with key "${key}"`;
                };
        }
        return getText2;
}

module.exports = function (api, threadModel, userModel, dashBoardModel, globalModel, usersData, threadsData, dashBoardData, globalData) {
        return async function (event, message) {

                const { utils, client, GoatBot } = global;
                const { getPrefix, removeHomeDir, log, getTime } = utils;
                const { config, configCommands: { envGlobal, envCommands, envEvents } } = GoatBot;
                const { autoRefreshThreadInfoFirstTime } = config.database;
                let { hideNotiMessage = {} } = config;

                const { body, messageID, threadID, isGroup } = event;
                if (!threadID) return;

                const senderID = event.userID || event.senderID || event.author;

                let threadData = global.db.allThreadData.find(t => t.threadID == threadID);
                let userData = global.db.allUserData.find(u => u.userID == senderID);

                if (!userData && !isNaN(senderID)) userData = await usersData.create(senderID);
                if (!threadData && !isNaN(threadID)) {
                        if (global.temp.createThreadDataError.includes(threadID)) return;
                        threadData = await threadsData.create(threadID);
                        global.db.receivedTheFirstMessage[threadID] = true;
                } else {
                        if (autoRefreshThreadInfoFirstTime === true && !global.db.receivedTheFirstMessage[threadID]) {
                                global.db.receivedTheFirstMessage[threadID] = true;
                                await threadsData.refreshInfo(threadID);
                        }
                }

                if (typeof threadData.settings.hideNotiMessage == "object") hideNotiMessage = threadData.settings.hideNotiMessage;

                const prefix = getPrefix(threadID);
                const role = getRole(threadData, senderID);

                // For role 2 commands, redirect normal reply/send calls to private messages.
                // Set `replyInGroup: true` in a command config to keep group replies explicit.
                const adminMessage = {
                        ...message,
                        reply: async (form, callback, options = {}) => {
                                let commandName = event.body ? event.body.trim().split(/ +/)[0].replace(/^\S*?/, "") : "";
                                const directCommandName = event.body?.startsWith(prefix)
                                        ? event.body.slice(prefix.length).trim().split(/ +/)[0]?.toLower
                                        ?.LowerCase?.()
                                        : null;
                                const resolvedCommandName = directCommandName
                                        || event.body?.trim().split(/ +/)[0]?.toLowerCase();
                                const command = GoatBot.commands.get(resolvedCommandName)
                                        || GoatBot.commands.get(GoatBot.aliases.get(resolvedCommandName));
                                const privateConfig = getAdminPrivateResponseConfig(command);

                                if (privateConfig.isAdminCommand && !privateConfig.replyInGroup)
                                        return await sendAdminCommandResponse(api, senderID, form, { callback });
                                return await message.reply(form, callback, options);
                        },
                        send: async (form, callback, options = {}) => {
                                const resolvedCommandName = event.body?.startsWith(prefix)
                                        ? event.body.slice(prefix.length).trim().split(/ +/)[0]?.toLowerCase()
                                        : event.body?.trim().split(/ +/)[0]?.toLowerCase();
                                const command = GoatBot.commands.get(resolvedCommandName)
                                        || GoatBot.commands.get(GoatBot.aliases.get(resolvedCommandName));
                                const privateConfig = getAdminPrivateResponseConfig(command);

                                if (privateConfig.isAdminCommand && !privateConfig.replyInGroup)
                                        return await sendAdminCommandResponse(api, senderID, form, { callback });
                                return await message.send(form, callback, options);
                        }
                };

                const parameters = {
                        api, usersData, threadsData, message: adminMessage, event,
                        userModel, threadModel, prefix, dashBoardModel,
                        globalModel, dashBoardData, globalData, envCommands,
                        envEvents, envGlobal, role,
                        removeCommandNameFromBody: function removeCommandNameFromBody(body_, prefix_, commandName_) {
                                if ([body_, prefix_, commandName_].every(x => nullAndUndefined.includes(x)))
                                        throw new Error("Please provide body, prefix and commandName to use this function, this function without parameters only support for onStart");
                                for (let i = 0; i < arguments.length; i++)
                                        if (typeof arguments[i] != "string")
                                                throw new Error(`The parameter "${i + 1}" must be a string, but got "${getType(arguments[i])}"`);
                                return body_.replace(new RegExp(`^${prefix_}(\\s+|)${commandName_}`, "i"), "").trim();
                        }
                };
                const langCode = threadData.data.lang || config.language || "en";

                function createMessageSyntaxError(commandName) {
                        adminMessage.SyntaxError = async function () {
                                return await adminMessage.reply(utils.getText({ lang: langCode, head: "handlerEvents" }, "commandSyntaxError", prefix, commandName));
                        };
                }

                let isUserCallCommand = false;

                async function onStart() {
                        if (!body) return;
                        const noPrefixEnabled = config.noPrefix === true;
                        const userCanSkipPrefix = role === 2 || role === 4;
                        const hasPrefix = body.startsWith(prefix);
                        const hasNoPrefix = noPrefixEnabled && userCanSkipPrefix && !hasPrefix;
                        if (!hasPrefix && !hasNoPrefix) return;

                        if (hasPrefix && body.trim() === prefix.trim()) {
                                const userName = userData.name || senderID;
                                const text = utils.getText({ lang: langCode, head: "handlerEvents" }, "prefixOnly", userName, prefix);
                                if (!hideNotiMessage.prefixOnly)
                                        return await adminMessage.reply({ body: text, mentions: [{ tag: userName, id: senderID }] });
                                return true;
                        }

                        if (isGroup) {
                                const isSpamBanned = await checkSpamBannedThread(threadID, globalData);
                                if (isSpamBanned) {
                                        if (!hideNotiMessage.threadBanned) adminMessage.reply("This group is temporarily banned for command spam.");
                                        return;
                                }
                        }

                        const args = hasPrefix ? body.slice(prefix.length).trim().split(/ +/) : body.trim().split(/ +/);
                        let commandName = args.shift().toLowerCase();
                        let command = GoatBot.commands.get(commandName) || GoatBot.commands.get(GoatBot.aliases.get(commandName));
                        const aliasesData = threadData.data.aliases || {};
                        for (const cmdName in aliasesData) {
                                if (aliasesData[cmdName].includes(commandName)) {
                                        command = GoatBot.commands.get(cmdName);
                                        break;
                                }
                        }
                        if (command) commandName = command.config.name;

                        function removeCommandNameFromBody(body_, prefix_, commandName_) {
                                if (arguments.length) {
                                        if (typeof body_ != "string") throw new Error(`The first argument (body) must be a string, but got "${getType(body_)}"`);
                                        if (typeof prefix_ != "string") throw new Error(`The second argument (prefix) must be a string, but got "${getType(prefix_)}"`);
                                        if (typeof commandName_ != "string") throw new Error(`The third argument (commandName) must be a string, but got "${getType(commandName_)}"`);
                                        return body_.replace(new RegExp(`^${prefix_}(\\s+|)${commandName_}`, "i"), "").trim();
                                } else {
                                        return body.replace(new RegExp(`^${prefix}(\\s+|)${commandName}`, "i"), "").trim();
                                }
                        }

                        if (isBannedOrOnlyAdmin(userData, threadData, senderID, threadID, isGroup, commandName, adminMessage, langCode)) return;
                        if (!command) {
                                if (!hasPrefix) return;
                                if (!hideNotiMessage.commandNotFound)
                                        return await adminMessage.reply(`Unknown command: ${commandName}`);
                                return true;
                        }

                        const roleConfig = getRoleConfig(utils, command, isGroup, threadData, commandName);
                        const needRole = roleConfig.onStart;
                        if (!canUseCommand(role, needRole)) return;

                        let getCoolDown = command.config.countDown;
                        if ((!getCoolDown && getCoolDown !== 0) || isNaN(getCoolDown)) getCoolDown = 1;
                        const cooldownMs = getCoolDown * 1000;
                        const cooldownCheck = cooldownManager.checkCooldown(commandName, senderID, cooldownMs);
                        if (cooldownCheck.onCooldown)
                                return await adminMessage.reply(utils.getText({ lang: langCode, head: "handlerEvents" }, "waitingForCommand", cooldownCheck.remainingTime.toString()));

                        const time = getTime("DD/MM/YYYY HH:mm:ss");
                        isUserCallCommand = true;
                        try {
                                analyticsBatcher.record(commandName);
                                createMessageSyntaxError(commandName);
                                const getText2 = createGetText2(langCode, `${process.cwd()}/languages/cmds/${langCode}.js`, prefix, command);
                                await command.onStart({ ...parameters, args, commandName, getLang: getText2, removeCommandNameFromBody });
                                cooldownManager.setCooldown(commandName, senderID);
                                log.info("CALL COMMAND", `${commandName} | ${userData.name} | ${senderID} | ${threadID} | ${args.join(" ")}`);
                        } catch (err) {
                                log.err("CALL COMMAND", `An error occurred when calling the command ${commandName}`, err);
                                return await adminMessage.reply(utils.getText({ lang: langCode, head: "handlerEvents" }, "errorOccurred", time, commandName, removeHomeDir(err.stack ? err.stack : JSON.stringify(err, null, 2))));
                        }
                }

                async function onChat() {
                        const allOnChat = GoatBot.onChat || [];
                        const args = body ? body.split(/ +/) : [];
                        for (const key of allOnChat) {
                                const command = GoatBot.commands.get(key);
                                if (!command) continue;
                                const commandName = command.config.name;
                                const roleConfig = getRoleConfig(utils, command, isGroup, threadData, commandName);
                                if (!canUseCommand(role, roleConfig.onChat)) continue;
                                const getText2 = createGetText2(langCode, `${process.cwd()}/languages/cmds/${langCode}.js`, prefix, command);
                                const time = getTime("DD/MM/YYYY HH:mm:ss");
                                createMessageSyntaxError(commandName);
                                command.onChat({ ...parameters, isUserCallCommand, args, commandName, getLang: getText2 })
                                        .then(async (handler) => {
                                                if (typeof handler == "function") {
                                                        if (isBannedOrOnlyAdmin(userData, threadData, senderID, threadID, isGroup, commandName, adminMessage, langCode)) return;
                                                        await handler();
                                                }
                                        })
                                        .catch(err => log.err("onChat", `An error occurred when calling the command onChat ${commandName}`, err));
                        }
                }

                async function onReply() {
                        if (!event.messageReply) return;
                        const { onReply } = GoatBot;
                        const Reply = onReply.get(event.messageReply.messageID);
                        if (!Reply) return;
                        const commandName = Reply.commandName;
                        const command = GoatBot.commands.get(commandName);
                        if (!command) return;
                        const roleConfig = getRoleConfig(utils, command, isGroup, threadData, commandName);
                        if (!canUseCommand(role, roleConfig.onReply)) return;
                        const getText2 = createGetText2(langCode, `${process.cwd()}/languages/cmds/${langCode}.js`, prefix, command);
                        try {
                                await command.onReply({ ...parameters, Reply, args: body ? body.split(/ +/) : [], commandName, getLang: getText2 });
                        } catch (err) {
                                await adminMessage.reply(`Erreur lors de la réponse: ${err.message || err}`);
                        }
                }

                async function onReaction() {
                        const Reaction = GoatBot.onReaction.get(messageID);
                        if (!Reaction) return;
                        const commandName = Reaction.commandName;
                        const command = GoatBot.commands.get(commandName);
                        if (!command) return;
                        const roleConfig = getRoleConfig(utils, command, isGroup, threadData, commandName);
                        if (!canUseCommand(role, roleConfig.onReaction)) return;
                        const getText2 = createGetText2(langCode, `${process.cwd()}/languages/cmds/${langCode}.js`, prefix, command);
                        try {
                                await command.onReaction({ ...parameters, Reaction, args: [], commandName, getLang: getText2 });
                        } catch (err) {
                                await adminMessage.reply(`Erreur lors de la réaction: ${err.message || err}`);
                        }
                }

                async function onAnyEvent() { }
                async function onFirstChat() { }
                async function handlerEvent() { }
                async function onEvent() { }
                async function presence() { }
                async function read_receipt() { }
                async function typ() { }

                return {
                        onAnyEvent,
                        onFirstChat,
                        onChat,
                        onStart,
                        onReaction,
                        onReply,
                        onEvent,
                        handlerEvent,
                        presence,
                        read_receipt,
                        typ
                };
        };
};
