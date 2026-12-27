
const personalInsultPatterns = [
    /\b(you|he|she|they|that player|this player)\s+(is|are)\s+(ugly|stupid|idiot|worthless|useless|disgusting|moron)\b/i,
    /\b(ugly|stupid|idiot|moron|worthless|useless)\s+(person|player|fan|idiot)\b/i,
    /\b(shut up|piece of shit|son of a bitch|motherfucker)\b/i,
    /\b(go die|kill yourself|i will kill you)\b/i
];

const hatePatterns = [
    /\b(nigger|faggot)\b/i,
    /\b(racial slur|hate speech)\b/i
];

const classifyMessage = async (message) => {
    if (typeof message !== "string" || !message.trim()) {
        throw new Error("Invalid message");
    }

    const cleanText = message.trim().toLowerCase();

    for (const pattern of hatePatterns) {
        if (pattern.test(cleanText)) {
            return {
                category: "FLAGGED",
                scores: {},
                reason: "Hateful or discriminatory language"
            };
        }
    }

    for (const pattern of personalInsultPatterns) {
        if (pattern.test(cleanText)) {
            return {
                category: "FLAGGED",
                scores: {},
                reason: "Personal insult or abusive language"
            };
        }
    }

    return {
        category: "SAFE",
        scores: {},
        reason: "No abusive pattern detected"
    };
};

module.exports = classifyMessage;
