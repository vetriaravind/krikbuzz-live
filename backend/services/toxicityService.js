
const personalInsultPatterns = [
    // Direct personal insults
    /\b(you|he|she|they|this person|that person|this player|that player)\s+(is|are|was|were)\s+(ugly|stupid|idiot|worthless|useless|disgusting|moron|fool|dumb|pathetic)\b/i,

    // Named person followed by an insult:
    // Kohli is ugly
    // Virat Kohli is stupid
    // Rohit Sharma was useless
    /\b[\p{L}\p{N}_'-]+(?:\s+[\p{L}\p{N}_'-]+){0,2}\s+(is|are|was|were)\s+(ugly|stupid|idiot|worthless|useless|disgusting|moron|fool|dumb|pathetic)\b/iu,

    // Named person with looks/behavior insults:
    // Kohli looks ugly
    // Rohit acts stupid
    /\b[\p{L}\p{N}_'-]+(?:\s+[\p{L}\p{N}_'-]+){0,2}\s+(looks|look|acts|act|seems|seem)\s+(ugly|stupid|idiotic|disgusting|pathetic)\b/iu,

    // Direct insults
    /\b(ugly|stupid|idiot|moron|worthless|useless|disgusting|fool|dumb|pathetic)\s+(person|player|fan|batter|bowler)\b/i,

    // Abusive expressions
    /\b(shut up|piece of shit|son of a bitch|motherfucker)\b/i,

    // Threats and harmful language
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

    const cleanText = message
        .normalize("NFKC")
        .replace(/\s+/g, " ")
        .trim();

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
